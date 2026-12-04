import { productImage } from '../../shared/components/product-image.js';
import { $, cloneTemplate, h } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { MoneyCounter } from '../components/money-counter.js';

/**
 * Pantalla de cobro: se tocan los billetes que entregó el cliente y la app
 * muestra y dice las vueltas (o cuánto falta). Si pagó exacto, basta con ✓.
 * Si no paga ahora, 📒 Fiar lleva a elegir el cliente.
 */
export class CheckoutView {
  say = '';
  #ctx;
  #money;
  #elements = {};

  /** @param {import('../sales-app.js').SalesContext} ctx */
  constructor(ctx) {
    this.#ctx = ctx;
  }

  get #totalCents() {
    return this.#ctx.cart.totalCents;
  }

  get #receivedCents() {
    return this.#money.receivedCents;
  }

  async render() {
    const { cart, router } = this.#ctx;
    if (cart.isEmpty) {
      router.replace('');
      return h('div');
    }

    const root = cloneTemplate('tpl-checkout');
    this.#elements = {
      received: $('[data-role="received"]', root),
      clearReceived: $('[data-action="clear-received"]', root),
      change: $('[data-role="change"]', root),
      changeEmoji: $('[data-role="change-emoji"]', root),
      changeValue: $('[data-role="change-value"]', root),
      confirm: $('[data-action="confirm"]', root),
    };

    $('[data-role="items"]', root).replaceChildren(...cart.lines.map(({ product, quantity }) =>
      h('span', { className: 'cart-chip' }, [
        productImage(product, 'product-image--sm'),
        h('span', { className: 'cart-chip__count', text: t('sales.quantityBadge', { quantity }) }),
      ])));
    $('[data-role="total"]', root).textContent = formatMoney(this.#totalCents);

    this.#money = new MoneyCounter($('[data-role="money"]', root), {
      onChange: () => {
        this.#update();
        this.#announce();
      },
    });

    this.#bindEvents(root);
    this.#update();

    this.say = t('voice.checkout.intro', { total: spokenMoney(this.#totalCents) });
    return root;
  }

  #bindEvents(root) {
    const { voice, router } = this.#ctx;

    $('[data-role="total-button"]', root).addEventListener('click', () => {
      voice.say(t('voice.total', { total: spokenMoney(this.#totalCents) }));
    });
    $('[data-role="received-button"]', root).addEventListener('click', () => this.#announce());
    this.#elements.clearReceived.addEventListener('click', () => {
      this.#money.reset();
      voice.say(t('voice.cleared'));
    });
    this.#elements.change.addEventListener('click', () => this.#announce());
    $('[data-action="credit"]', root).addEventListener('click', () => router.navigate('fiar'));
    this.#elements.confirm.addEventListener('click', () => this.#confirm());
  }

  #update() {
    const received = this.#receivedCents;
    const difference = received - this.#totalCents;
    const { received: receivedEl, clearReceived, change, changeEmoji, changeValue, confirm } = this.#elements;

    receivedEl.textContent = formatMoney(received);
    clearReceived.hidden = received === 0;

    change.hidden = received === 0;
    change.dataset.variant = difference >= 0 ? 'change' : 'missing';
    changeEmoji.textContent = difference >= 0 ? '💵' : '✋';
    changeValue.textContent = formatMoney(Math.abs(difference));

    // 0 recibido = pago exacto. Si se indicó dinero, debe alcanzar.
    confirm.disabled = received > 0 && difference < 0;
  }

  #announce() {
    const { voice } = this.#ctx;
    const received = this.#receivedCents;
    const difference = received - this.#totalCents;

    if (received === 0) {
      voice.say(t('voice.noMoney'));
    } else if (difference >= 0) {
      voice.say(t('voice.checkout.change', { received: spokenMoney(received), change: spokenMoney(difference) }));
    } else {
      voice.say(t('voice.checkout.missing', { received: spokenMoney(received), missing: spokenMoney(-difference) }));
    }
  }

  async #confirm() {
    const { sales, cart, feedback, router, handleError, refreshHeader } = this.#ctx;
    this.#elements.confirm.disabled = true;

    try {
      const sale = await sales.registerSale({ items: cart.toSaleItems(), receivedCents: this.#receivedCents });
      cart.clear();

      feedback.success(sale.changeCents > 0
        ? {
          emoji: '💵',
          text: t('sales.checkout.change', { amount: formatMoney(sale.changeCents) }),
          spoken: t('voice.checkout.doneWithChange', { change: spokenMoney(sale.changeCents) }),
          duration: 4000,
        }
        : { emoji: '✅', text: t('sales.checkout.sold'), spoken: t('voice.checkout.done') });

      await refreshHeader();
      router.replace('');
    } catch (error) {
      this.#elements.confirm.disabled = false;
      handleError(error);
    }
  }
}
