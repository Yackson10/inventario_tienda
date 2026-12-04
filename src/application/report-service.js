import { isWithin, shiftPeriod } from '../domain/period.js';
import { isCreditSale } from '../domain/sale.js';

const TOP_PRODUCTS_LIMIT = 10;

/**
 * @typedef {Object} SalesTotals
 * @property {number} revenueCents       Total vendido (contado + fiado).
 * @property {number} creditCents        Parte del total que se vendió fiada.
 * @property {number} costCents          Costo de lo vendido.
 * @property {number} profitCents        Ganancia = vendido − costo.
 * @property {number} salesCount         Número de ventas.
 * @property {number} unitsSold
 * @property {number} averageTicketCents Promedio por venta.
 *
 * @typedef {Object} SalesReport
 * @property {import('../domain/period.js').Period} period
 * @property {SalesTotals} totals
 * @property {SalesTotals} previousTotals  Mismo cálculo para el período anterior (comparación).
 * @property {Array<{ start: Date, end: Date, revenueCents: number, salesCount: number }>} buckets
 * @property {Array<{ productId: string, product: Object | null, units: number, revenueCents: number, profitCents: number }>} topProducts
 */

/** Reportes de ventas por período. Solo lectura. */
export class ReportService {
  #sales;
  #products;

  /**
   * @param {Object} deps
   * @param {import('./inventory-service.js').Repository<any>} deps.saleRepository
   * @param {import('./inventory-service.js').Repository<any>} deps.productRepository
   */
  constructor({ saleRepository, productRepository }) {
    this.#sales = saleRepository;
    this.#products = productRepository;
  }

  /**
   * @param {import('../domain/period.js').Period} period
   * @returns {Promise<SalesReport>}
   */
  async getSalesReport(period) {
    const previous = shiftPeriod(period, -1);
    // Solo las ventas del período y del anterior (para comparar), no toda la historia.
    const [sales, products] = await Promise.all([
      this.#sales.find({ from: previous.start.toISOString(), to: period.end.toISOString() }),
      this.#products.findAll(),
    ]);
    const productsById = new Map(products.map((p) => [p.id, p]));

    const current = sales.filter((sale) => isWithin(period, sale.createdAt));
    const before = sales.filter((sale) => isWithin(previous, sale.createdAt));

    return {
      period,
      totals: summarize(current, productsById),
      previousTotals: summarize(before, productsById),
      buckets: period.buckets.map((bucket) => {
        const inBucket = current.filter((sale) => isWithin(bucket, sale.createdAt));
        return {
          start: bucket.start,
          end: bucket.end,
          revenueCents: sum(inBucket, (sale) => sale.totalCents),
          salesCount: inBucket.length,
        };
      }),
      topProducts: rankProducts(current, productsById),
    };
  }
}

function summarize(sales, productsById) {
  const items = sales.flatMap((sale) => sale.items);
  const revenueCents = sum(sales, (sale) => sale.totalCents);
  const costCents = sum(items, (item) => itemCost(item, productsById));
  return {
    revenueCents,
    creditCents: sum(sales.filter(isCreditSale), (sale) => sale.totalCents),
    costCents,
    profitCents: revenueCents - costCents,
    salesCount: sales.length,
    unitsSold: sum(items, (item) => item.quantity),
    averageTicketCents: sales.length ? Math.round(revenueCents / sales.length) : 0,
  };
}

function rankProducts(sales, productsById) {
  const byProduct = new Map();
  for (const item of sales.flatMap((sale) => sale.items)) {
    const row = byProduct.get(item.productId) ?? { units: 0, revenueCents: 0, costCents: 0 };
    row.units += item.quantity;
    row.revenueCents += item.quantity * item.unitPriceCents;
    row.costCents += itemCost(item, productsById);
    byProduct.set(item.productId, row);
  }

  return [...byProduct]
    .map(([productId, row]) => ({
      productId,
      product: productsById.get(productId) ?? null,
      units: row.units,
      revenueCents: row.revenueCents,
      profitCents: row.revenueCents - row.costCents,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents || b.units - a.units)
    .slice(0, TOP_PRODUCTS_LIMIT);
}

/**
 * Costo de un ítem vendido. Las ventas guardan el costo del momento;
 * las antiguas (sin ese dato) usan el costo actual del producto.
 */
function itemCost(item, productsById) {
  const unitCost = item.unitCostCents ?? productsById.get(item.productId)?.costCents ?? 0;
  return unitCost * item.quantity;
}

function sum(items, selector) {
  return items.reduce((total, item) => total + selector(item), 0);
}
