import { APP_CONFIG } from '../../../config.js';
import { t } from '../strings/index.js';

const { locale, currency } = APP_CONFIG;

const moneyFormatter = new Intl.NumberFormat(locale, {
  style: 'currency',
  currency,
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
});
const compactMoneyFormatter = new Intl.NumberFormat(locale, {
  style: 'currency',
  currency,
  currencyDisplay: 'narrowSymbol',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const numberFormatter = new Intl.NumberFormat(locale);
const dateTimeFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
const relativeFormatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

const RELATIVE_UNITS = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

// ── Para mostrar ───────────────────────────────────────────────────────────

export const formatMoney = (cents) => moneyFormatter.format(Math.round(cents / 100));

export const formatCompactMoney = (cents) => compactMoneyFormatter.format(Math.round(cents / 100));

export const formatNumber = (value) => numberFormatter.format(value);

export const formatDateTime = (iso) => dateTimeFormatter.format(new Date(iso));

/** "hace 5 minutos", "ayer"... */
export function formatRelativeTime(iso, now = Date.now()) {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, unitSeconds] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= unitSeconds) {
      return relativeFormatter.format(Math.round(seconds / unitSeconds), unit);
    }
  }
  return t('common.time.justNow');
}

// ── Para formularios (pesos enteros ↔ centavos) ────────────────────────────

/** Texto de un input en pesos → centavos. NaN si no es un número. */
export function parseMoney(value) {
  const number = Number(String(value ?? '').trim());
  return Number.isFinite(number) ? Math.round(number * 100) : Number.NaN;
}

/** Centavos → valor para un <input type="number"> en pesos. */
export const centsToInputValue = (cents) => String(Math.round(cents / 100));

// ── Para decir en voz alta ─────────────────────────────────────────────────
// El sintetizador lee mejor números sin separadores ni símbolos.

export const spokenMoney = (cents) => t('voice.money', { amount: Math.round(cents / 100) });

export const spokenUnits = (count) => t('voice.units', { count });

/** Nombre para decir en voz alta; si no tiene, se describe genéricamente. */
export const spokenName = (product) => product?.name || t('voice.thisProduct');

// ── Fechas ─────────────────────────────────────────────────────────────────

/** Inicio del día local en ISO, para "lo vendido hoy". */
export function startOfTodayIso(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}
