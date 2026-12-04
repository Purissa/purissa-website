import { editorApi } from './local/editorSession.js';
export const api = editorApi;
export async function prepareImage(file) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new Error('Gunakan JPG, PNG, atau WebP, maksimal 5 MB per gambar.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error('Gambar tidak dapat diproses.')),
      'image/webp',
      0.86,
    ),
  );
}

export async function prepareMedia(file) {
  if (!file.type.startsWith('video/'))
    return { blob: await prepareImage(file) };
  if (file.type !== 'video/mp4' || file.size > 500 * 1024 * 1024)
    throw new Error(
      'Use MP4 (H.264/AAC), up to 500 MB. Optimize clips before uploading.',
    );
  const url = URL.createObjectURL(file),
    video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    const posterBlob = await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () =>
          reject(
            new Error('Cannot read this video. Convert to H.264 MP4 first.'),
          ),
        20000,
      );
      video.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Video codec not supported. Use H.264 MP4.'));
      };
      video.onloadeddata = () => {
        clearTimeout(timeout);
        const scale = Math.min(1, 1280 / video.videoWidth),
          canvas = document.createElement('canvas');
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas
          .getContext('2d')
          .drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (b) =>
            b ? resolve(b) : reject(new Error('Cannot create video poster')),
          'image/webp',
          0.8,
        );
      };
      video.src = url;
    });
    return { blob: file, posterBlob };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
