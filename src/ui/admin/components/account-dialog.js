import { productImage } from '../../shared/components/product-image.js';
import { $, h } from '../../shared/lib/dom.js';
import { formatDateTime, formatMoney, formatNumber } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';

/** Estado de cuenta de un cliente: fiados y abonos con fecha. Solo lectura. */
export class AccountDialog {
  #dialog;
  #avatar;
  #name;
  #balance;
  #list;
  #empty;

  /** @param {HTMLDialogElement} dialog */
  constructor(dialog) {
    this.#dialog = dialog;
    this.#avatar = $('[data-role="avatar"]', dialog);
    this.#name = $('[data-role="name"]', dialog);
    this.#balance = $('[data-role="balance"]', dialog);
    this.#list = $('[data-role="entries"]', dialog);
    this.#empty = $('[data-role="empty"]', dialog);

    for (const button of dialog.querySelectorAll('[data-action="close"]')) {
      button.addEventListener('click', () => dialog.close());
    }
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  /**
   * @param {{ customer: Object, entries: import('../../../application/credit-service.js').AccountEntry[] }} account
   * @param {Map<string, Object>} productsById Para describir qué se fió.
   */
  open({ customer, entries }, productsById) {
    this.#avatar.replaceChildren(productImage(customer, 'product-image--sm'));
    this.#name.textContent = customer.name || t('admin.customer.unnamed');
    this.#balance.textContent = customer.balanceCents > 0
      ? t('admin.customer.owes', { amount: formatMoney(customer.balanceCents) })
      : t('admin.customer.upToDate');
    this.#list.replaceChildren(...entries.map((entry) => this.#row(entry, productsById)));
    this.#empty.hidden = entries.length > 0;
    this.#dialog.showModal();
  }

  #row(entry, productsById) {
    const isCredit = entry.type === 'credit';
    const detail = isCredit
      ? entry.items.map((item) => t('admin.ledger.item', {
        quantity: formatNumber(item.quantity),
        product: productsById.get(item.productId)?.name || t('admin.product.fallbackItem'),
      })).join(', ')
      : t('admin.ledger.payment');

    return h('li', { className: 'ledger-row' }, [
      h('span', { className: `badge badge--${isCredit ? 'warning' : 'success'}`, text: t(isCredit ? 'admin.ledger.credit' : 'admin.ledger.payment') }),
      h('div', { className: 'ledger-row__main' }, [
        h('p', { className: 'ledger-row__detail', text: detail }),
        h('p', { className: 'cell-secondary', text: formatDateTime(entry.createdAt) }),
      ]),
      h('span', {
        className: `ledger-row__amount ledger-row__amount--${isCredit ? 'credit' : 'payment'}`,
        text: `${isCredit ? '+' : '−'}${formatMoney(entry.amountCents)}`,
      }),
    ]);
  }
}
