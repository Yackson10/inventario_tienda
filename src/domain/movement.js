import { ValidationError } from './errors.js';
import { domainText as t } from './messages.js';

/**
 * @typedef {'IN' | 'OUT'} MovementTypeValue
 *
 * @typedef {Object} Movement
 * @property {string} id
 * @property {string} productId
 * @property {MovementTypeValue} type
 * @property {number} quantity   Siempre positiva; el signo lo define el tipo.
 * @property {string} reason
 * @property {string} createdAt  Fecha ISO 8601.
 */

export const MovementType = Object.freeze({
  IN: 'IN',
  OUT: 'OUT',
});

const MAX_REASON_LENGTH = 140;

/**
 * @param {{ productId: string, type: MovementTypeValue, quantity: number, reason?: string }} input
 * @param {{ id: string, now: string }} context
 * @returns {Readonly<Movement>}
 */
export function createMovement({ productId, type, quantity, reason = '' }, { id, now }) {
  if (!Object.values(MovementType).includes(type)) {
    throw new ValidationError(t('movement.invalidType'), { field: 'type' });
  }

  const units = Number(quantity);
  if (!Number.isInteger(units) || units <= 0) {
    throw new ValidationError(t('movement.invalidQuantity'), { field: 'quantity' });
  }

  const normalizedReason = String(reason ?? '').trim();
  if (normalizedReason.length > MAX_REASON_LENGTH) {
    throw new ValidationError(t('movement.reasonTooLong', { max: MAX_REASON_LENGTH }), { field: 'reason' });
  }

  return Object.freeze({
    id,
    productId,
    type,
    quantity: units,
    reason: normalizedReason,
    createdAt: now,
  });
}

/** Cantidad con signo: positiva para entradas, negativa para salidas. */
export const signedQuantity = (movement) =>
  movement.type === MovementType.IN ? movement.quantity : -movement.quantity;
