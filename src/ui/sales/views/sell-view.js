import { productImage } from '../../shared/components/product-image.js';
import { $, cloneTemplate, h, icon } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney, spokenName } from '../../shared/lib/format.js';
import { matchesProduct, matchesSpoken } from '../../shared/lib/search.js';
import { t } from '../../shared/strings/index.js';

/**
 * Pantalla de venta:
 * - Tocar un producto lo agrega al carrito (+1).
 * - Buscar escribiendo o hablando (🎤) filtra los productos.
 * - En el carrito, cada producto tiene botones − y + grandes.
 */
export class SellView {
  say = '';
  #ctx;
  #products = [];
  #cards = new Map();
  #elements = {};

  /** @param {import('../sales-app.js').SalesContext} ctx */
  constructor(ctx) {
    this.#ctx = ctx;
  }

  /** @param {AbortSignal} signal Se aborta al salir de la pantalla. */
  async render(signal) {
    const { sales, cart, voice } = this.#ctx;
    this.#products = await sales.listCatalog();
    cart.syncCatalog(this.#products);

    const root = cloneTemplate('tpl-sell');
    this.#elements = {
      search: $('input[name="search"]', root),
      clearSearch: $('[data-action="clear-search"]', root),
      listen: $('[data-action="listen"]', root),
      grid: $('[data-role="grid"]', root),
      empty: $('[data-role="empty"]', root),
      noResults: $('[data-role="no-results"]', root),
      cartBar: $('[data-role="cart-bar"]', root),
      cartItems: $('[data-role="cart-items"]', root),
      cartTotal: $('[data-role="cart-total"]', root),
    };

    this.#elements.grid.replaceChildren(...this.#products.map((p) => this.#card(p)));
    this.#elements.empty.hidden = this.#products.length > 0;
    this.#elements.listen.hidden = !voice.canListen;

    this.#bindSearch();
    this.#bindCartBar(root);
    cart.addEventListener('change', () => this.#renderCart(), { signal });
    this.#renderCart();

    this.say = this.#products.length === 0
      ? t('voice.sell.noProducts')
      : cart.isEmpty ? t('voice.sell.intro') : t('voice.sell.carrying', { total: spokenMoney(cart.totalCents) });
    return root;
  }

  // ── Productos ────────────────────────────────────────────────────────────

  #card(product) {
    const badge = h('span', { className: 'sale-card__count', hidden: true });
    const card = h('button', {
      type: 'button',
      className: 'sale-card',
      'aria-label': t('voice.sell.productLabel', { name: spokenName(product), price: spokenMoney(product.priceCents) }),
      disabled: product.stock === 0,
    }, [
      h('span', { className: 'sale-card__media' }, [productImage(product, 'product-image--lg'), badge]),
      product.name && h('span', { className: 'sale-card__name', text: product.name }),
      h('span', { className: 'sale-card__price', text: formatMoney(product.priceCents) }),
    ]);

    card.addEventListener('click', () => this.#add(product, card));
    this.#cards.set(product.id, { card, badge });
    return card;
  }

  #add(product, card) {
    const { cart, voice } = this.#ctx;
    if (cart.add(product)) {
      voice.say(t('voice.sell.added', { name: spokenName(product), total: spokenMoney(cart.totalCents) }));
      return;
    }
    card?.classList.remove('is-shaking');
    void card?.offsetWidth; // Reinicia la animación.
    card?.classList.add('is-shaking');
    voice.say(t('voice.sell.outOfStock', { name: spokenName(product) }));
  }

  // ── Búsqueda ─────────────────────────────────────────────────────────────

  #bindSearch() {
    const { search, clearSearch, listen } = this.#elements;

    search.addEventListener('input', () => this.#filter((product) => matchesProduct(product, search.value)));
    search.addEventListener('keydown', (event) => {
      // Enter con un solo resultado lo agrega directamente.
      if (event.key !== 'Enter') return;
      const visible = this.#products.filter((p) => !this.#cards.get(p.id).card.hidden && p.stock > 0);
      if (visible.length === 1) this.#add(visible[0], this.#cards.get(visible[0].id).card);
    });
    clearSearch.addEventListener('click', () => {
      search.value = '';
      this.#filter(() => true);
      this.#ctx.voice.say(t('voice.sell.allProducts'));
    });
    listen.addEventListener('click', () => this.#searchByVoice());
  }

  async #searchByVoice() {
    const { voice, feedback } = this.#ctx;
    const { listen, search } = this.#elements;

    listen.classList.add('is-listening');
    try {
      const spoken = await voice.listen();
      if (!spoken) {
        voice.say(t('voice.sell.notHeard'));
        return;
      }
      search.value = spoken;
      const found = this.#filter((product) => matchesSpoken(product.name, spoken));
      voice.say(t('voice.sell.found', { count: found, query: spoken }));
    } catch (error) {
      console.error(error);
      feedback.error({ text: t('sales.errors.microphone'), spoken: t('voice.errors.microphone') });
    } finally {
      listen.classList.remove('is-listening');
    }
  }

  /** Muestra solo los productos cuyo nombre cumple `predicate`. Devuelve cuántos quedan. */
  #filter(predicate) {
    let visible = 0;
    for (const product of this.#products) {
      const show = predicate(product);
      this.#cards.get(product.id).card.hidden = !show;
      if (show) visible += 1;
    }
    const hasQuery = this.#elements.search.value.trim() !== '';
    this.#elements.clearSearch.hidden = !hasQuery;
    this.#elements.noResults.hidden = visible > 0 || this.#products.length === 0;
    return visible;
  }

  // ── Carrito ──────────────────────────────────────────────────────────────

  #bindCartBar(root) {
    const { cart, voice, router } = this.#ctx;

    this.#elements.cartTotal.addEventListener('click', () => voice.say(t('voice.total', { total: spokenMoney(cart.totalCents) })));
    $('[data-action="clear"]', root).addEventListener('click', () => {
      cart.clear();
      voice.say(t('voice.sell.cleared'));
    });
    $('[data-action="checkout"]', root).addEventListener('click', () => router.navigate('cobrar'));
  }

  #renderCart() {
    const { cart } = this.#ctx;

    for (const [productId, { badge }] of this.#cards) {
      const quantity = cart.quantityOf(productId);
      badge.hidden = quantity === 0;
      badge.textContent = String(quantity);
    }

    this.#elements.cartBar.hidden = cart.isEmpty;
    this.#elements.cartTotal.textContent = formatMoney(cart.totalCents);
    this.#elements.cartItems.replaceChildren(...cart.lines.map(({ product, quantity }) => this.#cartLine(product, quantity)));
  }

  #cartLine(product, quantity) {
    const { cart, voice } = this.#ctx;
    const name = spokenName(product);

    const minus = h('button', { type: 'button', className: 'cart-line__btn', 'aria-label': t('voice.sell.removeOne', { name }) }, [icon('minus')]);
    const plus = h('button', {
      type: 'button',
      className: 'cart-line__btn',
      'aria-label': t('voice.sell.addOne', { name }),
      disabled: quantity >= product.stock,
    }, [icon('plus')]);

    minus.addEventListener('click', () => {
      cart.removeOne(product.id);
      const left = cart.quantityOf(product.id);
      const total = spokenMoney(cart.totalCents);
      voice.say(left === 0 ? t('voice.sell.removed', { name, total }) : t('voice.sell.remaining', { count: left, total }));
    });
    plus.addEventListener('click', () => this.#add(product, this.#cards.get(product.id)?.card));

    return h('div', { className: 'cart-line' }, [
      minus,
      productImage(product, 'product-image--sm'),
      h('span', { className: 'cart-line__count', text: String(quantity) }),
      plus,
    ]);
  }
}
