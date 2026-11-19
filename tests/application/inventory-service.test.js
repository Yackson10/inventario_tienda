import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { InventoryService } from '../../src/application/inventory-service.js';
import { ConflictError, InsufficientStockError, NotFoundError } from '../../src/domain/errors.js';
import { MovementType } from '../../src/domain/movement.js';
import { InMemoryRepository } from '../../src/infrastructure/in-memory-repository.js';

function createTestService() {
  let sequence = 0;
  let tick = 0;
  return new InventoryService({
    productRepository: new InMemoryRepository(),
    movementRepository: new InMemoryRepository(),
    // Reloj determinista que avanza un segundo por llamada.
    clock: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString(),
    idGenerator: () => `id-${++sequence}`,
  });
}

const coffee = { sku: 'CAF-001', name: 'Café', category: 'Bebidas', priceCents: 850, costCents: 500, stock: 10, minStock: 3 };
const tea = { sku: 'TE-001', name: 'Té verde', category: 'Bebidas', priceCents: 400, costCents: 200, stock: 2, minStock: 5 };
const soap = { sku: 'JAB-001', name: 'Jabón', category: 'Limpieza', priceCents: 300, costCents: 100, stock: 0, minStock: 0 };

describe('InventoryService', () => {
  let service;

  beforeEach(() => {
    service = createTestService();
  });

  describe('addProduct', () => {
    it('registra el stock inicial como movimiento de entrada', async () => {
      const product = await service.addProduct(coffee);
      const movements = await service.listMovements();

      assert.equal(movements.length, 1);
      assert.equal(movements[0].type, MovementType.IN);
      assert.equal(movements[0].quantity, 10);
      assert.equal(movements[0].product.id, product.id);
    });

    it('no crea movimiento si el stock inicial es 0', async () => {
      await service.addProduct(soap);
      assert.equal((await service.listMovements()).length, 0);
    });

    it('permite varios productos sin SKU', async () => {
      await service.addProduct({ ...coffee, sku: '', image: '☕' });
      await service.addProduct({ ...tea, sku: '', image: '🍵' });
      assert.equal((await service.listProducts()).length, 2);
    });

    it('rechaza SKU duplicado sin importar mayúsculas', async () => {
      await service.addProduct(coffee);
      await assert.rejects(service.addProduct({ ...tea, sku: 'caf-001' }), ConflictError);
    });
  });

  describe('updateProduct', () => {
    it('permite conservar el mismo SKU', async () => {
      const product = await service.addProduct(coffee);
      const updated = await service.updateProduct(product.id, { ...coffee, name: 'Café premium' });
      assert.equal(updated.name, 'Café premium');
    });

    it('rechaza cambiar a un SKU ya usado', async () => {
      await service.addProduct(coffee);
      const other = await service.addProduct(tea);
      await assert.rejects(service.updateProduct(other.id, { sku: 'CAF-001' }), ConflictError);
    });

    it('falla si el producto no existe', async () => {
      await assert.rejects(service.updateProduct('nope', coffee), NotFoundError);
    });
  });

  describe('registerMovement', () => {
    it('una salida descuenta stock', async () => {
      const product = await service.addProduct(coffee);
      const result = await service.registerMovement({
        productId: product.id, type: MovementType.OUT, quantity: 4, reason: 'Venta',
      });

      assert.equal(result.product.stock, 6);
      assert.equal((await service.getProduct(product.id)).stock, 6);
    });

    it('una salida mayor al stock falla y no persiste nada', async () => {
      const product = await service.addProduct(coffee);

      await assert.rejects(
        service.registerMovement({ productId: product.id, type: MovementType.OUT, quantity: 11 }),
        InsufficientStockError,
      );
      assert.equal((await service.getProduct(product.id)).stock, 10);
      assert.equal((await service.listMovements()).length, 1);
    });
  });

  describe('consultas', () => {
    beforeEach(async () => {
      await service.addProduct(coffee);
      await service.addProduct(tea);
      await service.addProduct(soap);
    });

    it('filtra por texto, categoría y stock bajo', async () => {
      assert.deepEqual((await service.listProducts({ query: 'té' })).map((p) => p.sku), ['TE-001']);
      assert.deepEqual((await service.listProducts({ query: 'jab-' })).map((p) => p.sku), ['JAB-001']);
      assert.equal((await service.listProducts({ category: 'Bebidas' })).length, 2);
      assert.deepEqual(
        (await service.listProducts({ lowStockOnly: true })).map((p) => p.sku).sort(),
        ['JAB-001', 'TE-001'],
      );
    });

    it('ordena por nombre', async () => {
      const names = (await service.listProducts()).map((p) => p.name);
      assert.deepEqual(names, ['Café', 'Jabón', 'Té verde']);
    });

    it('calcula el resumen', async () => {
      assert.deepEqual(await service.getSummary(), {
        productCount: 3,
        totalUnits: 12,
        inventoryValueCents: 10 * 500 + 2 * 200,
        lowStockCount: 2,
      });
    });

    it('agrupa el valor por categoría de mayor a menor', async () => {
      assert.deepEqual(await service.getValueByCategory(), [
        { category: 'Bebidas', valueCents: 5400 },
        { category: 'Limpieza', valueCents: 0 },
      ]);
    });

    it('lista movimientos del más reciente al más antiguo', async () => {
      const movements = await service.listMovements();
      assert.deepEqual(movements.map((m) => m.product.sku), ['TE-001', 'CAF-001']);
    });

    it('conserva el historial al eliminar un producto', async () => {
      const [first] = await service.listProducts({ query: 'café' });
      await service.removeProduct(first.id);

      const movements = await service.listMovements();
      const orphan = movements.find((m) => m.productId === first.id);
      assert.ok(orphan);
      assert.equal(orphan.product, null);
    });
  });
});
