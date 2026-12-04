import { CREDIT_SALE_MOVEMENT_REASON, SALE_MOVEMENT_REASON } from '../../../application/sales-service.js';
import { MovementType } from '../../../domain/movement.js';
import { isLowStock } from '../../../domain/product.js';
import { h } from '../../shared/lib/dom.js';
import { t } from '../../shared/strings/index.js';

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
    return h('span', { className: 'badge badge--accent', text: t('admin.movement.sale') });
  }
  if (movement.reason === CREDIT_SALE_MOVEMENT_REASON) {
    return h('span', { className: 'badge badge--warning', text: t('admin.movement.creditSale') });
  }
  const isEntry = movement.type === MovementType.IN;
  return h('span', {
    className: `badge badge--${isEntry ? 'success' : 'neutral'}`,
    text: t(isEntry ? 'admin.movement.in' : 'admin.movement.out'),
  });
}

function stockStatus(product) {
  if (product.stock === 0) return { label: t('admin.stock.out'), variant: 'danger' };
  if (isLowStock(product)) return { label: t('admin.stock.low'), variant: 'warning' };
  return { label: t('admin.stock.ok'), variant: 'success' };
}
