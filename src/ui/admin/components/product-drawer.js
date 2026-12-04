import { $, h } from '../../shared/lib/dom.js';
import { centsToInputValue, parseMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { FormDialog } from './form-dialog.js';
import { ImagePicker } from './image-picker.js';

/**
 * Panel lateral para crear o editar un producto.
 * El stock inicial solo se pide al crear; después cambia mediante movimientos.
 */
export class ProductDrawer extends FormDialog {
  #onSave;
  #productId = null;
  #title;
  #subtitle;
  #initialStock;
  #categoryOptions;
  #imagePicker;

  /**
   * @param {HTMLDialogElement} dialog
   * @param {{ onSave: (input: Object, productId: string | null) => Promise<void> }} handlers
   */
  constructor(dialog, { onSave }) {
    super(dialog, { fieldAliases: { priceCents: 'price', costCents: 'cost' } });
    this.#onSave = onSave;
    this.#title = $('[data-role="title"]', dialog);
    this.#subtitle = $('[data-role="subtitle"]', dialog);
    this.#initialStock = $('[data-role="initial-stock"]', dialog);
    this.#categoryOptions = $('datalist', dialog);
    this.#imagePicker = new ImagePicker($('[data-role="image-picker"]', dialog), {
      // Al elegir un dibujo con el nombre vacío, se sugiere el nombre del dibujo.
      onPick: ({ name }) => {
        const nameInput = this.form.elements.namedItem('name');
        if (name && !nameInput.value.trim()) nameInput.value = name;
      },
    });
  }

  /** @param {string[]} categories */
  openForCreate(categories) {
    this.#productId = null;
    this.form.reset();
    this.#imagePicker.value = '';
    this.#title.textContent = t('admin.product.drawerNewTitle');
    this.#subtitle.textContent = t('admin.product.drawerNewSubtitle');
    this.#setInitialStockVisible(true);
    this.#setCategories(categories);
    this.open();
    this.form.elements.namedItem('name').focus();
  }

  /**
   * @param {import('../../../domain/product.js').Product} product
   * @param {string[]} categories
   */
  openForEdit(product, categories) {
    this.#productId = product.id;
    this.form.reset();
    this.#title.textContent = t('admin.product.drawerEditTitle');
    this.#subtitle.textContent = [product.sku, product.name].filter(Boolean).join(' · ');
    this.#setInitialStockVisible(false);
    this.#setCategories(categories);
    this.#imagePicker.value = product.image;
    this.#fill({
      sku: product.sku,
      name: product.name,
      category: product.category,
      price: centsToInputValue(product.priceCents),
      cost: centsToInputValue(product.costCents),
      minStock: String(product.minStock),
    });
    this.open();
    this.form.elements.namedItem('name').focus();
  }

  async handleSubmit(data) {
    const input = {
      image: data.get('image'),
      sku: data.get('sku'),
      name: data.get('name'),
      category: data.get('category'),
      priceCents: parseMoney(data.get('price')),
      costCents: parseMoney(data.get('cost')),
      minStock: Number(data.get('minStock')),
    };
    if (this.#productId === null) input.stock = Number(data.get('stock'));

    await this.#onSave(input, this.#productId);
  }

  #setInitialStockVisible(visible) {
    this.#initialStock.hidden = !visible;
    // Un campo deshabilitado no se valida ni se envía.
    this.form.elements.namedItem('stock').disabled = !visible;
  }

  #setCategories(categories) {
    this.#categoryOptions.replaceChildren(...categories.map((value) => h('option', { value })));
  }

  #fill(values) {
    for (const [name, value] of Object.entries(values)) {
      this.form.elements.namedItem(name).value = value;
    }
  }
}
