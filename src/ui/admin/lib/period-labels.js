import { APP_CONFIG } from '../../../config.js';
import { BUCKET_UNIT, PeriodKind } from '../../../domain/period.js';

const formatter = (options) => new Intl.DateTimeFormat(APP_CONFIG.locale, options);

const dayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dayMonth = formatter({ day: 'numeric', month: 'short' });
const dayMonthYear = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
const monthYear = formatter({ month: 'long', year: 'numeric' });
const weekdayShort = formatter({ weekday: 'short', day: 'numeric' });
const weekdayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
const monthShort = formatter({ month: 'short' });

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Nombre del período para el encabezado: "Semana 16 nov – 22 nov 2026". */
export function periodLabel(period) {
  const { kind, start, end } = period;
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  switch (kind) {
    case PeriodKind.DAY: return capitalize(dayLong.format(start));
    case PeriodKind.WEEK: return `${dayMonth.format(start)} – ${dayMonthYear.format(lastDay)}`;
    case PeriodKind.MONTH: return capitalize(monthYear.format(start));
    default: return String(start.getFullYear());
  }
}

/** Nombre del período anterior para comparar: "vs. semana anterior". */
export const PREVIOUS_LABEL = Object.freeze({
  [PeriodKind.DAY]: 'vs. día anterior',
  [PeriodKind.WEEK]: 'vs. semana anterior',
  [PeriodKind.MONTH]: 'vs. mes anterior',
  [PeriodKind.YEAR]: 'vs. año anterior',
});

/** Texto cuando el período anterior no tuvo ventas (no hay base para un %). */
export const NO_PREVIOUS_LABEL = Object.freeze({
  [PeriodKind.DAY]: 'Sin ventas el día anterior',
  [PeriodKind.WEEK]: 'Sin ventas la semana anterior',
  [PeriodKind.MONTH]: 'Sin ventas el mes anterior',
  [PeriodKind.YEAR]: 'Sin ventas el año anterior',
});

/** Nombre de la unidad de cada tramo, para títulos: "Ventas por día". */
export const BUCKET_NAME = Object.freeze({ hour: 'hora', day: 'día', month: 'mes' });

/** Etiqueta corta para el eje del gráfico. */
export function bucketShortLabel(bucket, kind) {
  switch (BUCKET_UNIT[kind]) {
    case 'hour': return `${bucket.start.getHours()}h`;
    case 'month': return capitalize(monthShort.format(bucket.start)).replace('.', '');
    default: return kind === PeriodKind.WEEK
      ? capitalize(weekdayShort.format(bucket.start))
      : String(bucket.start.getDate());
  }
}

/** Etiqueta completa para tooltips y tablas. */
export function bucketLongLabel(bucket, kind) {
  switch (BUCKET_UNIT[kind]) {
    case 'hour': {
      const hour = bucket.start.getHours();
      return `${String(hour).padStart(2, '0')}:00 – ${String(hour + 1).padStart(2, '0')}:00`;
    }
    case 'month': return capitalize(monthYear.format(bucket.start));
    default: return capitalize(weekdayLong.format(bucket.start));
  }
}

/** Fecha corta para nombres de archivo: 2026-11-16. */
export function fileDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
