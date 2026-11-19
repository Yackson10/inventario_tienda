/**
 * Exportación a CSV compatible con Excel en español:
 * separador ";" (la coma es el separador decimal) y BOM UTF-8 para las tildes.
 */

const SEPARATOR = ';';
const BOM = '﻿';

/** @param {Array<Array<string | number>>} rows */
export function toCsv(rows) {
  return rows.map((row) => row.map(escapeCell).join(SEPARATOR)).join('\r\n');
}

/** Descarga un CSV en el navegador. */
export function downloadCsv(filename, csv) {
  const blob = new Blob([BOM, csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeCell(value) {
  // Los números van tal cual; un texto que empiece con = + - @ se neutraliza
  // para que Excel no lo ejecute como fórmula (inyección CSV).
  let text = typeof value === 'number' ? String(value) : String(value ?? '');
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
