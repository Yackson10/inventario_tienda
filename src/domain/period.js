/**
 * Períodos de reporte (día, semana, mes, año) en hora local.
 * Cada período se divide en "tramos" para graficar:
 *   día → 24 horas · semana → 7 días · mes → sus días · año → 12 meses.
 * La semana empieza el lunes.
 */

import { domainText as t } from './messages.js';

export const PeriodKind = Object.freeze({
  DAY: 'day',
  WEEK: 'week',
  MONTH: 'month',
  YEAR: 'year',
});

/** Unidad de cada tramo según el tipo de período. */
export const BUCKET_UNIT = Object.freeze({
  [PeriodKind.DAY]: 'hour',
  [PeriodKind.WEEK]: 'day',
  [PeriodKind.MONTH]: 'day',
  [PeriodKind.YEAR]: 'month',
});

/**
 * @typedef {Object} Period
 * @property {string} kind
 * @property {Date} start  Inclusivo.
 * @property {Date} end    Exclusivo.
 * @property {ReadonlyArray<{ start: Date, end: Date }>} buckets
 */

/**
 * Período que contiene la fecha de referencia.
 * @param {string} kind
 * @param {Date} [reference]
 * @returns {Readonly<Period>}
 */
export function createPeriod(kind, reference = new Date()) {
  if (!Object.values(PeriodKind).includes(kind)) {
    throw new TypeError(t('period.unknownKind', { kind }));
  }
  const start = startOf(kind, reference);
  const end = add(start, kind, 1);
  return Object.freeze({ kind, start, end, buckets: Object.freeze(buildBuckets(kind, start, end)) });
}

/** Período desplazado `steps` unidades (−1 = anterior, +1 = siguiente). */
export function shiftPeriod(period, steps) {
  return createPeriod(period.kind, add(period.start, period.kind, steps));
}

/** @param {{ start: Date, end: Date }} range @param {Date | string} date */
export function isWithin(range, date) {
  const time = new Date(date).getTime();
  return time >= range.start.getTime() && time < range.end.getTime();
}

function startOf(kind, date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  switch (kind) {
    case PeriodKind.DAY: return new Date(y, m, d);
    case PeriodKind.WEEK: return new Date(y, m, d - ((date.getDay() + 6) % 7)); // lunes
    case PeriodKind.MONTH: return new Date(y, m, 1);
    default: return new Date(y, 0, 1);
  }
}

function add(date, kind, amount) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  switch (kind) {
    case PeriodKind.DAY: return new Date(y, m, d + amount);
    case PeriodKind.WEEK: return new Date(y, m, d + 7 * amount);
    case PeriodKind.MONTH: return new Date(y, m + amount, 1);
    default: return new Date(y + amount, 0, 1);
  }
}

function buildBuckets(kind, start, end) {
  const step = {
    hour: (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours() + 1),
    day: (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1),
    month: (date) => new Date(date.getFullYear(), date.getMonth() + 1, 1),
  }[BUCKET_UNIT[kind]];

  const buckets = [];
  for (let cursor = start; cursor < end; cursor = step(cursor)) {
    buckets.push(Object.freeze({ start: cursor, end: step(cursor) }));
  }
  return buckets;
}
