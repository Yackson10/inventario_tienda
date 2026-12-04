import { productImage } from '../../shared/components/product-image.js';
import { h } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';

/** Nombre para decir en voz alta; si no tiene, se describe genéricamente. */
export const spokenCustomer = (customer) => customer?.name || t('voice.thisCustomer');

/**
 * Tarjeta de cliente: dibujo o foto grande, nombre y lo que debe.
 * @param {import('../../../application/credit-service.js').CustomerWithBalance} customer
 */
export function customerCard(customer) {
  const owes = customer.balanceCents > 0;
  return h('button', {
    type: 'button',
    className: `customer-card ${owes ? 'customer-card--owes' : ''}`.trim(),
    'aria-label': owes
      ? t('voice.customer.owes', { who: spokenCustomer(customer), balance: spokenMoney(customer.balanceCents) })
      : t('voice.customer.noDebt', { who: spokenCustomer(customer) }),
    dataset: { id: customer.id },
  }, [
    h('span', { className: 'customer-card__media' }, [productImage(customer, 'product-image--lg')]),
    h('span', { className: 'customer-card__name', text: customer.name || ' ' }),
    h('span', {
      className: 'customer-card__balance',
      text: owes ? formatMoney(customer.balanceCents) : t('sales.paidMark'),
    }),
  ]);
}
