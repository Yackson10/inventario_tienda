import { $, h } from '../../shared/lib/dom.js';

/**
 * Gráfico de columnas de una sola serie (sin leyenda: el título la nombra).
 * - Columnas delgadas con extremo redondeado anclado a la base.
 * - Cuadrícula y ejes discretos; valores con tokens de texto.
 * - Tooltip al pasar el mouse o enfocar con teclado; la zona sensible
 *   es toda la columna, no solo la barra.
 *
 * @typedef {Object} ColumnDatum
 * @property {string} label       Etiqueta corta del eje.
 * @property {string} longLabel   Título del tooltip.
 * @property {number} value
 * @property {string} valueText   Valor formateado.
 * @property {string} [detail]    Línea secundaria del tooltip.
 */
export class ColumnChart {
  #plot;
  #axis;
  #grid;
  #tooltip;
  #empty;

  /** @param {HTMLElement} root */
  constructor(root) {
    this.#plot = $('[data-role="plot"]', root);
    this.#axis = $('[data-role="axis"]', root);
    this.#grid = $('[data-role="grid"]', root);
    this.#tooltip = $('[data-role="tooltip"]', root);
    this.#empty = $('[data-role="chart-empty"]', root);
    this.#plot.addEventListener('pointerleave', () => this.#hideTooltip());
  }

  /**
   * @param {ColumnDatum[]} data
   * @param {{ formatTick: (value: number) => string }} options
   */
  render(data, { formatTick }) {
    const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
    const labelEvery = data.length > 24 ? 5 : data.length > 12 ? 3 : 1;

    this.#grid.replaceChildren(...[max, max / 2, 0].map((value) =>
      h('div', { className: 'chart-grid__line' }, [h('span', { className: 'chart-grid__label', text: formatTick(value) })])));

    this.#plot.style.setProperty('--columns', String(data.length));
    this.#plot.replaceChildren(...data.map((datum) => this.#column(datum, max)));
    this.#axis.style.setProperty('--columns', String(data.length));
    this.#axis.replaceChildren(...data.map((datum, index) => h('span', {
      className: 'chart-axis__label',
      text: index % labelEvery === 0 ? datum.label : '',
    })));

    this.#empty.hidden = data.some((d) => d.value > 0);
    this.#hideTooltip();
  }

  #column(datum, max) {
    const column = h('button', {
      type: 'button',
      className: 'chart-column',
      'aria-label': `${datum.longLabel}: ${datum.valueText}`,
    }, [
      h('span', {
        className: 'chart-column__bar',
        style: { '--value': `${(datum.value / max) * 100}%` },
        hidden: datum.value === 0,
      }),
    ]);

    const show = () => this.#showTooltip(column, datum);
    column.addEventListener('pointerenter', show);
    column.addEventListener('focus', show);
    column.addEventListener('blur', () => this.#hideTooltip());
    return column;
  }

  #showTooltip(column, datum) {
    this.#tooltip.replaceChildren(
      h('p', { className: 'chart-tooltip__title', text: datum.longLabel }),
      h('p', { className: 'chart-tooltip__value', text: datum.valueText }),
      datum.detail ? h('p', { className: 'chart-tooltip__detail', text: datum.detail }) : '',
    );
    const plotBox = this.#plot.getBoundingClientRect();
    const box = column.getBoundingClientRect();
    const center = box.left - plotBox.left + box.width / 2;
    // Mantiene el tooltip dentro del área del gráfico.
    const clamped = Math.min(Math.max(center, 80), plotBox.width - 80);
    this.#tooltip.style.setProperty('--x', `${clamped}px`);
    this.#tooltip.hidden = false;
    column.dataset.active = 'true';
  }

  #hideTooltip() {
    this.#tooltip.hidden = true;
    for (const column of this.#plot.querySelectorAll('[data-active]')) delete column.dataset.active;
  }
}

/** Máximo "redondo" para el eje: 1, 2, 2.5 o 5 × potencia de 10. */
function niceMax(value) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= value) return step * magnitude;
  }
  return 10 * magnitude;
}
