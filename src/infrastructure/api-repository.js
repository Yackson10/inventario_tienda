import { ConflictError, InsufficientStockError, NotFoundError, ValidationError } from '../domain/errors.js';
import { ApiError, ConnectionError, SessionExpiredError } from './errors.js';
import { infrastructureText as t } from './messages.js';
import { queryToSearchParams } from './query.js';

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

  /** @param {import('./query.js').FindQuery} [query] */
  async find(query) {
    return requestJson(`/api/data/${this.#collection}?${queryToSearchParams(query)}`);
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

/** Mensaje de respaldo por código HTTP, si el servidor no envió uno. */
const STATUS_MESSAGE_KEY = {
  400: 'status.badRequest',
  401: 'status.unauthorized',
  403: 'status.forbidden',
  404: 'status.notFound',
  409: 'status.conflict',
  413: 'status.tooLarge',
  429: 'status.tooManyRequests',
};

/** Las rutas de autenticación manejan su propio 401 (por ejemplo, contraseña incorrecta). */
const AUTH_PREFIX = '/api/auth/';

let sessionExpiredHandler = null;

/**
 * Qué hacer cuando la sesión termina en medio del uso (p. ej. ir al inicio de sesión).
 * @param {((error: SessionExpiredError) => void) | null} handler
 */
export function onSessionExpired(handler) {
  sessionExpiredHandler = handler;
}

/**
 * Llama a la API local. Si algo falla lanza un error con un mensaje claro
 * para el usuario: de dominio (ValidationError, NotFoundError…), de sesión,
 * de conexión o ApiError. Nunca lanza un código HTTP o un texto técnico suelto.
 */
export async function requestJson(url, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (cause) {
    throw new ConnectionError(t('connection'), { cause });
  }

  const result = await readBody(response);
  if (response.ok) {
    if (result === undefined) throw new ApiError(t('invalidResponse'), { status: response.status });
    return result;
  }
  throw toError(url, response.status, result);
}

/**
 * Descarga un archivo de la API (por ejemplo, la copia de seguridad).
 * Los errores se manejan igual que en requestJson.
 * @returns {Promise<{ blob: Blob, filename: string }>}
 */
export async function requestFile(url) {
  let response;
  try {
    response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  } catch (cause) {
    throw new ConnectionError(t('connection'), { cause });
  }
  if (!response.ok) throw toError(url, response.status, await readBody(response));
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'descarga';
  return { blob: await response.blob(), filename };
}

async function readBody(response) {
  try {
    return await response.json();
  } catch {
    return undefined; // Respuesta vacía o que no es JSON.
  }
}

function toError(url, status, result) {
  const message = typeof result?.message === 'string' && result.message
    ? result.message
    : t(STATUS_MESSAGE_KEY[status] ?? (status >= 500 ? 'status.serverError' : 'status.unknown'));
  const field = result?.field ?? null;

  const DomainErrorType = DOMAIN_ERRORS[result?.name];
  if (DomainErrorType) {
    const error = new DomainErrorType(message, { field });
    error.status = status;
    return error;
  }
  if (status === 401 && !url.startsWith(AUTH_PREFIX)) {
    const error = new SessionExpiredError(message, { status });
    sessionExpiredHandler?.(error);
    return error;
  }
  return new ApiError(message, { status, field });
}
