import { InsufficientStockError, ValidationError } from './errors.js';
import { domainText as t } from './messages.js';

/**
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} sku          Código opcional; si existe es único y en mayúsculas.
 * @property {string} name         Opcional si hay imagen.
 * @property {string} image        Emoji o foto (data URL). Identifica el producto sin leer.
 * @property {string} category
 * @property {number} priceCents   Precio de venta en centavos (entero).
 * @property {number} costCents    Costo unitario en centavos (entero).
 * @property {number} stock        Unidades disponibles.
 * @property {number} minStock     Umbral para alertar stock bajo.
 * @property {string} createdAt    Fecha ISO 8601.
 * @property {string} updatedAt    Fecha ISO 8601.
 */

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,31}$/;
const MAX_NAME_LENGTH = 120;
const MAX_CATEGORY_LENGTH = 60;
const MAX_IMAGE_LENGTH = 300_000; // Limita el tamaño de las imágenes almacenadas en SQLite.

/**
 * Crea un producto válido e inmutable.
 * @param {Object} input
 * @param {{ id: string, now: string }} context
 * @returns {Readonly<Product>}
 */
export function createProduct(input, { id, now }) {
  return buildProduct({
    id,
    ...normalizeDetails(input),
    stock: toNonNegativeInteger(input.stock ?? 0, 'stock', t('product.stockLabel')),
    createdAt: now,
    updatedAt: now,
  });
}

/**
 * Actualiza los datos descriptivos de un producto. El stock NO se modifica aquí:
 * solo cambia mediante movimientos (ver changeStock).
 * @param {Product} product
 * @param {Object} changes
 * @param {{ now: string }} context
 * @returns {Readonly<Product>}
 */
export function updateProductDetails(product, changes, { now }) {
  return buildProduct({
    ...product,
    ...normalizeDetails({ ...product, ...changes }),
    updatedAt: now,
  });
}

/**
 * Aplica una variación de stock (positiva o negativa).
 * @param {Product} product
 * @param {number} delta
 * @param {{ now: string }} context
 * @returns {Readonly<Product>}
 */
export function changeStock(product, delta, { now }) {
  const stock = product.stock + delta;
  if (stock < 0) {
    throw new InsufficientStockError(
      t('product.insufficientStock', { stock: product.stock, requested: -delta }),
      { field: 'quantity' },
    );
  }
  return Object.freeze({ ...product, stock, updatedAt: now });
}

/** @param {Product} product */
export const isLowStock = (product) => product.stock <= product.minStock;

/** Valor del stock a precio de costo, en centavos. @param {Product} product */
export const inventoryValueCents = (product) => product.stock * product.costCents;

function normalizeDetails(input) {
  return {
    sku: String(input.sku ?? '').trim().toUpperCase(),
    name: String(input.name ?? '').trim(),
    image: String(input.image ?? '').trim(),
    category: String(input.category ?? '').trim(),
    priceCents: toNonNegativeInteger(input.priceCents, 'priceCents', t('product.priceLabel')),
    costCents: toNonNegativeInteger(input.costCents, 'costCents', t('product.costLabel')),
    minStock: toNonNegativeInteger(input.minStock ?? 0, 'minStock', t('product.minStockLabel')),
  };
}

function buildProduct(product) {
  if (product.sku && !SKU_PATTERN.test(product.sku)) {
    throw new ValidationError(
      t('product.invalidSku'),
      { field: 'sku' },
    );
  }
  if (!product.name && !product.image) {
    throw new ValidationError(t('product.imageOrName'), { field: 'image' });
  }
  if (product.image.length > MAX_IMAGE_LENGTH) {
    throw new ValidationError(t('shared.photoTooLarge'), { field: 'image' });
  }
  if (product.name.length > MAX_NAME_LENGTH) {
    throw new ValidationError(t('product.nameTooLong', { max: MAX_NAME_LENGTH }), { field: 'name' });
  }
  if (product.category.length > MAX_CATEGORY_LENGTH) {
    throw new ValidationError(t('product.categoryTooLong', { max: MAX_CATEGORY_LENGTH }), { field: 'category' });
  }
  return Object.freeze(product);
}

function toNonNegativeInteger(value, field, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new ValidationError(t('product.nonNegativeInteger', { label }), { field });
  }
  return number;
}
