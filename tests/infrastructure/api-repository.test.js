import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ValidationError } from '../../src/domain/errors.js';
import { onSessionExpired, requestJson } from '../../src/infrastructure/api-repository.js';
import { ApiError, ConnectionError, SessionExpiredError } from '../../src/infrastructure/errors.js';
import { infrastructureText } from '../../src/infrastructure/messages.js';

const realFetch = globalThis.fetch;

/** Simula una respuesta del servidor. `body` undefined = respuesta vacía. */
function serverResponds(status, body) {
  globalThis.fetch = async () => new Response(body === undefined ? null : JSON.stringify(body), { status });
}

/** Ningún mensaje para el usuario debe traer códigos HTTP ni texto técnico en inglés. */
function assertFriendly(message) {
  assert.ok(message.length > 20, `mensaje demasiado corto: "${message}"`);
  assert.doesNotMatch(message, /\b[1-5]\d\d\b|fetch|JSON|undefined|null|Error/i, message);
}

describe('cliente de la API: errores controlados', () => {
  afterEach(() => {
    globalThis.fetch = realFetch;
    onSessionExpired(null);
  });

  it('sin servidor (ventana cerrada) explica qué revisar', async () => {
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    const error = await requestJson('/api/data/products').catch((e) => e);
    assert.ok(error instanceof ConnectionError);
    assert.equal(error.message, infrastructureText('connection'));
    assertFriendly(error.message);
  });

  it('usa el mensaje del servidor cuando lo envía', async () => {
    serverResponds(403, { message: 'Tu cuenta no tiene permiso para cambiar este dato.' });
    const error = await requestJson('/api/data/products/x', { method: 'PUT', body: {} }).catch((e) => e);
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 403);
    assert.equal(error.message, 'Tu cuenta no tiene permiso para cambiar este dato.');
  });

  it('respuestas sin mensaje o que no son JSON reciben un texto claro, nunca el código', async () => {
    for (const status of [400, 403, 404, 405, 409, 413, 429, 500, 502, 503]) {
      serverResponds(status, undefined);
      const error = await requestJson('/api/data/products').catch((e) => e);
      assert.ok(error instanceof ApiError, String(status));
      assert.equal(error.status, status);
      assertFriendly(error.message);
    }
  });

  it('una respuesta correcta pero ilegible también se explica', async () => {
    globalThis.fetch = async () => new Response('<html>', { status: 200 });
    const error = await requestJson('/api/data/products').catch((e) => e);
    assert.ok(error instanceof ApiError);
    assertFriendly(error.message);
  });

  it('los errores de dominio conservan su tipo y el campo', async () => {
    serverResponds(400, { name: 'ValidationError', message: 'Falta dinero para completar la venta.', field: 'receivedCents' });
    const error = await requestJson('/api/pos/sales', { method: 'POST', body: {} }).catch((e) => e);
    assert.ok(error instanceof ValidationError);
    assert.equal(error.field, 'receivedCents');
    assert.equal(error.status, 400);
  });

  it('si la sesión vence en medio del uso, avisa para ir al inicio de sesión', async () => {
    const expired = [];
    onSessionExpired((error) => expired.push(error));
    serverResponds(401, { message: 'Tu sesión terminó. Vuelve a iniciar sesión.' });
    const error = await requestJson('/api/data/sales').catch((e) => e);
    assert.ok(error instanceof SessionExpiredError);
    assert.equal(expired.length, 1);
  });

  it('una contraseña incorrecta no se confunde con una sesión vencida', async () => {
    const expired = [];
    onSessionExpired((error) => expired.push(error));
    serverResponds(401, { message: 'Usuario o contraseña incorrectos.' });
    const error = await requestJson('/api/auth/login', { method: 'POST', body: {} }).catch((e) => e);
    assert.ok(error instanceof ApiError);
    assert.ok(!(error instanceof SessionExpiredError));
    assert.equal(error.message, 'Usuario o contraseña incorrectos.');
    assert.equal(expired.length, 0);
  });
});
