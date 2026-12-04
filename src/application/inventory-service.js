import { ConflictError, NotFoundError } from '../domain/errors.js';
import { MovementReason, domainText as t } from '../domain/messages.js';
import { MovementType, createMovement, signedQuantity } from '../domain/movement.js';
import {
  changeStock,
  createProduct,
  inventoryValueCents,
  isLowStock,
  updateProductDetails,
} from '../domain/product.js';

/**
 * Contrato que cumplen los repositorios de SQLite, memoria y pruebas.
 * @template T
 * @typedef {Object} Repository
 * @property {() => Promise<T[]>} findAll
 * @property {(query?: import('../infrastructure/query.js').FindQuery) => Promise<T[]>} find
 *   Por fechas, campos y límite; lo más reciente primero (ver infrastructure/query.js).
 * @property {(id: string) => Promise<T | null>} findById
 * @property {(entity: T) => Promise<T>} save
 * @property {(id: string) => Promise<boolean>} delete
 */

/**
 * @typedef {Object} ProductFilters
 * @property {string} [query]         Texto a buscar en nombre o SKU.
 * @property {string} [category]      Categoría exacta.
 * @property {boolean} [lowStockOnly] Solo productos con stock bajo.
 */

/**
 * Casos de uso del inventario. Orquesta dominio y repositorios;
 * no conoce el DOM ni el mecanismo de persistencia concreto.
 */
export class InventoryService {
  #products;
  #movements;
  #now;
  #newId;

  /**
   * @param {Object} deps
   * @param {Repository<import('../domain/product.js').Product>} deps.productRepository
   * @param {Repository<import('../domain/movement.js').Movement>} deps.movementRepository
   * @param {() => string} [deps.clock]       Devuelve la fecha actual en ISO 8601.
   * @param {() => string} [deps.idGenerator] Devuelve un identificador único.
   */
  constructor({
    productRepository,
    movementRepository,
    clock = () => new Date().toISOString(),
    idGenerator = () => crypto.randomUUID(),
  }) {
    this.#products = productRepository;
    this.#movements = movementRepository;
    this.#now = clock;
    this.#newId = idGenerator;
  }

  // ── Consultas ────────────────────────────────────────────────────────────

  /** @param {ProductFilters} [filters] */
  async listProducts({ query = '', category = '', lowStockOnly = false } = {}) {
    const term = query.trim().toLowerCase();
    const products = await this.#products.findAll();

    return products
      .filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term))
      .filter((p) => !category || p.category === category)
      .filter((p) => !lowStockOnly || isLowStock(p))
      .sort((a, b) => a.name.localeCompare(b.name, 'es') || a.createdAt.localeCompare(b.createdAt));
  }

  async getProduct(id) {
    const product = await this.#products.findById(id);
    if (!product) throw new NotFoundError(t('product.notFound'));
    return product;
  }

  async listCategories() {
    const products = await this.#products.findAll();
    const categories = new Set(products.map((p) => p.category).filter(Boolean));
    return [...categories].sort((a, b) => a.localeCompare(b, 'es'));
  }

  /**
   * Movimientos más recientes primero, enriquecidos con datos del producto.
   * @param {{ type?: string, limit?: number }} [options]
   */
  async listMovements({ type = '', limit = Infinity } = {}) {
    // Solo se piden los movimientos que se van a mostrar, ya filtrados y ordenados.
    const [movements, products] = await Promise.all([
      this.#movements.find({
        where: type ? { type } : {},
        limit: Number.isFinite(limit) ? limit : undefined,
      }),
      this.#products.findAll(),
    ]);
    const productsById = new Map(products.map((p) => [p.id, p]));

    return movements.map((m) => ({ ...m, product: productsById.get(m.productId) ?? null }));
  }

  async getSummary() {
    const products = await this.#products.findAll();
    return {
      productCount: products.length,
      totalUnits: sum(products, (p) => p.stock),
      inventoryValueCents: sum(products, inventoryValueCents),
      lowStockCount: products.filter(isLowStock).length,
    };
  }

  /** Valor del inventario agrupado por categoría, de mayor a menor. */
  async getValueByCategory() {
    const products = await this.#products.findAll();
    const totals = new Map();

    for (const product of products) {
      const category = product.category || t('product.noCategory');
      totals.set(category, (totals.get(category) ?? 0) + inventoryValueCents(product));
    }

    return [...totals]
      .map(([category, valueCents]) => ({ category, valueCents }))
      .sort((a, b) => b.valueCents - a.valueCents);
  }

  /** Productos con stock bajo, los más críticos primero. */
  async listLowStock() {
    const products = await this.#products.findAll();
    return products
      .filter(isLowStock)
      .sort((a, b) => (a.stock - a.minStock) - (b.stock - b.minStock));
  }

  // ── Comandos ─────────────────────────────────────────────────────────────

  async addProduct(input) {
    const now = this.#now();
    const product = createProduct(input, { id: this.#newId(), now });
    await this.#assertSkuAvailable(product.sku);

    await this.#products.save(product);
    if (product.stock > 0) {
      await this.#movements.save(createMovement(
        { productId: product.id, type: MovementType.IN, quantity: product.stock, reason: MovementReason.INITIAL_STOCK },
        { id: this.#newId(), now },
      ));
    }
    return product;
  }

  async updateProduct(id, changes) {
    const current = await this.getProduct(id);
    const updated = updateProductDetails(current, changes, { now: this.#now() });
    if (updated.sku !== current.sku) await this.#assertSkuAvailable(updated.sku);

    await this.#products.save(updated);
    return updated;
  }

  async removeProduct(id) {
    const product = await this.getProduct(id);
    await this.#products.delete(id);
    return product;
  }

  /**
   * Registra una entrada o salida y actualiza el stock del producto.
   * @param {{ productId: string, type: string, quantity: number, reason?: string }} input
   */
  async registerMovement(input) {
    const product = await this.getProduct(input.productId);
    const now = this.#now();
    const movement = createMovement(input, { id: this.#newId(), now });
    const updated = changeStock(product, signedQuantity(movement), { now });

    await this.#products.save(updated);
    await this.#movements.save(movement);
    return { product: updated, movement };
  }

  // ── Privados ─────────────────────────────────────────────────────────────

  async #assertSkuAvailable(sku) {
    if (!sku) return; // El SKU es opcional; solo se exige único cuando existe.
    const products = await this.#products.findAll();
    if (products.some((p) => p.sku === sku)) {
      throw new ConflictError(t('product.duplicateSku', { sku }), { field: 'sku' });
    }
  }
}

function sum(items, selector) {
  return items.reduce((total, item) => total + selector(item), 0);
}
