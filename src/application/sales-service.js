import { NotFoundError } from '../domain/errors.js';
import { MovementReason, domainText as t } from '../domain/messages.js';
import { MovementType, createMovement } from '../domain/movement.js';
import { changeStock } from '../domain/product.js';
import { PaymentMethod, createSale, isCreditSale } from '../domain/sale.js';

export const SALE_MOVEMENT_REASON = MovementReason.SALE;
export const CREDIT_SALE_MOVEMENT_REASON = MovementReason.CREDIT_SALE;

/**
 * Casos de uso de la caja: vender (de contado o fiado) y consultar lo vendido.
 * Cada venta descuenta stock y deja un movimiento de salida por producto.
 */
export class SalesService {
  #products;
  #movements;
  #sales;
  #customers;
  #now;
  #newId;
  #registerSaleCommand;

  /**
   * @param {Object} deps
   * @param {import('./inventory-service.js').Repository<any>} deps.productRepository
   * @param {import('./inventory-service.js').Repository<any>} deps.movementRepository
   * @param {import('./inventory-service.js').Repository<any>} deps.saleRepository
   * @param {import('./inventory-service.js').Repository<any>} [deps.customerRepository] Necesario para fiar.
   * @param {() => string} [deps.clock]
   * @param {() => string} [deps.idGenerator]
   */
  constructor({
    productRepository,
    movementRepository,
    saleRepository,
    customerRepository = null,
    registerSaleCommand = null,
    clock = () => new Date().toISOString(),
    idGenerator = () => crypto.randomUUID(),
  }) {
    this.#products = productRepository;
    this.#movements = movementRepository;
    this.#sales = saleRepository;
    this.#customers = customerRepository;
    this.#registerSaleCommand = registerSaleCommand;
    this.#now = clock;
    this.#newId = idGenerator;
  }

  /** Catálogo para la caja, ordenado por nombre. */
  async listCatalog() {
    const products = await this.#products.findAll();
    return products.sort((a, b) => a.name.localeCompare(b.name, 'es') || a.createdAt.localeCompare(b.createdAt));
  }

  /**
   * Registra una venta. Valida TODO (productos, stock, dinero, cliente) antes
   * de escribir, para no dejar el inventario a medias si algo falla.
   *
   * @param {{
   *   items: Array<{ productId: string, quantity: number }>,
   *   receivedCents?: number,
   *   paymentMethod?: string,
   *   customerId?: string | null,
   * }} input
   * @returns {Promise<import('../domain/sale.js').Sale>}
   */
  async registerSale({ items, receivedCents = 0, paymentMethod = PaymentMethod.CASH, customerId = null }) {
    if (this.#registerSaleCommand) {
      return this.#registerSaleCommand({ items, receivedCents, paymentMethod, customerId });
    }
    const quantities = mergeQuantities(items);
    const products = await Promise.all([...quantities.keys()].map((id) => this.#getProduct(id)));
    if (paymentMethod === PaymentMethod.CREDIT && customerId) await this.#assertCustomerExists(customerId);
    const now = this.#now();

    // Precio y costo salen del catálogo, nunca de la interfaz, y quedan congelados en la venta.
    const sale = createSale({
      items: products.map((p) => ({
        productId: p.id,
        quantity: quantities.get(p.id),
        unitPriceCents: p.priceCents,
        unitCostCents: p.costCents,
      })),
      receivedCents,
      paymentMethod,
      customerId,
    }, { id: this.#newId(), now });

    const reason = isCreditSale(sale) ? CREDIT_SALE_MOVEMENT_REASON : SALE_MOVEMENT_REASON;
    const updatedProducts = products.map((p) => changeStock(p, -quantities.get(p.id), { now }));
    const movements = sale.items.map((item) => createMovement(
      { productId: item.productId, type: MovementType.OUT, quantity: item.quantity, reason },
      { id: this.#newId(), now },
    ));

    for (const product of updatedProducts) await this.#products.save(product);
    for (const movement of movements) await this.#movements.save(movement);
    await this.#sales.save(sale);
    return sale;
  }

  /**
   * Total vendido desde una fecha (normalmente el inicio del día), incluidos los fiados.
   * @param {string} sinceIso
   */
  async getSummarySince(sinceIso) {
    if (typeof this.#sales.getSummarySince === 'function') return this.#sales.getSummarySince(sinceIso);
    const sales = await this.#sales.find({ from: sinceIso });
    return {
      count: sales.length,
      totalCents: sales.reduce((sum, sale) => sum + sale.totalCents, 0),
    };
  }

  async #getProduct(id) {
    const product = await this.#products.findById(id);
    if (!product) throw new NotFoundError(t('sale.productGone'));
    return product;
  }

  async #assertCustomerExists(id) {
    if (!this.#customers || !(await this.#customers.findById(id))) {
      throw new NotFoundError(t('customer.notFound'));
    }
  }
}

/** Une líneas repetidas del mismo producto: [{a,1},{a,2}] → {a: 3}. */
function mergeQuantities(items = []) {
  const quantities = new Map();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + Number(quantity));
  }
  return quantities;
}
