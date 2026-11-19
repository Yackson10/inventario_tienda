import { CREDIT_SALE_MOVEMENT_REASON, SALE_MOVEMENT_REASON } from '../../../application/sales-service.js';
import { MovementType } from '../../../domain/movement.js';
import { isLowStock } from '../../../domain/product.js';
import { h } from '../../shared/lib/dom.js';

/** @param {import('../../../domain/product.js').Product} product */
export function stockBadge(product) {
  const { label, variant } = stockStatus(product);
  return h('span', { className: `badge badge--${variant}` }, [
    h('span', { className: 'badge__dot', 'aria-hidden': 'true' }),
    label,
  ]);
}

/** @param {import('../../../domain/movement.js').Movement} movement */
export function movementBadge(movement) {
  if (movement.reason === SALE_MOVEMENT_REASON) {
    return h('span', { className: 'badge badge--accent', text: 'Venta' });
  }
  if (movement.reason === CREDIT_SALE_MOVEMENT_REASON) {
    return h('span', { className: 'badge badge--warning', text: 'Venta fiada' });
  }
  const isEntry = movement.type === MovementType.IN;
  return h('span', {
    className: `badge badge--${isEntry ? 'success' : 'neutral'}`,
    text: isEntry ? 'Entrada' : 'Salida',
  });
}

function stockStatus(product) {
  if (product.stock === 0) return { label: 'Agotado', variant: 'danger' };
  if (isLowStock(product)) return { label: 'Stock bajo', variant: 'warning' };
  return { label: 'En stock', variant: 'success' };
}
