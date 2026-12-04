import { h } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney } from '../../shared/lib/format.js';
import { DENOMINATIONS } from '../data/denominations.js';

/**
 * Billetes y monedas para contar el dinero que entrega el cliente.
 * Cada toque suma; `onChange` recibe el total recibido en centavos.
 * Lo usan Cobrar (venta) y Abonar (fiados).
 */
export class MoneyCounter {
  #receivedCents = 0;
  #onChange;

  /**
   * @param {HTMLElement} container
   * @param {{ onChange: (receivedCents: number) => void }} options
   */
  constructor(container, { onChange }) {
    this.#onChange = onChange;
    container.replaceChildren(...DENOMINATIONS.map((denomination) => this.#button(denomination)));
  }

  get receivedCents() {
    return this.#receivedCents;
  }

  reset() {
    this.#receivedCents = 0;
    this.#onChange(0);
  }

  #button({ pesos, kind }) {
    const cents = pesos * 100;
    const button = h('button', {
      type: 'button',
      className: `money money--${kind} money--${pesos}`,
      'aria-label': spokenMoney(cents),
      text: formatMoney(cents),
    });
    button.addEventListener('click', () => {
      this.#receivedCents += cents;
      this.#onChange(this.#receivedCents);
    });
    return button;
  }
}
