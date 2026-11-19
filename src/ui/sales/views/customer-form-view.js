import { productImage } from '../../shared/components/product-image.js';
import { AVATAR_CATALOG } from '../../shared/data/avatar-catalog.js';
import { $, cloneTemplate, h } from '../../shared/lib/dom.js';
import { fileToThumbnail } from '../../shared/lib/image.js';
import { completeCreditSale } from './credit-view.js';

/**
 * Cliente nuevo sin escribir: se elige un dibujo o se toma una foto.
 * El nombre es opcional (por si ayuda alguien que lee).
 * Al guardar, si hay una venta en el carrito, se le fía de inmediato.
 */
export class CustomerFormView {
  say = 'Cliente nuevo. Toma una foto o elige un dibujo.';
  #ctx;
  #image = '';
  #name = '';
  #elements = {};

  /** @param {import('../sales-app.js').SalesContext} ctx */
  constructor(ctx) {
    this.#ctx = ctx;
  }

  async render() {
    const root = cloneTemplate('tpl-customer-form');
    this.#elements = {
      preview: $('[data-role="preview"]', root),
      name: $('input[name="name"]', root),
      confirm: $('[data-action="confirm"]', root),
    };

    $('[data-role="avatars"]', root).replaceChildren(...AVATAR_CATALOG.map(({ emoji, name }) => {
      const option = h('button', { type: 'button', className: 'avatar-option', 'aria-label': name, text: emoji });
      option.addEventListener('click', () => {
        this.#setImage(emoji);
        this.#ctx.voice.say(name);
      });
      return option;
    }));

    $('input[type="file"]', root).addEventListener('change', (event) => this.#takePhoto(event.target));
    this.#elements.name.addEventListener('input', () => {
      this.#name = this.#elements.name.value;
      this.#refreshConfirm();
    });
    $('[data-action="back"]', root).addEventListener('click', () => this.#ctx.router.back());
    this.#elements.confirm.addEventListener('click', () => this.#save());

    this.#setImage('');
    return root;
  }

  #setImage(image) {
    this.#image = image;
    const { preview } = this.#elements;
    preview.classList.toggle('is-empty', !image);
    preview.replaceChildren(image ? productImage({ image }, 'product-image--lg') : '');
    this.#refreshConfirm();
  }

  #refreshConfirm() {
    this.#elements.confirm.disabled = !this.#image && !this.#name.trim();
  }

  async #takePhoto(input) {
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    try {
      this.#setImage(await fileToThumbnail(file));
      this.#ctx.voice.say('Foto lista. Toca el chulo para guardar.');
    } catch (error) {
      console.error(error);
      this.#ctx.feedback.error({ text: 'No se pudo usar la foto', spoken: 'No se pudo usar la foto. Intenta otra vez.' });
    }
  }

  async #save() {
    const { credit, cart, feedback, router, handleError } = this.#ctx;
    this.#elements.confirm.disabled = true;

    try {
      const customer = await credit.addCustomer({ image: this.#image, name: this.#name });
      if (!cart.isEmpty) {
        await completeCreditSale(this.#ctx, customer.id);
        return;
      }
      feedback.success({ emoji: '✅', text: 'Cliente guardado', spoken: 'Cliente guardado' });
      router.replace('fiados');
    } catch (error) {
      this.#refreshConfirm();
      handleError(error);
    }
  }
}
