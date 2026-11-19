import { $ } from '../../shared/lib/dom.js';
import { clearFormErrors, showFormError } from '../lib/forms.js';

/**
 * Base para diálogos (<dialog>) que contienen un formulario.
 * Gestiona apertura, cierre, envío, estado de carga y errores.
 * Las subclases implementan `handleSubmit(formData)`.
 */
export class FormDialog {
  /** @type {HTMLDialogElement} */
  dialog;
  /** @type {HTMLFormElement} */
  form;
  #fieldAliases;
  #submitButton;

  /**
   * @param {HTMLDialogElement} dialog
   * @param {{ fieldAliases?: Record<string, string> }} [options]
   */
  constructor(dialog, { fieldAliases = {} } = {}) {
    this.dialog = dialog;
    this.form = $('form', dialog);
    this.#fieldAliases = fieldAliases;
    this.#submitButton = $('[type="submit"]', this.form);

    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.#submit();
    });
    for (const button of dialog.querySelectorAll('[data-action="close"]')) {
      button.addEventListener('click', () => this.close());
    }
    // Cerrar al hacer clic en el fondo (fuera del contenido).
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) this.close();
    });
  }

  open() {
    clearFormErrors(this.form);
    this.dialog.showModal();
  }

  close() {
    this.dialog.close();
  }

  /**
   * @abstract
   * @param {FormData} _formData
   * @returns {Promise<void>}
   */
  async handleSubmit(_formData) {
    throw new Error(`${this.constructor.name} debe implementar handleSubmit()`);
  }

  async #submit() {
    clearFormErrors(this.form);
    this.#submitButton.disabled = true;
    try {
      await this.handleSubmit(new FormData(this.form));
      this.close();
    } catch (error) {
      showFormError(this.form, error, this.#fieldAliases);
    } finally {
      this.#submitButton.disabled = false;
    }
  }
}
