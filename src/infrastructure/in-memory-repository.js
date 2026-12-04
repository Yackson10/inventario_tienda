import { applyQuery } from './query.js';

/**
 * Repositorio en memoria. Útil para pruebas y prototipos.
 * Implementa el mismo contrato que LocalStorageRepository.
 */
export class InMemoryRepository {
  #items = new Map();

  constructor(initialItems = []) {
    for (const item of initialItems) this.#items.set(item.id, item);
  }

  async findAll() {
    return [...this.#items.values()];
  }

  /** @param {import('./query.js').FindQuery} [query] */
  async find(query) {
    return applyQuery([...this.#items.values()], query);
  }

  async findById(id) {
    return this.#items.get(id) ?? null;
  }

  async save(entity) {
    this.#items.set(entity.id, entity);
    return entity;
  }

  async delete(id) {
    return this.#items.delete(id);
  }
}
