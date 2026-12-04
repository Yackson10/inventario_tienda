import { AVATAR_CATALOG } from '../../shared/data/avatar-catalog.js';
import { $ } from '../../shared/lib/dom.js';
import { t } from '../../shared/strings/index.js';
import { FormDialog } from './form-dialog.js';
import { ImagePicker } from './image-picker.js';

/** Panel lateral para crear o editar un cliente de fiados. */
export class CustomerDrawer extends FormDialog {
  #onSave;
  #customerId = null;
  #title;
  #imagePicker;

  /**
   * @param {HTMLDialogElement} dialog
   * @param {{ onSave: (input: Object, customerId: string | null) => Promise<void> }} handlers
   */
  constructor(dialog, { onSave }) {
    super(dialog);
    this.#onSave = onSave;
    this.#title = $('[data-role="title"]', dialog);
    this.#imagePicker = new ImagePicker($('[data-role="image-picker"]', dialog), { catalog: AVATAR_CATALOG });
  }

  openForCreate() {
    this.#customerId = null;
    this.form.reset();
    this.#imagePicker.value = '';
    this.#title.textContent = t('admin.customer.drawerNewTitle');
    this.open();
    this.form.elements.namedItem('name').focus();
  }

  /** @param {import('../../../domain/customer.js').Customer} customer */
  openForEdit(customer) {
    this.#customerId = customer.id;
    this.form.reset();
    this.#imagePicker.value = customer.image;
    this.#title.textContent = t('admin.customer.drawerEditTitle');
    this.form.elements.namedItem('name').value = customer.name;
    this.form.elements.namedItem('phone').value = customer.phone;
    this.open();
    this.form.elements.namedItem('name').focus();
  }

  async handleSubmit(data) {
    await this.#onSave({
      image: data.get('image'),
      name: data.get('name'),
      phone: data.get('phone'),
    }, this.#customerId);
  }
}
