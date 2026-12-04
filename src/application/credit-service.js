import { createCustomer, updateCustomer } from '../domain/customer.js';
import { ConflictError, NotFoundError } from '../domain/errors.js';
import { computeBalance, createPayment } from '../domain/payment.js';
import { domainText as t } from '../domain/messages.js';
import { PaymentMethod } from '../domain/sale.js';

/**
 * @typedef {import('../domain/customer.js').Customer & {
 *   balanceCents: number,
 *   lastActivityAt: string | null,
 * }} CustomerWithBalance
 *
 * @typedef {Object} AccountEntry
 * @property {'credit' | 'payment'} type   Fiado (aumenta la deuda) o abono (la reduce).
 * @property {string} id
 * @property {number} amountCents
 * @property {string} createdAt
 * @property {ReadonlyArray<Object>} [items]  Productos fiados (solo en 'credit').
 */

/**
 * Casos de uso de fiados: clientes, deudas y abonos.
 * La deuda no se guarda: se calcula siempre a partir de ventas fiadas y abonos,
 * así nunca se descuadra.
 */
export class CreditService {
  #customers;
  #sales;
  #payments;
  #now;
  #newId;
  #registerPaymentCommand;

  /**
   * @param {Object} deps
   * @param {import('./inventory-service.js').Repository<any>} deps.customerRepository
   * @param {import('./inventory-service.js').Repository<any>} deps.saleRepository
   * @param {import('./inventory-service.js').Repository<any>} deps.paymentRepository
   * @param {() => string} [deps.clock]
   * @param {() => string} [deps.idGenerator]
   */
  constructor({
    customerRepository,
    saleRepository,
    paymentRepository,
    registerPaymentCommand = null,
    clock = () => new Date().toISOString(),
    idGenerator = () => crypto.randomUUID(),
  }) {
    this.#customers = customerRepository;
    this.#sales = saleRepository;
    this.#payments = paymentRepository;
    this.#registerPaymentCommand = registerPaymentCommand;
    this.#now = clock;
    this.#newId = idGenerator;
  }

  // ── Consultas ────────────────────────────────────────────────────────────

  /**
   * @param {{ query?: string, debtorsOnly?: boolean }} [filters]
   * @returns {Promise<CustomerWithBalance[]>}
   *   Con `debtorsOnly`, ordenados por deuda (mayor primero); si no, por nombre.
   */
  async listCustomers({ query = '', debtorsOnly = false } = {}) {
    const term = query.trim().toLowerCase();
    const [customers, ledger] = await Promise.all([this.#customers.findAll(), this.#ledger()]);

    const rows = customers
      .map((customer) => ({ ...customer, ...ledger.summaryOf(customer.id) }))
      .filter((c) => !term || c.name.toLowerCase().includes(term) || c.phone.includes(term))
      .filter((c) => !debtorsOnly || c.balanceCents > 0);

    return debtorsOnly
      ? rows.sort((a, b) => b.balanceCents - a.balanceCents)
      : rows.sort((a, b) => a.name.localeCompare(b.name, 'es') || a.createdAt.localeCompare(b.createdAt));
  }

  async getCustomer(id) {
    const customer = await this.#customers.findById(id);
    if (!customer) throw new NotFoundError(t('customer.notFound'));
    return customer;
  }

  /**
   * Estado de cuenta: deuda actual e historial de fiados y abonos (más reciente primero).
   * @returns {Promise<{ customer: CustomerWithBalance, entries: AccountEntry[] }>}
   */
  async getAccount(customerId) {
    const customer = await this.getCustomer(customerId);
    const ledger = await this.#ledger();
    const { sales, payments } = ledger.entriesOf(customerId);

    const entries = [
      ...sales.map((s) => ({ type: 'credit', id: s.id, amountCents: s.totalCents, createdAt: s.createdAt, items: s.items })),
      ...payments.map((p) => ({ type: 'payment', id: p.id, amountCents: p.amountCents, createdAt: p.createdAt })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { customer: { ...customer, ...ledger.summaryOf(customerId) }, entries };
  }

  /** Total por cobrar y número de clientes con deuda. */
  async getTotals() {
    const debtors = await this.listCustomers({ debtorsOnly: true });
    return {
      outstandingCents: debtors.reduce((sum, c) => sum + c.balanceCents, 0),
      debtorsCount: debtors.length,
    };
  }

  // ── Comandos ─────────────────────────────────────────────────────────────

  async addCustomer(input) {
    const customer = createCustomer(input, { id: this.#newId(), now: this.#now() });
    await this.#customers.save(customer);
    return customer;
  }

  async updateCustomer(id, changes) {
    const updated = updateCustomer(await this.getCustomer(id), changes, { now: this.#now() });
    await this.#customers.save(updated);
    return updated;
  }

  /** Solo se puede borrar un cliente que no debe nada. */
  async removeCustomer(id) {
    const customer = await this.getCustomer(id);
    const { balanceCents } = (await this.#ledger()).summaryOf(id);
    if (balanceCents > 0) {
      throw new ConflictError(t('customer.cannotDeleteWithDebt'));
    }
    await this.#customers.delete(id);
    return customer;
  }

  /**
   * Registra un abono. Nunca puede superar la deuda.
   * @returns {Promise<{ payment: import('../domain/payment.js').Payment, balanceCents: number }>}
   */
  async registerPayment({ customerId, amountCents }) {
    if (this.#registerPaymentCommand) {
      return this.#registerPaymentCommand({ customerId, amountCents });
    }
    await this.getCustomer(customerId);
    const { balanceCents } = (await this.#ledger()).summaryOf(customerId);

    const payment = createPayment({ customerId, amountCents }, { id: this.#newId(), now: this.#now(), balanceCents });
    await this.#payments.save(payment);
    return { payment, balanceCents: balanceCents - payment.amountCents };
  }

  // ── Privados ─────────────────────────────────────────────────────────────

  /** Agrupa ventas fiadas y abonos por cliente en una sola lectura. */
  async #ledger() {
    // Solo las ventas fiadas: las de contado no afectan las deudas.
    const [creditSales, payments] = await Promise.all([
      this.#sales.find({ where: { paymentMethod: PaymentMethod.CREDIT } }),
      this.#payments.findAll(),
    ]);
    const group = (items) => Map.groupBy(items, (item) => item.customerId);
    const salesByCustomer = group(creditSales);
    const paymentsByCustomer = group(payments);

    const entriesOf = (customerId) => ({
      sales: salesByCustomer.get(customerId) ?? [],
      payments: paymentsByCustomer.get(customerId) ?? [],
    });

    return {
      entriesOf,
      summaryOf(customerId) {
        const { sales: owed, payments: paid } = entriesOf(customerId);
        const dates = [...owed, ...paid].map((entry) => entry.createdAt).sort();
        return {
          balanceCents: computeBalance(owed, paid),
          lastActivityAt: dates.at(-1) ?? null,
        };
      },
    };
  }
}
