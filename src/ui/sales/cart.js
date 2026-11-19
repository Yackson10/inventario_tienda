/**
 * Carrito de la venta en curso. Estado de UI (no se persiste): emite
 * 'change' cada vez que cambia para que las vistas se actualicen.
 *
 * Nunca deja agregar más unidades que el stock disponible.
 */
export class Cart extends EventTarget {
  /** @type {Map<string, { product: import('../../domain/product.js').Product, quantity: number }>} */
  #lines = new Map();

  get lines() {
    return [...this.#lines.values()];
  }

  get isEmpty() {
    return this.#lines.size === 0;
  }

  get totalCents() {
    return this.lines.reduce((sum, { product, quantity }) => sum + product.priceCents * quantity, 0);
  }

  quantityOf(productId) {
    return this.#lines.get(productId)?.quantity ?? 0;
  }

  /** @returns {boolean} false si ya no hay stock para agregar otra unidad. */
  add(product) {
    const quantity = this.quantityOf(product.id);
    if (quantity >= product.stock) return false;
    this.#lines.set(product.id, { product, quantity: quantity + 1 });
    this.#changed();
    return true;
  }

  removeOne(productId) {
    const line = this.#lines.get(productId);
    if (!line) return;
    if (line.quantity <= 1) this.#lines.delete(productId);
    else this.#lines.set(productId, { ...line, quantity: line.quantity - 1 });
    this.#changed();
  }

  clear() {
    if (this.isEmpty) return;
    this.#lines.clear();
    this.#changed();
  }

  /**
   * Actualiza los productos del carrito con el catálogo más reciente
   * (precio y stock pudieron cambiar desde la administración).
   */
  syncCatalog(products) {
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const [id, line] of this.#lines) {
      const product = byId.get(id);
      const quantity = Math.min(line.quantity, product?.stock ?? 0);
      if (quantity > 0) this.#lines.set(id, { product, quantity });
      else this.#lines.delete(id);
    }
  }

  toSaleItems() {
    return this.lines.map(({ product, quantity }) => ({ productId: product.id, quantity }));
  }

  #changed() {
    this.dispatchEvent(new Event('change'));
  }
}
