import { BUCKET_UNIT, PeriodKind, createPeriod, shiftPeriod } from '../../../domain/period.js';
import { productImage } from '../../shared/components/product-image.js';
import { $, h, icon } from '../../shared/lib/dom.js';
import { formatCompactMoney, formatMoney, formatNumber } from '../../shared/lib/format.js';
import { ColumnChart } from '../components/column-chart.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import {
  BUCKET_NAME,
  NO_PREVIOUS_LABEL,
  PREVIOUS_LABEL,
  bucketLongLabel,
  bucketShortLabel,
  fileDate,
  periodLabel,
} from '../lib/period-labels.js';

const FILE_KIND = Object.freeze({
  [PeriodKind.DAY]: 'dia',
  [PeriodKind.WEEK]: 'semana',
  [PeriodKind.MONTH]: 'mes',
  [PeriodKind.YEAR]: 'ano',
});

const percent = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 0 });
const pesos = (cents) => Math.round(cents / 100);

/** Reportes de ventas por día, semana, mes o año, con comparación y exportación. */
export class ReportsView {
  title = 'Reportes';
  #reports;
  #root;
  #chart;
  #kind = PeriodKind.WEEK;
  #reference = new Date();
  /** @type {import('../../../application/report-service.js').SalesReport | null} */
  #report = null;

  /**
   * @param {HTMLElement} root
   * @param {import('../admin-app.js').AdminServices} services
   */
  constructor(root, { reports }) {
    this.#root = root;
    this.#reports = reports;
    this.#chart = new ColumnChart($('[data-role="chart"]', root));
    this.#bindEvents();
  }

  async render() {
    const period = createPeriod(this.#kind, this.#reference);
    const report = await this.#reports.getSalesReport(period);
    this.#report = report;

    $('[data-role="period-label"]', this.#root).textContent = periodLabel(period);
    // No tiene sentido navegar hacia el futuro.
    $('[data-action="next"]', this.#root).disabled = period.end > new Date();

    this.#renderStats(report);
    this.#renderChart(report);
    this.#renderBucketTable(report);
    this.#renderTopProducts(report.topProducts);
  }

  #bindEvents() {
    const root = this.#root;
    $('[data-role="kind"]', root).addEventListener('change', (event) => {
      this.#kind = event.target.value;
      this.render();
    });
    $('[data-action="prev"]', root).addEventListener('click', () => this.#shift(-1));
    $('[data-action="next"]', root).addEventListener('click', () => this.#shift(1));
    $('[data-action="today"]', root).addEventListener('click', () => {
      this.#reference = new Date();
      this.render();
    });
    $('[data-action="export"]', root).addEventListener('click', () => this.#export());
    $('[data-action="print"]', root).addEventListener('click', () => window.print());
  }

  #shift(steps) {
    this.#reference = shiftPeriod(createPeriod(this.#kind, this.#reference), steps).start;
    this.render();
  }

  #renderStats({ totals, previousTotals, period }) {
    const set = (key, text) => { $(`[data-stat="${key}"]`, this.#root).textContent = text; };
    const margin = totals.revenueCents > 0 ? totals.profitCents / totals.revenueCents : null;

    set('revenue', formatMoney(totals.revenueCents));
    set('creditPart', totals.creditCents > 0 ? `de eso, fiado: ${formatMoney(totals.creditCents)}` : '');
    set('profit', formatMoney(totals.profitCents));
    set('margin', margin === null ? 'sin ventas' : `margen ${percent.format(margin)}`);
    set('salesCount', formatNumber(totals.salesCount));
    set('unitsSold', `${formatNumber(totals.unitsSold)} unidades vendidas`);
    set('averageTicket', formatMoney(totals.averageTicketCents));

    $('[data-role="revenue-delta"]', this.#root)
      .replaceChildren(deltaBadge(totals.revenueCents, previousTotals.revenueCents, period.kind));
  }

  #renderChart({ buckets, period }) {
    $('[data-role="chart-title"]', this.#root).textContent = `Ventas por ${BUCKET_NAME[BUCKET_UNIT[period.kind]]}`;
    this.#chart.render(buckets.map((bucket) => ({
      label: bucketShortLabel(bucket, period.kind),
      longLabel: bucketLongLabel(bucket, period.kind),
      value: bucket.revenueCents,
      valueText: formatMoney(bucket.revenueCents),
      detail: `${formatNumber(bucket.salesCount)} ${bucket.salesCount === 1 ? 'venta' : 'ventas'}`,
    })), { formatTick: (cents) => formatCompactMoney(cents) });
  }

  #renderBucketTable({ buckets, period }) {
    $('[data-role="bucket-rows"]', this.#root).replaceChildren(...buckets.map((bucket) => h('tr', {}, [
      h('td', { text: bucketLongLabel(bucket, period.kind) }),
      h('td', { className: 'num', text: formatNumber(bucket.salesCount) }),
      h('td', { className: 'num', text: formatMoney(bucket.revenueCents) }),
    ])));
  }

  #renderTopProducts(rows) {
    $('[data-role="top-rows"]', this.#root).replaceChildren(...rows.map((row, index) => h('tr', {}, [
      h('td', { className: 'rank muted', text: String(index + 1) }),
      h('td', {}, [
        h('div', { className: 'product-cell' }, [
          productImage(row.product ?? { image: '❔' }, 'product-image--sm'),
          h('span', { className: 'cell-primary', text: row.product?.name || 'Producto eliminado' }),
        ]),
      ]),
      h('td', { className: 'num', text: formatNumber(row.units) }),
      h('td', { className: 'num', text: formatMoney(row.revenueCents) }),
      h('td', { className: 'num muted', text: formatMoney(row.profitCents) }),
    ])));
    $('[data-role="top-empty"]', this.#root).hidden = rows.length > 0;
  }

  #export() {
    if (!this.#report) return;
    const { period, totals, buckets, topProducts } = this.#report;

    const csv = toCsv([
      ['Reporte de ventas', periodLabel(period)],
      ['Total vendido (pesos)', pesos(totals.revenueCents)],
      ['De eso, fiado (pesos)', pesos(totals.creditCents)],
      ['Costo de lo vendido (pesos)', pesos(totals.costCents)],
      ['Ganancia (pesos)', pesos(totals.profitCents)],
      ['Número de ventas', totals.salesCount],
      ['Ticket promedio (pesos)', pesos(totals.averageTicketCents)],
      ['Unidades vendidas', totals.unitsSold],
      [],
      [`Por ${BUCKET_NAME[BUCKET_UNIT[period.kind]]}`, 'Ventas', 'Total vendido (pesos)'],
      ...buckets.map((b) => [bucketLongLabel(b, period.kind), b.salesCount, pesos(b.revenueCents)]),
      [],
      ['Producto', 'Unidades', 'Vendido (pesos)', 'Ganancia (pesos)'],
      ...topProducts.map((p) => [p.product?.name || 'Producto eliminado', p.units, pesos(p.revenueCents), pesos(p.profitCents)]),
    ]);

    downloadCsv(`reporte-${FILE_KIND[period.kind]}-${fileDate(period.start)}.csv`, csv);
  }
}

/** Variación frente al período anterior, con ícono + texto (nunca solo color). */
function deltaBadge(current, previous, kind) {
  if (previous === 0) {
    return h('span', { className: 'delta delta--neutral', text: NO_PREVIOUS_LABEL[kind] });
  }
  const change = (current - previous) / previous;
  const variant = change > 0 ? 'up' : change < 0 ? 'down' : 'neutral';
  return h('span', { className: `delta delta--${variant}` }, [
    variant !== 'neutral' && icon(variant === 'up' ? 'trending-up' : 'trending-down'),
    `${change > 0 ? '+' : ''}${percent.format(change)} ${PREVIOUS_LABEL[kind]}`,
  ]);
}
