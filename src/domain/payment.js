import { ValidationError } from './errors.js';
import { domainText as t } from './messages.js';

/**
 * Abono de un cliente a su deuda de fiados.
 * @typedef {Object} Payment
 * @property {string} id
 * @property {string} customerId
 * @property {number} amountCents
 * @property {string} createdAt
 */

/**
 * @param {{ customerId: string, amountCents: number }} input
 * @param {{ id: string, now: string, balanceCents: number }} context  balanceCents = deuda actual.
 * @returns {Readonly<Payment>}
 */
export function createPayment({ customerId, amountCents }, { id, now, balanceCents }) {
  const amount = Number(amountCents);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ValidationError(t('payment.notPositive'), { field: 'amountCents' });
  }
  if (amount > balanceCents) {
    throw new ValidationError(t('payment.exceedsDebt'), { field: 'amountCents' });
  }
  return Object.freeze({ id, customerId, amountCents: amount, createdAt: now });
}

/**
 * Deuda de un cliente = lo fiado − lo abonado.
 * @param {Array<{ totalCents: number }>} creditSales
 * @param {Array<{ amountCents: number }>} payments
 */
export function computeBalance(creditSales, payments) {
  const owed = creditSales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const paid = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  return owed - paid;
}
