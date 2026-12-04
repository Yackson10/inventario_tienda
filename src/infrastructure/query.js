/**
 * Consultas a un repositorio: por rango de fechas, por igualdad en campos
 * conocidos y con límite. Siempre devuelve lo más reciente primero.
 *
 * SQLite las resuelve con índices (server/store.js). Esta versión en memoria
 * la usan los repositorios de prueba, con exactamente el mismo resultado.
 *
 * @typedef {Object} FindQuery
 * @property {string} [from]   Fecha ISO: createdAt >= from.
 * @property {string} [to]     Fecha ISO: createdAt < to.
 * @property {Record<string, string>} [where]  Igualdad en QUERY_FIELDS.
 * @property {number} [limit]  Máximo de resultados.
 */

/** Campos por los que se puede filtrar (en SQLite tienen índice o son baratos). */
export const QUERY_FIELDS = Object.freeze(['paymentMethod', 'customerId', 'type', 'productId']);

export const MAX_QUERY_LIMIT = 10_000;

/**
 * @template T
 * @param {T[]} items
 * @param {FindQuery} [query]
 * @returns {T[]}
 */
export function applyQuery(items, { from, to, where = {}, limit } = {}) {
  const conditions = Object.entries(where);
  const result = items
    .filter((item) => (!from || item.createdAt >= from) && (!to || item.createdAt < to))
    .filter((item) => conditions.every(([field, value]) => item[field] === value))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return limit === undefined ? result : result.slice(0, limit);
}

/** Convierte una consulta en parámetros de URL (para la API local). */
export function queryToSearchParams({ from, to, where = {}, limit } = {}) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (limit !== undefined) params.set('limit', String(limit));
  for (const [field, value] of Object.entries(where)) params.set(field, value);
  return params;
}

/**
 * Lee y valida una consulta desde parámetros de URL.
 * @returns {FindQuery | null} null si algún valor no es válido.
 */
export function queryFromSearchParams(params) {
  const query = { where: {} };
  for (const key of ['from', 'to']) {
    const value = params.get(key);
    if (value === null) continue;
    if (Number.isNaN(Date.parse(value))) return null;
    query[key] = value;
  }
  const limit = params.get('limit');
  if (limit !== null) {
    const number = Number(limit);
    if (!Number.isInteger(number) || number < 1 || number > MAX_QUERY_LIMIT) return null;
    query.limit = number;
  }
  for (const field of QUERY_FIELDS) {
    const value = params.get(field);
    if (value !== null) query.where[field] = value;
  }
  return query;
}

/** ¿La URL trae algún parámetro de consulta? */
export const hasQuery = (params) => ['from', 'to', 'limit', ...QUERY_FIELDS].some((key) => params.has(key));
