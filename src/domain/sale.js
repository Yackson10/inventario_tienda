import { ValidationError } from './errors.js';

/**
 * @typedef {Object} SaleItem
 * @property {string} productId
 * @property {number} quantity        Unidades vendidas (entero > 0).
 * @property {number} unitPriceCents  Precio unitario al momento de la venta.
 * @property {number | null} unitCostCents  Costo unitario al momento de la venta (para la ganancia).
 *
 * @typedef {Object} Sale
 * @property {string} id
 * @property {ReadonlyArray<SaleItem>} items
 * @property {number} totalCents
 * @property {number} receivedCents   Dinero recibido; 0 si se pagó exacto sin indicarlo (o si es fiado).
 * @property {number} changeCents     Vueltas entregadas.
 * @property {'cash' | 'credit'} paymentMethod  Efectivo o fiado.
 * @property {string | null} customerId         Cliente al que se le fió (solo en fiado).
 * @property {string} createdAt       Fecha ISO 8601.
 */

export const PaymentMethod = Object.freeze({
  CASH: 'cash',
  CREDIT: 'credit',
});

/** Las ventas guardadas antes de existir los fiados no tienen forma de pago: son de contado. */
export const isCreditSale = (sale) => sale.paymentMethod === PaymentMethod.CREDIT;

/**
 * Crea una venta válida. El precio se congela en cada ítem para que
 * cambios futuros de precio no alteren ventas pasadas.
 * @param {{ items: SaleItem[], receivedCents?: number, paymentMethod?: string, customerId?: string | null }} input
 * @param {{ id: string, now: string }} context
 * @returns {Readonly<Sale>}
 */
export function createSale(
  { items, receivedCents = 0, paymentMethod = PaymentMethod.CASH, customerId = null },
  { id, now },
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('La venta no tiene productos.', { field: 'items' });
  }
  if (!Object.values(PaymentMethod).includes(paymentMethod)) {
    throw new ValidationError('La forma de pago no es válida.', { field: 'paymentMethod' });
  }

  const normalizedItems = Object.freeze(items.map(normalizeItem));
  const totalCents = normalizedItems.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);

  if (paymentMethod === PaymentMethod.CREDIT) {
    if (!customerId) {
      throw new ValidationError('Elige a quién se le fía.', { field: 'customerId' });
    }
    // Un fiado no recibe dinero en el momento: se paga después con abonos.
    return Object.freeze({
      id, items: normalizedItems, totalCents, receivedCents: 0, changeCents: 0,
      paymentMethod, customerId, createdAt: now,
    });
  }

  const received = Number(receivedCents);
  if (!Number.isInteger(received) || received < 0) {
    throw new ValidationError('El dinero recibido no es válido.', { field: 'receivedCents' });
  }
  if (received > 0 && received < totalCents) {
    throw new ValidationError('Falta dinero para completar la venta.', { field: 'receivedCents' });
  }

  return Object.freeze({
    id,
    items: normalizedItems,
    totalCents,
    receivedCents: received,
    changeCents: received > 0 ? received - totalCents : 0,
    paymentMethod,
    customerId: null,
    createdAt: now,
  });
}

function normalizeItem(item) {
  const quantity = Number(item.quantity);
  const unitPriceCents = Number(item.unitPriceCents);

  if (!item.productId) {
    throw new ValidationError('Hay un producto sin identificar en la venta.', { field: 'items' });
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError('La cantidad vendida debe ser mayor que 0.', { field: 'items' });
  }
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
    throw new ValidationError('El precio de un producto no es válido.', { field: 'items' });
  }

  const unitCostCents = item.unitCostCents ?? null;
  if (unitCostCents !== null && (!Number.isInteger(unitCostCents) || unitCostCents < 0)) {
    throw new ValidationError('El costo de un producto no es válido.', { field: 'items' });
  }
  return Object.freeze({ productId: item.productId, quantity, unitPriceCents, unitCostCents });
}
