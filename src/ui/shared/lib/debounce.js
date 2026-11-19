/**
 * Retrasa la ejecución de `fn` hasta que pasen `wait` ms sin nuevas llamadas.
 * @template {(...args: any[]) => void} F
 * @param {F} fn
 * @param {number} wait
 * @returns {F}
 */
export function debounce(fn, wait) {
  let timer;
  return /** @type {F} */ ((...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  });
}
