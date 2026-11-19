import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { InventoryService } from '../../src/application/inventory-service.js';
import { SALE_MOVEMENT_REASON, SalesService } from '../../src/application/sales-service.js';
import { InsufficientStockError, NotFoundError, ValidationError } from '../../src/domain/errors.js';
import { MovementType } from '../../src/domain/movement.js';
import { InMemoryRepository } from '../../src/infrastructure/in-memory-repository.js';

function createServices() {
  let sequence = 0;
  let tick = 0;
  const deps = {
    productRepository: new InMemoryRepository(),
    movementRepository: new InMemoryRepository(),
    saleRepository: new InMemoryRepository(),
    clock: () => new Date(Date.UTC(2026, 0, 1, 12, 0, tick++)).toISOString(),
    idGenerator: () => `id-${++sequence}`,
  };
  return { inventory: new InventoryService(deps), sales: new SalesService(deps) };
}

describe('SalesService', () => {
  let inventory;
  let sales;
  let coffee;
  let rice;

  beforeEach(async () => {
    ({ inventory, sales } = createServices());
    coffee = await inventory.addProduct({ image: '☕', name: 'Café', priceCents: 850_000, costCents: 500_000, stock: 10 });
    rice = await inventory.addProduct({ image: '🍚', name: 'Arroz', priceCents: 300_000, costCents: 200_000, stock: 2 });
  });

  it('descuenta stock y registra un movimiento de venta por producto', async () => {
    const sale = await sales.registerSale({
      items: [{ productId: coffee.id, quantity: 2 }, { productId: rice.id, quantity: 1 }],
      receivedCents: 2_000_000,
    });

    assert.equal(sale.totalCents, 2 * 850_000 + 300_000);
    assert.equal(sale.changeCents, 2_000_000 - 2_000_000);
    assert.equal((await inventory.getProduct(coffee.id)).stock, 8);
    assert.equal((await inventory.getProduct(rice.id)).stock, 1);

    const saleMovements = (await inventory.listMovements()).filter((m) => m.reason === SALE_MOVEMENT_REASON);
    assert.equal(saleMovements.length, 2);
    assert.ok(saleMovements.every((m) => m.type === MovementType.OUT));
  });

  it('une líneas repetidas del mismo producto', async () => {
    const sale = await sales.registerSale({
      items: [{ productId: coffee.id, quantity: 1 }, { productId: coffee.id, quantity: 2 }],
    });
    assert.equal(sale.items.length, 1);
    assert.equal(sale.items[0].quantity, 3);
  });

  it('usa el precio del catálogo, no el de la interfaz', async () => {
    const sale = await sales.registerSale({
      items: [{ productId: coffee.id, quantity: 1, unitPriceCents: 1 }],
    });
    assert.equal(sale.totalCents, 850_000);
  });

  it('no modifica nada si un producto no tiene stock suficiente', async () => {
    await assert.rejects(
      sales.registerSale({ items: [{ productId: coffee.id, quantity: 1 }, { productId: rice.id, quantity: 5 }] }),
      InsufficientStockError,
    );
    assert.equal((await inventory.getProduct(coffee.id)).stock, 10);
    assert.equal((await sales.getSummarySince('2000-01-01T00:00:00.000Z')).count, 0);
  });

  it('no modifica nada si falta dinero', async () => {
    await assert.rejects(
      sales.registerSale({ items: [{ productId: coffee.id, quantity: 1 }], receivedCents: 100_000 }),
      ValidationError,
    );
    assert.equal((await inventory.getProduct(coffee.id)).stock, 10);
  });

  it('falla si un producto ya no existe', async () => {
    await assert.rejects(sales.registerSale({ items: [{ productId: 'nope', quantity: 1 }] }), NotFoundError);
  });

  it('resume lo vendido desde una fecha', async () => {
    await sales.registerSale({ items: [{ productId: coffee.id, quantity: 1 }] });
    await sales.registerSale({ items: [{ productId: rice.id, quantity: 1 }] });

    assert.deepEqual(await sales.getSummarySince('2026-01-01T00:00:00.000Z'), { count: 2, totalCents: 1_150_000 });
    assert.deepEqual(await sales.getSummarySince('2026-01-02T00:00:00.000Z'), { count: 0, totalCents: 0 });
  });
});
