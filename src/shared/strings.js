/**
 * Utilidades de texto puras (sin DOM ni almacenamiento).
 * Las usan todas las capas: dominio, aplicación, interfaz y servidor.
 */

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * Reemplaza `{nombre}` por el valor correspondiente.
 * Un marcador sin valor se deja tal cual, para que el error se note.
 * @param {string} template  Ej.: 'Debe {amount}'
 * @param {Record<string, unknown>} [params]
 */
export function interpolate(template, params = {}) {
  return template.replace(PLACEHOLDER, (match, name) =>
    (Object.hasOwn(params, name) ? String(params[name]) : match));
}

/**
 * Crea la función `t(clave, valores)` para un diccionario de textos.
 *
 * Cada entrada es un texto con marcadores `{nombre}` o, cuando el texto
 * cambia según los valores (plurales, frases opcionales), una función
 * `(valores) => string`.
 *
 * @param {Record<string, any>} dictionary  Objeto anidado: `t('caja.total')`.
 * @param {{ name?: string }} [options]  Nombre para los avisos de claves faltantes.
 */
export function createTranslator(dictionary, { name = 'textos' } = {}) {
  const frozen = deepFreeze(dictionary);

  /**
   * @param {string} key
   * @param {Record<string, unknown>} [params]
   * @returns {string}
   */
  function t(key, params = {}) {
    const entry = lookup(frozen, key);
    if (typeof entry === 'function') return entry(params);
    if (typeof entry === 'string') return interpolate(entry, params);
    // En producción no se rompe la pantalla; las pruebas detectan la clave faltante.
    console.warn(`[${name}] Falta el texto "${key}".`);
    return key;
  }

  /** ¿Existe un texto (no un grupo) con esta clave? */
  t.has = (key) => ['string', 'function'].includes(typeof lookup(frozen, key));

  /** Todas las claves de texto, para pruebas. */
  t.keys = () => flattenKeys(frozen);

  return t;
}

/** "Café Molido" → "cafe molido": sin tildes, minúsculas y sin espacios en los extremos. */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** "lunes 3" → "Lunes 3" */
export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Elige singular o plural: `plural(1, 'venta', 'ventas')` → 'venta'.
 * @param {number} count
 * @param {string} one
 * @param {string} many
 */
export const plural = (count, one, many) => (count === 1 ? one : many);

function lookup(dictionary, key) {
  return String(key).split('.').reduce(
    (node, part) => (node !== null && typeof node === 'object' && Object.hasOwn(node, part) ? node[part] : undefined),
    dictionary,
  );
}

function flattenKeys(node, prefix = '') {
  return Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === 'object' ? flattenKeys(value, path) : [path];
  });
}

function deepFreeze(node) {
  for (const value of Object.values(node)) {
    if (value !== null && typeof value === 'object') deepFreeze(value);
  }
  return Object.freeze(node);
}
