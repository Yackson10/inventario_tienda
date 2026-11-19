import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { InsufficientStockError, ValidationError } from '../../src/domain/errors.js';
import {
  changeStock,
  createProduct,
  inventoryValueCents,
  isLowStock,
  updateProductDetails,
} from '../../src/domain/product.js';

const context = { id: 'p-1', now: '2026-01-01T00:00:00.000Z' };
const validInput = {
  sku: ' caf-001 ',
  name: '  Café molido 500 g ',
  category: 'Bebidas',
  priceCents: 850,
  costCents: 520,
  stock: 10,
  minStock: 3,
};

describe('createProduct', () => {
  it('normaliza SKU y nombre', () => {
    const product = createProduct(validInput, context);
    assert.equal(product.sku, 'CAF-001');
    assert.equal(product.name, 'Café molido 500 g');
    assert.equal(product.createdAt, context.now);
  });

  it('devuelve un objeto inmutable', () => {
    const product = createProduct(validInput, context);
    assert.ok(Object.isFrozen(product));
  });

  it('rechaza un SKU con caracteres no permitidos', () => {
    assert.throws(
      () => createProduct({ ...validInput, sku: 'caf 001' }, context),
      (error) => error instanceof ValidationError && error.field === 'sku',
    );
  });

  it('exige imagen o nombre para poder reconocer el producto', () => {
    assert.throws(
      () => createProduct({ ...validInput, name: '   ', image: '' }, context),
      (error) => error instanceof ValidationError && error.field === 'image',
    );
  });

  it('acepta un producto solo con imagen y sin SKU', () => {
    const product = createProduct({ ...validInput, name: '', sku: '', image: '☕' }, context);
    assert.equal(product.image, '☕');
    assert.equal(product.sku, '');
  });

  it('rechaza fotos demasiado grandes', () => {
    assert.throws(
      () => createProduct({ ...validInput, image: `data:image/jpeg;base64,${'A'.repeat(300_001)}` }, context),
      (error) => error instanceof ValidationError && error.field === 'image',
    );
  });

  for (const field of ['priceCents', 'costCents', 'stock', 'minStock']) {
    it(`rechaza ${field} negativo o no entero`, () => {
      for (const value of [-1, 1.5, Number.NaN]) {
        assert.throws(
          () => createProduct({ ...validInput, [field]: value }, context),
          (error) => error instanceof ValidationError && error.field === field,
        );
      }
    });
  }
});

describe('updateProductDetails', () => {
  it('actualiza datos descriptivos sin tocar el stock', () => {
    const product = createProduct(validInput, context);
    const updated = updateProductDetails(
      product,
      { name: 'Café en grano', stock: 999 },
      { now: '2026-02-01T00:00:00.000Z' },
    );
    assert.equal(updated.name, 'Café en grano');
    assert.equal(updated.stock, product.stock);
    assert.equal(updated.createdAt, product.createdAt);
    assert.equal(updated.updatedAt, '2026-02-01T00:00:00.000Z');
  });
});

describe('changeStock', () => {
  const product = createProduct(validInput, context);

  it('suma y resta unidades', () => {
    assert.equal(changeStock(product, 5, context).stock, 15);
    assert.equal(changeStock(product, -10, context).stock, 0);
  });

  it('no permite stock negativo', () => {
    assert.throws(() => changeStock(product, -11, context), InsufficientStockError);
  });
});

describe('reglas derivadas', () => {
  it('isLowStock se activa al llegar al mínimo', () => {
    const product = createProduct(validInput, context);
    assert.equal(isLowStock(product), false);
    assert.equal(isLowStock({ ...product, stock: 3 }), true);
  });

  it('inventoryValueCents usa el costo unitario', () => {
    const product = createProduct(validInput, context);
    assert.equal(inventoryValueCents(product), 10 * 520);
  });
});
