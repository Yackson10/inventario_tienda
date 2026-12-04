import { APP_CONFIG } from '../../../config.js';
import { MovementType } from '../../../domain/movement.js';
import { productImage } from '../../shared/components/product-image.js';
import { $, h, icon } from '../../shared/lib/dom.js';
import {
  formatCompactMoney,
  formatMoney,
  formatNumber,
  formatRelativeTime,
  startOfTodayIso,
} from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';

const MAX_LOW_STOCK_ITEMS = 5;
const MAX_CHART_ROWS = 6;

/** Resumen: ventas del día, métricas, alertas de stock, valor por categoría y actividad. */
export class DashboardView {
  title = t('admin.views.dashboard');
  #services;
  #onRestock;
  #root;

  /**
   * @param {HTMLElement} root
   * @param {import('../admin-app.js').AdminServices} services
   * @param {{ onRestock: (product: Object) => void }} actions
   */
  constructor(root, services, { onRestock }) {
    this.#root = root;
    this.#services = services;
    this.#onRestock = onRestock;
  }

  async render() {
    const { inventory, sales } = this.#services;
    const [summary, salesToday, lowStock, valueByCategory, activity, creditTotals] = await Promise.all([
      inventory.getSummary(),
      sales.getSummarySince(startOfTodayIso()),
      inventory.listLowStock(),
      inventory.getValueByCategory(),
      inventory.listMovements({ limit: APP_CONFIG.recentActivityLimit }),
      this.#services.credit.getTotals(),
    ]);

    this.#renderStats(summary, salesToday, creditTotals);
    this.#renderLowStock(lowStock);
    this.#renderCategoryChart(valueByCategory);
    this.#renderActivity(activity);
  }

  #renderStats(summary, salesToday, creditTotals) {
    const values = {
      salesToday: formatMoney(salesToday.totalCents),
      salesCount: t('admin.count.sales', { count: salesToday.count, formatted: formatNumber(salesToday.count) }),
      outstanding: formatMoney(creditTotals.outstandingCents),
      debtorsCount: t('admin.count.customers', { count: creditTotals.debtorsCount, formatted: formatNumber(creditTotals.debtorsCount) }),
      inventoryValue: formatMoney(summary.inventoryValueCents),
      productCount: formatNumber(summary.productCount),
      totalUnits: t('admin.count.units', { count: summary.totalUnits, formatted: formatNumber(summary.totalUnits) }),
      lowStockCount: formatNumber(summary.lowStockCount),
    };
    for (const [key, value] of Object.entries(values)) {
      $(`[data-stat="${key}"]`, this.#root).textContent = value;
    }
    $('[data-stat-card="lowStockCount"]', this.#root)
      .classList.toggle('stat--alert', summary.lowStockCount > 0);
  }

  #renderLowStock(products) {
    const list = $('[data-role="low-stock-list"]', this.#root);
    const items = products.slice(0, MAX_LOW_STOCK_ITEMS).map((product) => {
      const ratio = product.minStock > 0 ? Math.min(product.stock / product.minStock, 1) : 0;
      const restock = h('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        'aria-label': t('admin.actions.restockNamed', { name: product.name }),
      }, [icon('plus'), t('admin.actions.restock')]);
      restock.addEventListener('click', () => this.#onRestock(product));

      return h('li', { className: 'list-item' }, [
        productImage(product, 'product-image--sm'),
        h('div', { className: 'list-item__main' }, [
          h('p', { className: 'list-item__title', text: product.name || t('common.fallback.noName') }),
          h('p', { className: 'list-item__meta', text: t('admin.product.lowStockMeta', { stock: formatNumber(product.stock), min: formatNumber(product.minStock) }) }),
          h('div', { className: 'meter', role: 'presentation' }, [
            h('div', { className: 'meter__fill', style: { '--value': `${ratio * 100}%` } }),
          ]),
        ]),
        restock,
      ]);
    });

    list.replaceChildren(...items);
    $('[data-role="low-stock-empty"]', this.#root).hidden = items.length > 0;
  }

  #renderCategoryChart(rows) {
    const chart = $('[data-role="category-chart"]', this.#root);
    const visible = rows.slice(0, MAX_CHART_ROWS);
    const max = Math.max(...visible.map((row) => row.valueCents), 1);

    chart.replaceChildren(...visible.map((row) => h('li', { className: 'bar-row' }, [
      h('span', { className: 'bar-row__label', text: row.category }),
      h('div', { className: 'bar-row__track' }, [
        h('div', { className: 'bar-row__fill', style: { '--value': `${(row.valueCents / max) * 100}%` } }),
      ]),
      h('span', {
        className: 'bar-row__value',
        text: formatCompactMoney(row.valueCents),
        title: formatMoney(row.valueCents),
      }),
    ])));
    $('[data-role="category-empty"]', this.#root).hidden = visible.length > 0;
  }

  #renderActivity(movements) {
    const list = $('[data-role="activity-list"]', this.#root);
    const items = movements.map((movement) => {
      const isEntry = movement.type === MovementType.IN;
      const productName = movement.product?.name || t('common.fallback.deletedProduct');
      return h('li', { className: 'activity' }, [
        h('span', { className: `activity__icon activity__icon--${isEntry ? 'in' : 'out'}` }, [
          icon(isEntry ? 'arrow-down-left' : 'arrow-up-right'),
        ]),
        h('div', { className: 'activity__main' }, [
          h('p', { className: 'activity__title' }, [
            h('strong', { text: `${isEntry ? '+' : '−'}${formatNumber(movement.quantity)}` }),
            ` ${productName}`,
          ]),
          h('p', { className: 'activity__meta', text: movement.reason || t(isEntry ? 'admin.movement.in' : 'admin.movement.out') }),
        ]),
        h('time', {
          className: 'activity__time',
          datetime: movement.createdAt,
          text: formatRelativeTime(movement.createdAt),
        }),
      ]);
    });

    list.replaceChildren(...items);
    $('[data-role="activity-empty"]', this.#root).hidden = items.length > 0;
  }
}
