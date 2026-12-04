/**
 * Guarda un archivo en el equipo del usuario (carpeta Descargas).
 * @param {string} filename
 * @param {Blob} blob
 */
export function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
