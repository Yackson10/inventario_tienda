import { applyQuery } from './query.js';

/**
 * Repositorio genérico sobre Web Storage, conservado para pruebas y prototipos.
 * Las entidades se guardan como un objeto { [id]: entidad } bajo una sola clave.
 *
 * La interfaz es asíncrona a propósito: así puede reemplazarse por un
 * repositorio HTTP o IndexedDB sin tocar la capa de aplicación.
 */
export class LocalStorageRepository {
  #key;
  #storage;

  /**
   * @param {string} key Clave de almacenamiento.
   * @param {Storage} [storage]
   */
  constructor(key, storage = globalThis.localStorage) {
    this.#key = key;
    this.#storage = storage;
  }

  async findAll() {
    return Object.values(this.#read());
  }

  /** @param {import('./query.js').FindQuery} [query] */
  async find(query) {
    return applyQuery(Object.values(this.#read()), query);
  }

  async findById(id) {
    return this.#read()[id] ?? null;
  }

  async save(entity) {
    const items = this.#read();
    items[entity.id] = entity;
    this.#write(items);
    return entity;
  }

  async delete(id) {
    const items = this.#read();
    if (!Object.hasOwn(items, id)) return false;
    delete items[id];
    this.#write(items);
    return true;
  }

  #read() {
    try {
      const raw = this.#storage.getItem(this.#key);
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      console.warn(`[LocalStorageRepository] No se pudo leer "${this.#key}".`, error);
      return {};
    }
  }

  #write(items) {
    this.#storage.setItem(this.#key, JSON.stringify(items));
  }
}
