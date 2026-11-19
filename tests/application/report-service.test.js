import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { ReportService } from '../../src/application/report-service.js';
import { PeriodKind, createPeriod } from '../../src/domain/period.js';
import { createSale } from '../../src/domain/sale.js';
import { InMemoryRepository } from '../../src/infrastructure/in-memory-repository.js';

const coffee = { id: 'coffee', name: 'Café', image: '☕', costCents: 500_000, priceCents: 850_000 };
const rice = { id: 'rice', name: 'Arroz', image: '🍚', costCents: 200_000, priceCents: 300_000 };

function sale(id, date, items) {
  return createSale({ items }, { id, now: date.toISOString() });
}

describe('ReportService', () => {
  let report;

  beforeEach(async () => {
    const sales = new InMemoryRepository([
      // Semana del lunes 16 de noviembre de 2026
      sale('s1', new Date(2026, 10, 16, 9), [
        { productId: 'coffee', quantity: 2, unitPriceCents: 850_000, unitCostCents: 500_000 },
      ]),
      sale('s2', new Date(2026, 10, 18, 14), [
        { productId: 'rice', quantity: 3, unitPriceCents: 300_000, unitCostCents: 200_000 },
        { productId: 'coffee', quantity: 1, unitPriceCents: 850_000, unitCostCents: 500_000 },
      ]),
      // Semana anterior; venta antigua sin costo guardado → usa el costo actual
      sale('s3', new Date(2026, 10, 10, 10), [
        { productId: 'rice', quantity: 1, unitPriceCents: 300_000 },
      ]),
    ]);
    report = new ReportService({ saleRepository: sales, productRepository: new InMemoryRepository([coffee, rice]) });
  });

  it('calcula totales, ganancia y ticket promedio del período', async () => {
    const { totals } = await report.getSalesReport(createPeriod(PeriodKind.WEEK, new Date(2026, 10, 18)));
    assert.deepEqual(totals, {
      revenueCents: 1_700_000 + 1_750_000,
      creditCents: 0,
      costCents: 1_000_000 + 600_000 + 500_000,
      profitCents: 3_450_000 - 2_100_000,
      salesCount: 2,
      unitsSold: 6,
      averageTicketCents: 1_725_000,
    });
  });

  it('compara con el período anterior usando el costo actual si falta', async () => {
    const { previousTotals } = await report.getSalesReport(createPeriod(PeriodKind.WEEK, new Date(2026, 10, 18)));
    assert.equal(previousTotals.revenueCents, 300_000);
    assert.equal(previousTotals.profitCents, 100_000);
  });

  it('reparte las ventas en tramos (días de la semana)', async () => {
    const { buckets } = await report.getSalesReport(createPeriod(PeriodKind.WEEK, new Date(2026, 10, 18)));
    assert.equal(buckets.length, 7);
    assert.equal(buckets[0].revenueCents, 1_700_000); // lunes
    assert.equal(buckets[2].revenueCents, 1_750_000); // miércoles
    assert.equal(buckets[1].salesCount, 0);
  });

  it('ordena los productos más vendidos por dinero', async () => {
    const { topProducts } = await report.getSalesReport(createPeriod(PeriodKind.MONTH, new Date(2026, 10, 18)));
    assert.deepEqual(topProducts.map((p) => [p.productId, p.units]), [['coffee', 3], ['rice', 4]]);
    assert.equal(topProducts[0].product.name, 'Café');
  });

  it('devuelve ceros en un período sin ventas', async () => {
    const { totals, topProducts } = await report.getSalesReport(createPeriod(PeriodKind.DAY, new Date(2026, 0, 1)));
    assert.equal(totals.revenueCents, 0);
    assert.equal(totals.averageTicketCents, 0);
    assert.deepEqual(topProducts, []);
  });
});
