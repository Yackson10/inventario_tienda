const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * querySelector estricto: falla rápido si el elemento no existe,
 * así un cambio en el HTML se detecta al arrancar y no en tiempo de uso.
 * @template {Element} T
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function $(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Elemento no encontrado: ${selector}`);
  return /** @type {T} */ (element);
}

/**
 * Crea un elemento de forma declarativa y segura (usa textContent, nunca innerHTML).
 *
 * Props especiales: `className`, `text`, `dataset`, `style` (objeto de variables CSS).
 * El resto se aplica como atributo; `true` crea un atributo booleano y
 * `null`/`undefined`/`false` lo omiten.
 *
 * @param {string} tag
 * @param {Record<string, any>} [props]
 * @param {Array<Node | string | null | false | undefined> | Node | string} [children]
 * @returns {HTMLElement}
 */
export function h(tag, props = {}, children = []) {
  const element = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'className') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (key === 'style') {
      for (const [prop, val] of Object.entries(value)) element.style.setProperty(prop, val);
    } else element.setAttribute(key, value === true ? '' : String(value));
  }

  const nodes = [children].flat().filter((child) => child != null && child !== false);
  element.append(...nodes);
  return element;
}

/**
 * Clona el primer elemento de un <template> de index.html.
 * Así la estructura de cada pantalla vive en HTML y no en strings de JS.
 * @param {string} id
 * @returns {HTMLElement}
 */
export function cloneTemplate(id) {
  const template = document.getElementById(id);
  if (!(template instanceof HTMLTemplateElement)) throw new Error(`Template no encontrado: #${id}`);
  return /** @type {HTMLElement} */ (template.content.firstElementChild.cloneNode(true));
}

/**
 * Referencia un ícono del sprite SVG definido en index.html.
 * @param {string} name Nombre sin el prefijo `icon-`.
 * @param {string} [className]
 */
export function icon(name, className = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', `icon ${className}`.trim());
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#icon-${name}`);
  svg.append(use);
  return svg;
}
