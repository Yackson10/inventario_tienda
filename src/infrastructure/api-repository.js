import { ConflictError, InsufficientStockError, NotFoundError, ValidationError } from '../domain/errors.js';

const DOMAIN_ERRORS = {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
};

export class ApiRepository {
  #collection;

  constructor(collection) {
    this.#collection = collection;
  }

  async findAll() {
    return requestJson(`/api/data/${this.#collection}`);
  }

  async findById(id) {
    try {
      return await requestJson(`/api/data/${this.#collection}/${encodeURIComponent(id)}`);
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  async save(entity) {
    return requestJson(`/api/data/${this.#collection}/${encodeURIComponent(entity.id)}`, {
      method: 'PUT',
      body: entity,
    });
  }

  async delete(id) {
    await requestJson(`/api/data/${this.#collection}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  }

  async getSummarySince(sinceIso) {
    const query = new URLSearchParams({ since: sinceIso });
    return requestJson(`/api/pos/summary?${query}`);
  }

  async registerSale(input) {
    return requestJson('/api/pos/sales', { method: 'POST', body: input });
  }

  async registerPayment(input) {
    return requestJson('/api/pos/payments', { method: 'POST', body: input });
  }
}

export async function requestJson(url, { method = 'GET', body } = {}) {
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) {
    const ErrorType = DOMAIN_ERRORS[result.name] ?? Error;
    throw new ErrorType(result.message || `Solicitud fallida (${response.status}).`, { field: result.field });
  }
  return result;
}
