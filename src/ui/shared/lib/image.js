const THUMBNAIL_SIZE = 320;
const JPEG_QUALITY = 0.8;

/**
 * Reduce una foto a una miniatura JPEG en data URL.
 * Una foto de cámara pesa varios MB; la miniatura (~20 KB) reduce el tamaño de la base.
 * @param {File} file
 * @returns {Promise<string>}
 */
export async function fileToThumbnail(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, THUMBNAIL_SIZE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** @param {string} image */
export const isPhoto = (image) => image.startsWith('data:image/');
