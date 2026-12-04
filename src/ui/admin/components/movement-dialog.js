import { MovementType } from '../../../domain/movement.js';
import { $ } from '../../shared/lib/dom.js';
import { formatNumber } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { FormDialog } from './form-dialog.js';

/** Diálogo para registrar una entrada o salida manual de stock. */
export class MovementDialog extends FormDialog {
  #onSubmit;
  #product = null;
  #productName;
  #productStock;

  /**
   * @param {HTMLDialogElement} dialog
   * @param {{ onSubmit: (input: Object) => Promise<void> }} handlers
   */
  constructor(dialog, { onSubmit }) {
    super(dialog);
    this.#onSubmit = onSubmit;
    this.#productName = $('[data-role="product-name"]', dialog);
    this.#productStock = $('[data-role="product-stock"]', dialog);

    // Motivos rápidos: llenan el motivo y eligen el tipo (merma, daño… son salidas).
    for (const chip of dialog.querySelectorAll('[data-reason]')) {
      chip.addEventListener('click', () => {
        this.form.elements.namedItem('reason').value = chip.dataset.reason;
        this.form.elements.namedItem('type').value = chip.dataset.type;
        this.form.elements.namedItem('quantity').focus();
      });
    }
  }

  /**
   * @param {import('../../../domain/product.js').Product} product
   * @param {string} [type] MovementType.IN | MovementType.OUT
   */
  openFor(product, type = MovementType.IN) {
    this.#product = product;
    this.form.reset();
    this.form.elements.namedItem('type').value = type;
    this.#productName.textContent = product.name || product.image;
    this.#productStock.textContent = t('admin.product.inStock', { count: formatNumber(product.stock) });
    this.open();
    this.form.elements.namedItem('quantity').focus();
  }

  async handleSubmit(data) {
    await this.#onSubmit({
      productId: this.#product.id,
      type: data.get('type'),
      quantity: Number(data.get('quantity')),
      reason: data.get('reason'),
    });
  }
}
