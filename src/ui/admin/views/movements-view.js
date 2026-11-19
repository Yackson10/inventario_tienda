import { MovementType } from '../../../domain/movement.js';
import { productImage } from '../../shared/components/product-image.js';
import { $, h } from '../../shared/lib/dom.js';
import { formatDateTime, formatNumber, formatRelativeTime } from '../../shared/lib/format.js';
import { movementBadge } from '../components/badges.js';

/** Historial completo de entradas, salidas y ventas. */
export class MovementsView {
  title = 'Movimientos';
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
    const movements = await this.#inventory.listMovements({ type });

    this.#tableBody.replaceChildren(...movements.map((movement) => this.#row(movement)));
    this.#count.textContent = `${formatNumber(movements.length)} ${movements.length === 1 ? 'registro' : 'registros'}`;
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
          h('span', { className: 'cell-primary', text: product.name || 'Sin nombre' }),
        ])
        : h('span', { className: 'muted', text: 'Producto eliminado' })),
      h('td', {}, movementBadge(movement)),
      h('td', {
        className: `num quantity quantity--${isEntry ? 'in' : 'out'}`,
        text: `${isEntry ? '+' : '−'}${formatNumber(movement.quantity)}`,
      }),
      h('td', { className: 'muted', text: movement.reason || '—' }),
    ]);
  }
}
