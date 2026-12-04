import { productImage } from '../../shared/components/product-image.js';
import { debounce } from '../../shared/lib/debounce.js';
import { $, h, icon } from '../../shared/lib/dom.js';
import { formatMoney, formatNumber, formatRelativeTime } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';

const SEARCH_DEBOUNCE_MS = 150;

/** Fiados: clientes, cuánto debe cada uno y acciones (abonar, historial, editar, borrar). */
export class CreditView {
  title = t('admin.views.credit');
  #credit;
  #actions;
  #root;
  #filters;
  #tableBody;
  #emptyState;
  #customersById = new Map();
  #renderTicket = 0;

  /**
   * @param {HTMLElement} root
   * @param {import('../admin-app.js').AdminServices} services
   * @param {{
   *   onCreate: () => void,
   *   onPay: (customer: Object) => void,
   *   onHistory: (customer: Object) => void,
   *   onEdit: (customer: Object) => void,
   *   onDelete: (customer: Object) => void,
   * }} actions
   */
  constructor(root, { credit }, actions) {
    this.#root = root;
    this.#credit = credit;
    this.#actions = actions;
    this.#filters = $('[data-role="filters"]', root);
    this.#tableBody = $('tbody', root);
    this.#emptyState = $('[data-role="empty"]', root);
    this.#bindEvents();
  }

  async render() {
    const ticket = ++this.#renderTicket;
    const data = new FormData(this.#filters);
    const filters = { query: String(data.get('query') ?? ''), debtorsOnly: data.get('show') !== 'all' };

    const [customers, totals] = await Promise.all([
      this.#credit.listCustomers(filters),
      this.#credit.getTotals(),
    ]);
    if (ticket !== this.#renderTicket) return;

    $('[data-stat="outstanding"]', this.#root).textContent = formatMoney(totals.outstandingCents);
    $('[data-stat="debtors"]', this.#root).textContent = formatNumber(totals.debtorsCount);

    this.#customersById = new Map(customers.map((c) => [c.id, c]));
    this.#tableBody.replaceChildren(...customers.map((customer) => this.#row(customer)));
    this.#emptyState.hidden = customers.length > 0;
    this.#emptyState.dataset.variant = filters.debtorsOnly && !filters.query ? 'no-debt' : 'empty';
  }

  #bindEvents() {
    const rerender = debounce(() => this.render(), SEARCH_DEBOUNCE_MS);
    this.#filters.addEventListener('input', rerender);
    this.#filters.addEventListener('submit', (event) => event.preventDefault());

    for (const button of this.#root.querySelectorAll('[data-action="new-customer"]')) {
      button.addEventListener('click', () => this.#actions.onCreate());
    }

    this.#tableBody.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      const customer = button && this.#customersById.get(button.closest('tr').dataset.id);
      if (!customer) return;
      const handlers = {
        pay: this.#actions.onPay,
        history: this.#actions.onHistory,
        edit: this.#actions.onEdit,
        delete: this.#actions.onDelete,
      };
      handlers[button.dataset.action]?.(customer);
    });
  }

  #row(customer) {
    const label = customer.name || t('common.fallback.noName');
    const owes = customer.balanceCents > 0;

    return h('tr', { dataset: { id: customer.id } }, [
      h('td', {}, [
        h('div', { className: 'product-cell' }, [
          productImage(customer, 'product-image--sm'),
          h('div', {}, [
            h('p', { className: 'product-cell__name', text: label }),
            customer.phone && h('p', { className: 'product-cell__sku', text: customer.phone }),
          ]),
        ]),
      ]),
      h('td', { className: 'num' }, owes
        ? h('span', { className: 'debt', text: formatMoney(customer.balanceCents) })
        : h('span', { className: 'badge badge--success', text: t('admin.customer.upToDate') })),
      h('td', { className: 'muted', text: customer.lastActivityAt ? formatRelativeTime(customer.lastActivityAt) : t('common.fallback.emptyCell') }),
      h('td', { className: 'actions' }, [
        owes && h('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          dataset: { action: 'pay' },
          'aria-label': t('admin.actions.payNamed', { name: label }),
        }, [icon('wallet'), t('admin.actions.pay')]),
        iconButton('history', 'receipt', t('admin.actions.history', { name: label })),
        iconButton('edit', 'pencil', t('admin.actions.edit', { name: label })),
        iconButton('delete', 'trash', t('admin.actions.deleteNamed', { name: label }), 'icon-btn--danger'),
      ]),
    ]);
  }
}

function iconButton(action, iconName, label, extraClass = '') {
  return h('button', {
    type: 'button',
    className: `icon-btn ${extraClass}`.trim(),
    dataset: { action },
    'aria-label': label,
    title: label,
  }, [icon(iconName)]);
}
