import path from 'node:path';
import { writeBundle } from './backup.js';
export async function exportLegacy({
  source,
  username,
  password,
  output,
  gateToken,
  fetchImpl = fetch,
}) {
  const origin = new URL(source);
  if (origin.origin !== source || origin.protocol !== 'https:')
    throw new Error('Use an exact HTTPS origin');
  let cookie = '',
    csrf = '';
  async function request(route, method = 'GET', data) {
    const response = await fetchImpl(source + route, {
      method,
      redirect: 'error',
      headers: {
        Origin: source,
        Cookie: cookie,
        ...(gateToken ? { 'OAI-Sites-Authorization': gateToken } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    if (!response.ok)
      throw new Error(
        'Source returned ' +
          response.status +
          ' for ' +
          route +
          '. The private Sites gate may require authorized SITES_GATE_TOKEN access.',
      );
    return response;
  }
  const login = await request('/api/admin/login', 'POST', {
    username,
    password,
  });
  cookie = (
    login.headers
      .getSetCookie()
      .find((value) => value.startsWith('__Host-purissa_admin=')) || ''
  ).split(';')[0];
  csrf = (await login.json()).csrf;
  if (!cookie) throw new Error('Admin session cookie was not returned');
  try {
    const events = (await (await request('/api/admin/events')).json()).events,
      images = (await (await request('/api/admin/images')).json()).images;
    if (events.length >= 100)
      throw new Error(
        'The legacy API limits event exports to 100 records. Use an authorized full D1 export; this tool will not silently truncate content.',
      );
    const tables = {
      events: events.map((event) => ({
        id: event.id,
        title: event.title,
        hook: event.hook,
        start_date: event.startDate,
        end_date: event.endDate,
        caption: event.caption,
        images_json: JSON.stringify(event.images),
        status: event.status,
        created_at: event.createdAt,
        updated_at: event.updatedAt,
      })),
      site_images: images.map((image) => ({
        id: image.id,
        kind: image.kind,
        src: image.src,
        upload_id: image.uploadId || null,
        title: image.title,
        alt: image.alt,
        caption: image.caption,
        position: image.position,
        deleted: image.deleted ? 1 : 0,
        updated_at: image.updatedAt,
      })),
      uploads: [],
    };
    const ids = new Set();
    for (const event of events)
      for (const image of event.images)
        if (/^\/media\/[a-f0-9-]+$/.test(image.url)) ids.add(image.id);
    for (const image of images) if (image.uploadId) ids.add(image.uploadId);
    for (const id of ids) {
      if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Invalid source upload');
      const response = await request('/media/' + id, 'HEAD');
      const size = Number(response.headers.get('content-length'));
      if (!Number.isInteger(size) || size < 1 || size > 5 * 1024 * 1024)
        throw new Error('Invalid source image size');
      const mime = response.headers.get('content-type')?.split(';')[0];
      tables.uploads.push({
        id,
        object_key: 'events/' + id,
        mime,
        size,
        created_at: Date.now(),
      });
    }
    const result = await writeBundle(
      path.resolve(output),
      tables,
      async (upload) => {
        const response = await request('/media/' + upload.id);
        const reader = response.body.getReader(),
          chunks = [];
        let length = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          length += value.length;
          if (length > 5 * 1024 * 1024) {
            await reader.cancel();
            throw new Error('Source image is too large');
          }
          chunks.push(value);
        }
        return Buffer.concat(chunks);
      },
      {
        source: source,
        coverage: 'all-listed-events-and-images-with-referenced-uploads',
        unreferencedUploadsExcluded: true,
        requiresQuiescentWrites: true,
      },
    );
    return result;
  } finally {
    await request('/api/admin/logout', 'POST').catch(() => {});
  }
}
