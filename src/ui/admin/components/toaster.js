import { h, icon } from '../../shared/lib/dom.js';

const ICONS = { success: 'check', error: 'alert', info: 'info' };
const EXIT_ANIMATION_MS = 200;

/** Notificaciones efímeras no bloqueantes. */
export class Toaster {
  #region;

  /** @param {HTMLElement} region Contenedor con aria-live. */
  constructor(region) {
    this.#region = region;
  }

  success(message) {
    this.#show(message, 'success');
  }

  error(message) {
    this.#show(message, 'error', 6000);
  }

  info(message) {
    this.#show(message, 'info');
  }

  #show(message, variant, duration = 3500) {
    const toast = h('div', { className: `toast toast--${variant}` }, [
      icon(ICONS[variant], 'toast__icon'),
      h('p', { className: 'toast__message', text: message }),
    ]);
    this.#region.append(toast);

    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), EXIT_ANIMATION_MS);
    }, duration);
  }
}
