import { PaymentMethod } from '../../../domain/sale.js';
import { $, cloneTemplate, h, icon } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney } from '../../shared/lib/format.js';
import { customerCard, spokenCustomer } from '../components/customer-card.js';

/**
 * Fiar: elegir a quién se le fía la venta del carrito.
 * Tocar un cliente lo selecciona (y lo dice); el ✓ confirma.
 */
export class CreditView {
  say = '';
  #ctx;
  #selected = null;
  #confirm;

  /** @param {import('../sales-app.js').SalesContext} ctx */
  constructor(ctx) {
    this.#ctx = ctx;
  }

  async render() {
    const { cart, credit, router } = this.#ctx;
    if (cart.isEmpty) {
      router.replace('');
      return h('div');
    }

    const customers = await credit.listCustomers();
    const root = cloneTemplate('tpl-credit');
    this.#confirm = $('[data-action="confirm"]', root);

    $('[data-role="total"]', root).textContent = formatMoney(cart.totalCents);

    const grid = $('[data-role="customers"]', root);
    grid.replaceChildren(newCustomerCard(), ...customers.map((customer) => {
      const card = customerCard(customer);
      card.addEventListener('click', () => this.#select(customer, card, grid));
      return card;
    }));

    $('[data-action="back"]', root).addEventListener('click', () => router.back());
    this.#confirm.addEventListener('click', () => this.#confirmCredit());
    this.#confirm.disabled = true;

    this.say = customers.length === 0
      ? 'No hay clientes. Toca el más para crear uno.'
      : `Fiar ${spokenMoney(cart.totalCents)}. ¿A quién? Toca el cliente.`;
    return root;
  }

  #select(customer, card, grid) {
    this.#selected = customer;
    for (const other of grid.querySelectorAll('.customer-card')) other.classList.toggle('is-selected', other === card);
    this.#confirm.disabled = false;

    const debt = customer.balanceCents > 0 ? ` Ya debe ${spokenMoney(customer.balanceCents)}.` : '';
    this.#ctx.voice.say(`${spokenCustomer(customer)}.${debt} Toca el chulo para fiar.`);
  }

  async #confirmCredit() {
    if (!this.#selected) return;
    this.#confirm.disabled = true;
    await completeCreditSale(this.#ctx, this.#selected.id);
  }
}

/**
 * Registra la venta fiada del carrito y confirma con la deuda nueva.
 * También la usa la pantalla de cliente nuevo.
 * @param {import('../sales-app.js').SalesContext} ctx
 * @param {string} customerId
 */
export async function completeCreditSale(ctx, customerId) {
  const { sales, credit, cart, feedback, router, handleError, refreshHeader } = ctx;
  try {
    await sales.registerSale({ items: cart.toSaleItems(), paymentMethod: PaymentMethod.CREDIT, customerId });
    cart.clear();

    const { customer } = await credit.getAccount(customerId);
    feedback.success({
      emoji: '📒',
      text: `Debe ${formatMoney(customer.balanceCents)}`,
      spoken: `Fiado a ${spokenCustomer(customer)}. Ahora debe ${spokenMoney(customer.balanceCents)}.`,
      duration: 3500,
      tone: 'credit',
    });
    await refreshHeader();
    router.replace('');
  } catch (error) {
    handleError(error);
  }
}

function newCustomerCard() {
  return h('a', {
    href: '#/fiar/nuevo',
    className: 'customer-card customer-card--new',
    'aria-label': 'Cliente nuevo',
    dataset: { say: 'Cliente nuevo' },
  }, [h('span', { className: 'customer-card__add' }, [icon('plus')])]);
}
