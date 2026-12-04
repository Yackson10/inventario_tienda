import { NotFoundError } from '../../domain/errors.js';
import { $, icon } from '../shared/lib/dom.js';
import { isUserFacing } from '../shared/lib/errors.js';
import { formatMoney, spokenMoney, startOfTodayIso } from '../shared/lib/format.js';
import { Voice } from '../shared/lib/voice.js';
import { HashRouter } from '../shared/router.js';
import { t } from '../shared/strings/index.js';
import { Cart } from './cart.js';
import { Feedback } from './components/feedback.js';
import { AccountView } from './views/account-view.js';
import { CheckoutView } from './views/checkout-view.js';
import { CreditView } from './views/credit-view.js';
import { CustomerFormView } from './views/customer-form-view.js';
import { DebtorsView } from './views/debtors-view.js';
import { SellView } from './views/sell-view.js';

/**
 * Dependencias compartidas por las pantallas de la caja.
 * @typedef {Object} SalesContext
 * @property {import('../../application/sales-service.js').SalesService} sales
 * @property {import('../../application/credit-service.js').CreditService} credit
 * @property {Voice} voice
 * @property {Feedback} feedback
 * @property {Cart} cart
 * @property {HashRouter} router
 * @property {(error: unknown) => void} handleError
 * @property {() => Promise<void>} refreshHeader  Actualiza "vendido hoy" y el contador de fiados.
 *
 * Contrato de cada pantalla:
 * @typedef {Object} SalesView
 * @property {string} say  Lo que se dice al entrar (disponible tras render).
 * @property {(signal: AbortSignal) => Promise<HTMLElement>} render
 */

const ROUTES = [
  { name: 'sell', path: '', view: (ctx) => new SellView(ctx) },
  { name: 'checkout', path: 'cobrar', view: (ctx) => new CheckoutView(ctx) },
  { name: 'credit', path: 'fiar', view: (ctx) => new CreditView(ctx) },
  { name: 'new-customer', path: 'fiar/nuevo', view: (ctx) => new CustomerFormView(ctx) },
  { name: 'debtors', path: 'fiados', view: (ctx) => new DebtorsView(ctx) },
  { name: 'account', path: 'fiado/:id', view: (ctx, { id }) => new AccountView(ctx, id) },
];
const viewFactories = new Map(ROUTES.map((route) => [route.name, route.view]));

/** Caja para personas que no leen: vender, cobrar y fiar, con imágenes y voz. */
export class SalesApp {
  #root;
  #screen;
  #router;
  #voice;
  #feedback;
  /** @type {SalesContext} */
  #ctx;
  #todayCents = 0;
  #viewController = null;

  /**
   * @param {{
   *   sales: import('../../application/sales-service.js').SalesService,
   *   credit: import('../../application/credit-service.js').CreditService,
   * }} services
   * @param {Document} [root]
   */
  constructor({ sales, credit }, root = document) {
    this.#root = root;
    this.#screen = $('[data-role="screen"]', root);
    this.#voice = new Voice();
    this.#feedback = new Feedback($('[data-component="feedback"]', root), this.#voice);
    this.#router = new HashRouter(ROUTES, {
      fallback: '',
      onChange: (match) => this.#show(match),
    });

    this.#ctx = {
      sales,
      credit,
      voice: this.#voice,
      feedback: this.#feedback,
      cart: new Cart(),
      router: this.#router,
      handleError: (error) => this.#handleError(error),
      refreshHeader: () => this.#refreshHeader(),
    };
  }

  start() {
    this.#syncSoundButton();
    this.#bindGlobalEvents();
    // La caja siempre abre en Vender, aunque se haya recargado en otra pantalla
    // (el carrito no se guarda, así que Cobrar o Fiar no tendrían sentido).
    window.history.replaceState(null, '', '#/');
    this.#router.start();
    this.#refreshHeader();
  }

  async #show(match) {
    // Cancela los listeners de la pantalla anterior.
    this.#viewController?.abort();
    const controller = new AbortController();
    this.#viewController = controller;

    const view = viewFactories.get(match.name)(this.#ctx, match.params);
    try {
      const element = await view.render(controller.signal);
      if (controller.signal.aborted) return;
      this.#screen.replaceChildren(element);

      // Fuera de la pantalla de venta siempre hay cómo volver.
      const isHome = match.name === 'sell';
      $('[data-action="back"]', this.#root).hidden = isHome;
      $('.pos-header__brand', this.#root).hidden = !isHome;
      for (const link of this.#root.querySelectorAll('[data-nav]')) {
        link.toggleAttribute('aria-current', link.dataset.nav === match.name);
      }

      window.scrollTo({ top: 0 });
      this.#voice.say(view.say);
    } catch (error) {
      if (error instanceof NotFoundError) {
        this.#showError(error);
        this.#router.replace('');
        return;
      }
      this.#showError(error);
    }
  }

  async #refreshHeader() {
    try {
      const [{ totalCents }, { debtorsCount }] = await Promise.all([
        this.#ctx.sales.getSummarySince(startOfTodayIso()),
        this.#ctx.credit.getTotals(),
      ]);
      this.#todayCents = totalCents;
      $('[data-role="today-total"]', this.#root).textContent = formatMoney(totalCents);

      const badge = $('[data-role="debtors-badge"]', this.#root);
      badge.textContent = String(debtorsCount);
      badge.hidden = debtorsCount === 0;
    } catch (error) {
      console.error(error);
    }
  }

  #bindGlobalEvents() {
    // Todo elemento con data-say habla al tocarlo.
    this.#root.addEventListener('click', (event) => {
      const speaker = event.target.closest('[data-say]');
      if (speaker) this.#voice.say(speaker.dataset.say);
    });

    // Los enlaces internos pasan por el router para que "Volver" funcione bien.
    this.#root.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#/"]');
      if (!link) return;
      event.preventDefault();
      this.#router.navigate(link.getAttribute('href').slice(2));
    });

    $('[data-action="back"]', this.#root).addEventListener('click', () => this.#router.back());
    $('[data-role="today"]', this.#root).addEventListener('click', () => {
      this.#voice.say(t('voice.todaySales', { amount: spokenMoney(this.#todayCents) }));
    });
    $('[data-action="toggle-sound"]', this.#root).addEventListener('click', () => {
      this.#voice.toggle();
      this.#syncSoundButton();
    });
  }

  #syncSoundButton() {
    const button = $('[data-action="toggle-sound"]', this.#root);
    button.replaceChildren(icon(this.#voice.enabled ? 'volume' : 'volume-off'));
    button.setAttribute('aria-pressed', String(this.#voice.enabled));
  }

  /** Error durante una acción: se informa y se vuelve a vender con el catálogo actualizado. */
  #handleError(error) {
    this.#showError(error);
    if (this.#router.current?.name !== 'sell') this.#router.replace('');
  }

  #showError(error) {
    // Errores esperados (sin stock, sin conexión…) se dicen tal cual; los demás, con un mensaje genérico.
    if (isUserFacing(error)) {
      this.#feedback.error({ text: error.message });
      return;
    }
    console.error(error);
    this.#feedback.error({ text: t('sales.errors.generic'), spoken: t('voice.errors.generic') });
  }
}
