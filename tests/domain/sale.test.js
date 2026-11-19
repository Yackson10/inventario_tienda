import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ValidationError } from '../../src/domain/errors.js';
import { createSale } from '../../src/domain/sale.js';

const context = { id: 's-1', now: '2026-01-01T10:00:00.000Z' };
const items = [
  { productId: 'a', quantity: 2, unitPriceCents: 250_000 },
  { productId: 'b', quantity: 1, unitPriceCents: 100_000 },
];

describe('createSale', () => {
  it('calcula total y vueltas', () => {
    const sale = createSale({ items, receivedCents: 1_000_000 }, context);
    assert.equal(sale.totalCents, 600_000);
    assert.equal(sale.changeCents, 400_000);
    assert.ok(Object.isFrozen(sale));
    assert.ok(Object.isFrozen(sale.items));
  });

  it('acepta pago exacto sin indicar el dinero recibido', () => {
    const sale = createSale({ items }, context);
    assert.equal(sale.receivedCents, 0);
    assert.equal(sale.changeCents, 0);
  });

  it('rechaza una venta vacía', () => {
    assert.throws(() => createSale({ items: [] }, context), ValidationError);
  });

  it('rechaza dinero insuficiente', () => {
    assert.throws(
      () => createSale({ items, receivedCents: 500_000 }, context),
      (error) => error instanceof ValidationError && error.field === 'receivedCents',
    );
  });

  it('rechaza cantidades no válidas', () => {
    assert.throws(() => createSale({ items: [{ productId: 'a', quantity: 0, unitPriceCents: 1 }] }, context), ValidationError);
    assert.throws(() => createSale({ items: [{ productId: 'a', quantity: 1.5, unitPriceCents: 1 }] }, context), ValidationError);
  });
});
