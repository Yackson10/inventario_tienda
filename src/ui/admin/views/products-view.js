import { inventoryValueCents } from '../../../domain/product.js';
import { productImage } from '../../shared/components/product-image.js';
import { debounce } from '../../shared/lib/debounce.js';
import { $, h, icon } from '../../shared/lib/dom.js';
import { formatMoney, formatNumber } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { stockBadge } from '../components/badges.js';

const SEARCH_DEBOUNCE_MS = 150;

/** Catálogo de productos con búsqueda, filtros y acciones por fila. */
export class ProductsView {
  title = t('admin.views.products');
  #inventory;
  #actions;
  #filters;
  #searchInput;
  #categorySelect;
  #tableBody;
  #emptyState;
  #count;
  #productsById = new Map();
  #renderTicket = 0;

  /**
   * @param {HTMLElement} root
   * @param {import('../admin-app.js').AdminServices} services
   * @param {{
   *   onCreate: () => void,
   *   onEdit: (product: Object) => void,
   *   onMove: (product: Object) => void,
   *   onDelete: (product: Object) => void,
   * }} actions
   */
  constructor(root, { inventory }, actions) {
    this.#inventory = inventory;
    this.#actions = actions;
    this.#filters = $('[data-role="filters"]', root);
    this.#searchInput = $('input[name="query"]', this.#filters);
    this.#categorySelect = $('select[name="category"]', this.#filters);
    this.#tableBody = $('tbody', root);
    this.#emptyState = $('[data-role="empty"]', root);
    this.#count = $('[data-role="count"]', root);

    this.#bindEvents(root);
  }

  focusSearch() {
    this.#searchInput.focus();
    this.#searchInput.select();
  }

  async render() {
    const ticket = ++this.#renderTicket;

    const categories = await this.#inventory.listCategories();
    if (ticket !== this.#renderTicket) return;
    this.#syncCategoryOptions(categories);

    const filters = this.#readFilters();
    const products = await this.#inventory.listProducts(filters);
    // Si llegó una búsqueda más nueva mientras esperábamos, descartamos este resultado.
    if (ticket !== this.#renderTicket) return;

    this.#productsById = new Map(products.map((p) => [p.id, p]));
    this.#tableBody.replaceChildren(...products.map((product) => this.#row(product)));
    this.#count.textContent = t('admin.count.products', { count: products.length, formatted: formatNumber(products.length) });
    this.#renderEmptyState(products.length === 0, this.#hasActiveFilters(filters));
  }

  #bindEvents(root) {
    const rerender = () => this.render();
    const debouncedRerender = debounce(rerender, SEARCH_DEBOUNCE_MS);

    this.#filters.addEventListener('submit', (event) => event.preventDefault());
    this.#filters.addEventListener('input', (event) => {
      if (event.target === this.#searchInput) debouncedRerender();
      else rerender();
    });

    // Delegación de eventos: un solo listener para todas las acciones de la tabla.
    this.#tableBody.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const product = this.#productsById.get(button.closest('tr').dataset.id);
      if (product) this.#runAction(button.dataset.action, product);
    });

    for (const button of root.querySelectorAll('[data-action="create"]')) {
      button.addEventListener('click', () => this.#actions.onCreate());
    }
    $('[data-action="clear-filters"]', root).addEventListener('click', () => {
      this.#filters.reset();
      this.render();
    });
  }

  #runAction(action, product) {
    const handlers = {
      move: this.#actions.onMove,
      edit: this.#actions.onEdit,
      delete: this.#actions.onDelete,
    };
    handlers[action]?.(product);
  }

  #readFilters() {
    const data = new FormData(this.#filters);
    return {
      query: String(data.get('query') ?? ''),
      category: String(data.get('category') ?? ''),
      lowStockOnly: data.get('stock') === 'low',
    };
  }

  #hasActiveFilters({ query, category, lowStockOnly }) {
    return Boolean(query.trim() || category || lowStockOnly);
  }

  #syncCategoryOptions(categories) {
    const selected = this.#categorySelect.value;
    const options = categories.map((value) => h('option', { value, text: value }));
    this.#categorySelect.replaceChildren(h('option', { value: '', text: t('admin.product.allCategories') }), ...options);
    this.#categorySelect.value = categories.includes(selected) ? selected : '';
  }

  #renderEmptyState(isEmpty, filtered) {
    this.#emptyState.hidden = !isEmpty;
    this.#emptyState.dataset.variant = filtered ? 'filtered' : 'empty';
  }

  #row(product) {
    const label = product.name || t('common.fallback.noName');
    return h('tr', { dataset: { id: product.id } }, [
      h('td', {}, [
        h('div', { className: 'product-cell' }, [
          productImage(product, 'product-image--sm'),
          h('div', {}, [
            h('p', { className: 'product-cell__name', text: label }),
            product.sku && h('p', { className: 'product-cell__sku mono', text: product.sku }),
          ]),
        ]),
      ]),
      h('td', {}, product.category
        ? h('span', { className: 'chip', text: product.category })
        : h('span', { className: 'muted', text: t('common.fallback.emptyCell') })),
      h('td', { className: 'num', text: formatMoney(product.priceCents) }),
      h('td', { className: 'num muted', text: formatMoney(product.costCents) }),
      h('td', { className: 'num' }, [
        h('div', { className: 'stock-cell' }, [
          h('span', { className: 'stock-cell__value', text: formatNumber(product.stock) }),
          stockBadge(product),
        ]),
      ]),
      h('td', { className: 'num', text: formatMoney(inventoryValueCents(product)) }),
      h('td', { className: 'actions' }, [
        iconButton('move', 'arrow-left-right', t('admin.actions.move', { name: label })),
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
