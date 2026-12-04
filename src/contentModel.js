export function defaultContent(images, event) {
  return {
    version: 1,
    revision: 0,
    updatedAt: 0,
    images: structuredClone(images),
    events: [{ ...structuredClone(event), updatedAt: 0 }],
  };
}
export function validateContent(data, mediaOrigin) {
  if (
    !data ||
    data.version !== 1 ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !Array.isArray(data.images) ||
    !Array.isArray(data.events) ||
    data.images.length > 5000 ||
    data.events.length > 1000
  )
    throw new Error('Invalid content document');
  const text = (value, max) => typeof value === 'string' && value.length <= max;
  const url = (value) => {
    if (typeof value !== 'string') return false;
    if (/^\/assets\/[a-zA-Z0-9_./-]+$/.test(value) && !value.includes('..'))
      return true;
    try {
      const u = new URL(value);
      return (
        u.protocol === 'https:' &&
        u.origin === mediaOrigin &&
        !u.username &&
        !u.password
      );
    } catch {
      return false;
    }
  };
  const media = (item) =>
    url(item.src || item.url) &&
    (!item.type || ['image', 'video'].includes(item.type)) &&
    (!item.poster || url(item.poster));
  const ids = new Set();
  for (const image of data.images) {
    if (
      !text(image.id, 150) ||
      !image.id ||
      ids.has(image.id) ||
      !['general', 'gallery'].includes(image.kind) ||
      !media(image) ||
      !text(image.title, 120) ||
      !text(image.alt, 300) ||
      !text(image.caption, 500) ||
      !Number.isInteger(image.position) ||
      image.position < 0 ||
      image.position > 10000
    )
      throw new Error('Invalid gallery or section media');
    ids.add(image.id);
  }
  ids.clear();
  for (const event of data.events) {
    if (
      !text(event.id, 150) ||
      !event.id ||
      ids.has(event.id) ||
      !text(event.title, 160) ||
      !event.title.trim() ||
      !text(event.hook, 400) ||
      !text(event.caption, 6000) ||
      !Array.isArray(event.images) ||
      event.images.length > 6 ||
      event.images.some(
        (i) => !media(i) || !text(i.id, 150) || !text(i.caption, 500),
      )
    )
      throw new Error('Invalid event');
    for (const date of [event.startDate, event.endDate])
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw new Error('Invalid event date');
    if (event.endDate < event.startDate)
      throw new Error('End date must follow start date');
    ids.add(event.id);
  }
  return data;
}
export function visibleContent(data) {
  return {
    images: data.images
      .filter((i) => !i.deleted)
      .sort((a, b) => a.position - b.position),
    events: data.events.filter((e) => e.status !== 'draft'),
  };
}
