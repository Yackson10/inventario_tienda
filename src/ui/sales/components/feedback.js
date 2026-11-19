import { $ } from '../../shared/lib/dom.js';

const DEFAULT_DURATION_MS = 1600;

/**
 * Confirmación a pantalla completa: un ícono grande + voz.
 * Reemplaza los mensajes de texto, que no sirven a quien no lee.
 * Se cierra sola o al tocarla.
 */
export class Feedback {
  #root;
  #icon;
  #text;
  #voice;
  #timer;

  /**
   * @param {HTMLElement} root
   * @param {import('../../shared/lib/voice.js').Voice} voice
   */
  constructor(root, voice) {
    this.#root = root;
    this.#voice = voice;
    this.#icon = $('[data-role="icon"]', root);
    this.#text = $('[data-role="text"]', root);
    root.addEventListener('click', () => this.#hide());
  }

  /**
   * @param {{ emoji: string, text: string, spoken?: string, duration?: number, tone?: 'success' | 'credit' }} options
   *   `tone: 'credit'` usa el color de fiados (deuda) en lugar del verde.
   */
  success({ emoji, text, spoken = text, duration = DEFAULT_DURATION_MS, tone = 'success' }) {
    this.#show(tone, emoji, text, spoken, duration);
  }

  /** @param {{ text: string, spoken?: string }} options */
  error({ text, spoken = text }) {
    this.#show('error', '✋', text, spoken, DEFAULT_DURATION_MS * 2);
  }

  #show(variant, emoji, text, spoken, duration) {
    clearTimeout(this.#timer);
    this.#root.dataset.variant = variant;
    this.#icon.textContent = emoji;
    this.#text.textContent = text;
    this.#root.hidden = false;
    this.#voice.say(spoken);
    this.#timer = setTimeout(() => this.#hide(), duration);
  }

  #hide() {
    clearTimeout(this.#timer);
    this.#root.hidden = true;
  }
}
