import defaults from '../data/imageDefaults.json' with { type: 'json' };
import legacyEvent from '../data/legacyEvent.json' with { type: 'json' };
import { defaultContent, validateContent } from '../contentModel.js';
import { makeR2Store } from './r2Store.js';
let store,
  document,
  saving = false;
const pending = new Map();
export async function connect(config, override) {
  const candidate = override || makeR2Store(config);
  let remote;
  try {
    remote = await candidate.read();
  } catch (error) {
    candidate.close();
    throw error;
  }
  store?.close();
  clearPending();
  store = candidate;
  document = remote || defaultContent(defaults, legacyEvent);
}
function clearPending() {
  for (const item of pending.values()) {
    URL.revokeObjectURL(item.url);
    if (item.poster) URL.revokeObjectURL(item.poster);
  }
  pending.clear();
}
export function disconnect() {
  clearPending();
  store?.close();
  store = null;
  document = null;
}
export function snapshot() {
  return document ? structuredClone(document) : null;
}
export function stageMedia(blob, posterBlob) {
  if (!store) throw new Error('Connect R2 first');
  const id = crypto.randomUUID(),
    url = URL.createObjectURL(blob),
    poster = posterBlob ? URL.createObjectURL(posterBlob) : undefined;
  pending.set(id, { blob, url, poster, posterBlob });
  return {
    id,
    url,
    type: blob.type.startsWith('video/') ? 'video' : 'image',
    ...(poster ? { poster } : {}),
    caption: '',
  };
}
async function commit(next) {
  if (saving) throw new Error('A save is already running');
  saving = true;
  try {
    // Upload only selections referenced by this save, then atomically replace content last.
    const media = [...next.images, ...next.events.flatMap((e) => e.images)];
    const check = structuredClone(next);
    for (const item of [
      ...check.images,
      ...check.events.flatMap((e) => e.images),
    ]) {
      if (pending.has(item.uploadId || item.id)) {
        if ('src' in item) item.src = store.origin + '/media/pending.webp';
        else item.url = store.origin + '/media/pending.webp';
        if (item.poster)
          item.poster = store.origin + '/media/pending-poster.webp';
      }
    }
    validateContent(check, store.origin);

    for (const item of media) {
      const staged = pending.get(item.uploadId || item.id);
      if (!staged) continue;
      if (!staged.remote)
        staged.remote = await store.upload(
          item.uploadId || item.id,
          staged.blob,
          staged.blob.type === 'video/mp4' ? 'mp4' : 'webp',
        );
      if (staged.posterBlob && !staged.remotePoster)
        staged.remotePoster = await store.upload(
          crypto.randomUUID(),
          staged.posterBlob,
          'webp',
        );
      if ('src' in item) item.src = staged.remote;
      else item.url = staged.remote;
      item.type = staged.blob.type === 'video/mp4' ? 'video' : 'image';
      if (staged.remotePoster) item.poster = staged.remotePoster;
      delete item.pending;
    }
    next.version = 1;
    next.revision = document.revision + 1;
    next.updatedAt = Date.now();
    await store.write(next);
    document = next;
    // Keep selected Blobs until editor closes so retry and preview URLs stay valid.
    return next;
  } finally {
    saving = false;
  }
}
export async function editorApi(path, options = {}) {
  if (!store) {
    const e = new Error('Connect R2 first');
    e.status = 401;
    throw e;
  }
  if (path === 'session') return { username: 'Purissa', csrf: 'local-editor' };
  if (path === 'logout') {
    disconnect();
    window.dispatchEvent(new Event('purissa:disconnect'));
    return {};
  }
  if (path === 'uploads')
    return { image: stageMedia(options.body, options.posterBlob) };
  if (path === 'events' && !options.method)
    return { events: structuredClone(document.events) };
  if (path === 'images' && !options.method)
    return { images: structuredClone(document.images) };
  const value = JSON.parse(options.body),
    next = structuredClone(document);
  if (path === 'events' || path.startsWith('events/')) {
    const id =
      path === 'events'
        ? crypto.randomUUID()
        : decodeURIComponent(path.slice(7));
    if (path !== 'events' && !next.events.some((e) => e.id === id))
      throw new Error('Event not found');
    const event = { ...value, id, status: 'published', updatedAt: Date.now() };
    next.events = [event, ...next.events.filter((e) => e.id !== id)];
    await commit(next);
    return { event: structuredClone(document.events.find((e) => e.id === id)) };
  }
  if (path === 'images' || path.startsWith('images/')) {
    const id =
      path === 'images'
        ? crypto.randomUUID()
        : decodeURIComponent(path.slice(7));
    if (path !== 'images' && !next.images.some((i) => i.id === id))
      throw new Error('Media not found');
    next.images = [{ ...value, id }, ...next.images.filter((i) => i.id !== id)];
    await commit(next);
    return { image: structuredClone(document.images.find((i) => i.id === id)) };
  }
  throw new Error('Unsupported editor action');
}
