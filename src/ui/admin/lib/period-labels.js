import { APP_CONFIG } from '../../../config.js';
import { BUCKET_UNIT, PeriodKind } from '../../../domain/period.js';
import { capitalize } from '../../../shared/strings.js';
import { t } from '../../shared/strings/index.js';

const formatter = (options) => new Intl.DateTimeFormat(APP_CONFIG.locale, options);

const dayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dayMonth = formatter({ day: 'numeric', month: 'short' });
const dayMonthYear = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
const monthYear = formatter({ month: 'long', year: 'numeric' });
const weekdayShort = formatter({ weekday: 'short', day: 'numeric' });
const weekdayLong = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
const monthShort = formatter({ month: 'short' });

const pad = (value) => String(value).padStart(2, '0');

/** Nombre del período para el encabezado: "16 nov – 22 nov 2026". */
export function periodLabel(period) {
  const { kind, start, end } = period;
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  switch (kind) {
    case PeriodKind.DAY: return capitalize(dayLong.format(start));
    case PeriodKind.WEEK: return t('admin.reports.weekRange', { start: dayMonth.format(start), end: dayMonthYear.format(lastDay) });
    case PeriodKind.MONTH: return capitalize(monthYear.format(start));
    default: return String(start.getFullYear());
  }
}

/** Comparación con el período anterior: "vs. semana anterior". */
export const previousLabel = (kind) => t(`admin.reports.previous.${kind}`);

/** Texto cuando el período anterior no tuvo ventas (no hay base para un %). */
export const noPreviousLabel = (kind) => t(`admin.reports.noPrevious.${kind}`);

/** Unidad de cada tramo del período, para títulos: "hora", "día", "mes". */
export const bucketName = (kind) => t(`admin.reports.bucketUnit.${BUCKET_UNIT[kind]}`);

/** Etiqueta corta para el eje del gráfico. */
export function bucketShortLabel(bucket, kind) {
  switch (BUCKET_UNIT[kind]) {
    case 'hour': return t('admin.reports.hourShort', { hour: bucket.start.getHours() });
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
      return t('admin.reports.hourRange', { from: pad(hour), to: pad(hour + 1) });
    }
    case 'month': return capitalize(monthYear.format(bucket.start));
    default: return capitalize(weekdayLong.format(bucket.start));
  }
}

/** Fecha corta para nombres de archivo: 2026-11-16. */
export function fileDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
