import { productImage } from '../../shared/components/product-image.js';
import { EMOJI_CATALOG } from '../../shared/data/emoji-catalog.js';
import { $, h } from '../../shared/lib/dom.js';
import { fileToThumbnail } from '../../shared/lib/image.js';

/**
 * Selector de imagen (producto o cliente): un dibujo del catálogo o una foto.
 * La imagen es lo que el vendedor (que no lee) usa para reconocer el producto
 * o al cliente, así que se guarda en un <input type="hidden" name="image">.
 */
export class ImagePicker {
  #input;
  #preview;
  #options = new Map();
  #onPick;

  /**
   * @param {HTMLElement} root
   * @param {{
   *   catalog?: ReadonlyArray<{ emoji: string, name: string }>,
   *   onPick?: (choice: { image: string, name?: string }) => void,
   * }} [options]
   */
  constructor(root, { catalog = EMOJI_CATALOG, onPick } = {}) {
    this.#input = $('input[name="image"]', root);
    this.#preview = $('[data-role="image-preview"]', root);
    this.#onPick = onPick;

    const grid = $('[data-role="emoji-options"]', root);
    grid.replaceChildren(...catalog.map(({ emoji, name }) => {
      const option = h('button', {
        type: 'button',
        className: 'emoji-option',
        title: name,
        'aria-label': name,
        'aria-pressed': 'false',
        text: emoji,
      });
      option.addEventListener('click', () => {
        this.value = emoji;
        this.#onPick?.({ image: emoji, name });
      });
      this.#options.set(emoji, option);
      return option;
    }));

    $('input[type="file"]', root).addEventListener('change', (event) => this.#loadPhoto(event.target));
    $('[data-action="remove-image"]', root).addEventListener('click', () => {
      this.value = '';
    });
  }

  get value() {
    return this.#input.value;
  }

  set value(image) {
    this.#input.value = image;
    this.#input.removeAttribute('aria-invalid');
    this.#preview.replaceChildren(productImage({ image }, 'product-image--preview'));
    this.#preview.classList.toggle('is-empty', !image);
    for (const [emoji, option] of this.#options) {
      option.setAttribute('aria-pressed', String(emoji === image));
    }
  }

  async #loadPhoto(input) {
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    try {
      this.value = await fileToThumbnail(file);
      this.#onPick?.({ image: this.value });
    } catch (error) {
      console.error(error);
    }
  }
}
