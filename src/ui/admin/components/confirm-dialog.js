import { $ } from '../../shared/lib/dom.js';
import { t } from '../../shared/strings/index.js';

/**
 * Reemplazo accesible de window.confirm(), basado en <dialog>.
 * Uso: `if (await confirmDialog.ask({ ... })) { ... }`
 */
export class ConfirmDialog {
  #dialog;
  #title;
  #message;
  #confirmButton;
  #resolve = null;

  /** @param {HTMLDialogElement} dialog */
  constructor(dialog) {
    this.#dialog = dialog;
    this.#title = $('[data-role="title"]', dialog);
    this.#message = $('[data-role="message"]', dialog);
    this.#confirmButton = $('[data-action="confirm"]', dialog);

    this.#confirmButton.addEventListener('click', () => this.#settle(true));
    $('[data-action="close"]', dialog).addEventListener('click', () => this.#settle(false));
    // Escape o cierre externo cuentan como cancelación.
    dialog.addEventListener('close', () => this.#settle(false));
  }

  /**
   * @param {{ title: string, message: string, confirmLabel?: string }} options
   * @returns {Promise<boolean>}
   */
  ask({ title, message, confirmLabel = t('admin.actions.confirm') }) {
    this.#settle(false);
    this.#title.textContent = title;
    this.#message.textContent = message;
    this.#confirmButton.textContent = confirmLabel;
    this.#dialog.showModal();
    this.#confirmButton.focus();
    return new Promise((resolve) => {
      this.#resolve = resolve;
    });
  }

  #settle(result) {
    const resolve = this.#resolve;
    this.#resolve = null;
    if (this.#dialog.open) this.#dialog.close();
    resolve?.(result);
  }
}
