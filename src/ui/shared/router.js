/**
 * @typedef {Object} RouteDefinition
 * @property {string} name
 * @property {string} path  Ej.: 'producto/:id/editar'. Cadena vacía = inicio.
 *
 * @typedef {Object} RouteMatch
 * @property {string} name
 * @property {Record<string, string>} params
 */

/**
 * Router mínimo basado en el hash (#/producto/abc), con parámetros.
 *
 * Cada navegación guarda su profundidad en `history.state`, así "Volver"
 * sabe si hay una pantalla anterior dentro de la app (y nunca saca al
 * usuario de ella), incluso si se usó el botón Atrás del navegador.
 */
export class HashRouter {
  #routes;
  #fallback;
  #onChange;
  #current = null;

  /**
   * @param {RouteDefinition[]} routes
   * @param {{ fallback: string, onChange: (match: RouteMatch) => void }} options
   */
  constructor(routes, { fallback, onChange }) {
    this.#routes = routes.map((route) => ({ ...route, segments: splitPath(route.path) }));
    this.#fallback = fallback;
    this.#onChange = onChange;
  }

  /** @returns {RouteMatch | null} */
  get current() {
    return this.#current;
  }

  get #depth() {
    return window.history.state?.depth ?? 0;
  }

  start() {
    // popstate cubre Atrás/Adelante del navegador y cambios manuales del hash.
    window.addEventListener('popstate', () => this.#resolve());
    this.#resolve();
  }

  /** @param {string} path Sin '#/'. Ej.: 'producto/abc'. */
  navigate(path) {
    const target = `#/${path}`;
    if (window.location.hash !== target) {
      window.history.pushState({ depth: this.#depth + 1 }, '', target);
    }
    this.#resolve();
  }

  /** Reemplaza la ruta actual sin añadir entrada al historial. */
  replace(path) {
    window.history.replaceState({ depth: this.#depth }, '', `#/${path}`);
    this.#resolve();
  }

  /** Vuelve a la pantalla anterior de la app, o al inicio si no hay. */
  back() {
    if (this.#depth > 0) window.history.back();
    else this.replace(this.#fallback);
  }

  #resolve() {
    const segments = splitPath(window.location.hash.replace(/^#\/?/, ''));
    const match = this.#match(segments);

    if (!match) {
      this.replace(this.#fallback);
      return;
    }
    this.#current = match;
    this.#onChange(match);
  }

  #match(segments) {
    for (const route of this.#routes) {
      if (route.segments.length !== segments.length) continue;

      const params = {};
      const matches = route.segments.every((segment, index) => {
        if (segment.startsWith(':')) {
          params[segment.slice(1)] = decodeURIComponent(segments[index]);
          return true;
        }
        return segment === segments[index];
      });
      if (matches) return { name: route.name, params };
    }
    return null;
  }
}

function splitPath(path) {
  return path.split('/').filter(Boolean);
}
