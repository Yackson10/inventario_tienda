import { MovementType } from '../../../domain/movement.js';
import { productImage } from '../../shared/components/product-image.js';
import { $, h } from '../../shared/lib/dom.js';
import { formatDateTime, formatNumber, formatRelativeTime } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { movementBadge } from '../components/badges.js';

/** Máximo de filas en la tabla: con años de historia, dibujar todo haría lenta la página. */
const MAX_ROWS = 500;

/** Historial de entradas, salidas y ventas (lo más reciente primero). */
export class MovementsView {
  title = t('admin.views.movements');
  #inventory;
  #filters;
  #tableBody;
  #emptyState;
  #count;

  /**
   * @param {HTMLElement} root
   * @param {import('../admin-app.js').AdminServices} services
   */
  constructor(root, { inventory }) {
    this.#inventory = inventory;
    this.#filters = $('[data-role="filters"]', root);
    this.#tableBody = $('tbody', root);
    this.#emptyState = $('[data-role="empty"]', root);
    this.#count = $('[data-role="count"]', root);

    this.#filters.addEventListener('input', () => this.render());
    this.#filters.addEventListener('submit', (event) => event.preventDefault());
  }

  async render() {
    const type = String(new FormData(this.#filters).get('type') ?? '');
    // Se pide uno de más solo para saber si hay registros más antiguos.
    const found = await this.#inventory.listMovements({ type, limit: MAX_ROWS + 1 });
    const movements = found.slice(0, MAX_ROWS);

    this.#tableBody.replaceChildren(...movements.map((movement) => this.#row(movement)));
    this.#count.textContent = found.length > MAX_ROWS
      ? t('admin.count.latestRecords', { formatted: formatNumber(MAX_ROWS) })
      : t('admin.count.records', { count: movements.length, formatted: formatNumber(movements.length) });
    this.#emptyState.hidden = movements.length > 0;
  }

  #row(movement) {
    const isEntry = movement.type === MovementType.IN;
    const product = movement.product;

    return h('tr', {}, [
      h('td', {}, [
        h('time', { datetime: movement.createdAt, className: 'cell-primary', text: formatDateTime(movement.createdAt) }),
        h('p', { className: 'cell-secondary', text: formatRelativeTime(movement.createdAt) }),
      ]),
      h('td', {}, product
        ? h('div', { className: 'product-cell' }, [
          productImage(product, 'product-image--xs'),
          h('span', { className: 'cell-primary', text: product.name || t('common.fallback.noName') }),
        ])
        : h('span', { className: 'muted', text: t('common.fallback.deletedProduct') })),
      h('td', {}, movementBadge(movement)),
      h('td', {
        className: `num quantity quantity--${isEntry ? 'in' : 'out'}`,
        text: `${isEntry ? '+' : '−'}${formatNumber(movement.quantity)}`,
      }),
      h('td', { className: 'muted', text: movement.reason || t('common.fallback.emptyCell') }),
    ]);
  }
}
