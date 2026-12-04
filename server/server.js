import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CreditService } from '../src/application/credit-service.js';
import { InventoryService } from '../src/application/inventory-service.js';
import { SalesService } from '../src/application/sales-service.js';
import { hasQuery, queryFromSearchParams } from '../src/infrastructure/query.js';
import { BackupManager, localDate } from './backup.js';
import { installFileLog } from './logger.js';
import { DEFAULT_PORT, controlTokenFile, dataDirectory as dataDirectoryFor, databaseFile, logFile } from './paths.js';
import { serverText as t } from './messages.js';
import { Store } from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COOKIE = 'inventario_session';
const COLLECTIONS = new Set(['products', 'movements', 'sales', 'customers', 'payments']);
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};
const MIN_PASSWORD_LENGTH = 12;
const loginAttempts = new Map();

export function startServer({
  port = Number(process.env.PORT ?? DEFAULT_PORT),
  host = '127.0.0.1',
  env = process.env,
  setupCode = randomBytes(24).toString('base64url'),
  openBrowser = false,
} = {}) {
  mkdirSync(dataDirectoryFor(env), { recursive: true });
  const store = new Store(databaseFile(env));
  const backup = new BackupManager(store, env);
  // Llave para cerrar la app de forma ordenada (cerrar-inventario.cmd, restaurar-respaldo.cmd).
  const control = { token: randomBytes(32).toString('base64url') };
  const setup = { code: store.hasUsers ? null : setupCode };
  const repositories = {
    productRepository: store.repository('products'),
    movementRepository: store.repository('movements'),
    saleRepository: store.repository('sales'),
    customerRepository: store.repository('customers'),
    paymentRepository: store.repository('payments'),
  };
  const sales = new SalesService(repositories);
  const credit = new CreditService(repositories);
  const services = { sales, credit, inventory: new InventoryService(repositories) };

  const server = createServer(async (request, response) => {
    try {
      await routeRequest(request, response, { store, backup, services, repositories, setup, control, server });
    } catch (error) {
      const status = error.statusCode ?? 500;
      // Los errores esperados (datos inválidos, muy grandes) no son fallas: no se registran.
      if (status >= 500) console.error(error);
      if (!response.headersSent) {
        sendJson(response, status, { message: status < 500 ? error.message : t('http.internalError') });
      }
      else response.destroy();
    }
  });
  server.on('close', () => {
    backup.cancelScheduled();
    store.close();
  });
  server.flushBackup = () => (backup.hasPendingChanges ? backup.snapshotNow() : Promise.resolve());

  const appUrl = () => {
    const address = server.address();
    return `http://${host}:${address && typeof address === 'object' ? address.port : port}`;
  };
  const open = (url) => {
    if (!openBrowser || process.platform !== 'win32') return;
    execFile('cmd.exe', ['/c', 'start', '', url], (error) => {
      if (error) console.error(t('console.browserFailed'), error);
    });
  };

  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE' || !openBrowser) throw error;
    // La aplicación ya está abierta (por ejemplo, porque arrancó sola con Windows):
    // solo se abre la caja en el navegador.
    console.log(t('console.alreadyRunning'));
    store.close();
    open(`http://${host}:${port}`);
    setTimeout(() => process.exit(0), 1500);
  });

  server.listen(port, host, () => {
    console.log(t('console.salesUrl', { url: appUrl() }));
    console.log(t('console.adminUrl', { url: `${appUrl()}/admin.html` }));
    console.log(t('console.database', { path: databaseFile(env) }));
    if (setup.code) console.log(t('console.setupCode', { code: setup.code }));
    if (!backup.status.configured) console.error(backup.status.error);
    else console.log(t('console.backups', { path: backup.status.directory }));
    console.log(t('console.keepOpen'));
    writeFileSync(controlTokenFile(env), control.token);
    backup.snapshotNow();
    open(appUrl());
  });
  return server;
}

async function routeRequest(request, response, context) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    await routeApi(request, response, url, context);
    return;
  }
  await serveStatic(request, response, url.pathname);
}

async function routeApi(request, response, url, { store, backup, services, repositories, setup, control, server }) {
  const { pathname } = url;
  if (pathname === '/api/system/shutdown' && request.method === 'POST') {
    // Solo quien puede leer control.token (la misma cuenta de Windows) puede cerrar la app.
    const provided = Buffer.from(String(request.headers['x-control-token'] ?? ''));
    const expected = Buffer.from(control.token);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return sendJson(response, 403, { message: t('auth.adminOnly') });
    }
    sendJson(response, 200, { ok: true });
    server.emit('shutdown-request');
    return;
  }
  if (pathname === '/api/auth/status' && request.method === 'GET') {
    sendJson(response, 200, { setupRequired: !store.hasUsers });
    return;
  }
  if (pathname === '/api/auth/setup' && request.method === 'POST') {
    const body = await readJson(request);
    if (store.hasUsers || !setup.code) {
      return sendJson(response, 409, { message: t('auth.setupDone') });
    }
    const providedCode = Buffer.from(typeof body.setupCode === 'string' ? body.setupCode : '');
    const expectedCode = Buffer.from(setup.code);
    if (providedCode.length !== expectedCode.length || !timingSafeEqual(providedCode, expectedCode)) {
      return sendJson(response, 403, { message: t('auth.invalidSetupCode') });
    }
    const validation = validateCredentials(body.username, body.password);
    if (validation) return sendJson(response, 400, { message: validation });
    try {
      setup.code = null;
      await store.createUser({ username: body.username.trim(), password: body.password, role: 'admin' });
      await backup.snapshotNow();
      return login(request, response, store, body.username.trim(), body.password);
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        return sendJson(response, 409, { message: t('users.exists') });
      }
      throw error;
    }
  }
  if (pathname === '/api/auth/login' && request.method === 'POST') {
    const body = await readJson(request);
    if (!allowLoginAttempt(request)) return sendJson(response, 429, { message: t('auth.tooManyAttempts') });
    return login(request, response, store, body.username, body.password);
  }

  const user = authenticatedUser(request, store);
  if (!user) return sendJson(response, 401, { message: t('auth.loginRequired') });

  if (pathname === '/api/auth/me' && request.method === 'GET') {
    sendJson(response, 200, user);
    return;
  }
  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    const token = readCookie(request, COOKIE);
    if (token) store.revokeToken(token);
    response.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    sendJson(response, 200, { ok: true });
    return;
  }
  if (pathname === '/api/backup/status' && request.method === 'GET') {
    if (!requireAdmin(user, response)) return;
    sendJson(response, 200, backup.status);
    return;
  }
  if (pathname === '/api/backup/download' && request.method === 'GET') {
    if (!requireAdmin(user, response)) return;
    // Copia completa del momento, para guardarla en una USB o en otro lugar seguro.
    const file = path.join(os.tmpdir(), `inventario-copia-${process.pid}-${Date.now()}.sqlite`);
    try {
      backup.exportTo(file);
      const content = await readFile(file);
      response.writeHead(200, {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="inventario-copia-${localDate()}.sqlite"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(content);
    } finally {
      await rm(file, { force: true });
    }
    return;
  }
  if (pathname === '/api/users' && request.method === 'GET') {
    if (!requireAdmin(user, response)) return;
    sendJson(response, 200, store.listUsers());
    return;
  }
  if (pathname === '/api/users' && request.method === 'POST') {
    if (!requireAdmin(user, response)) return;
    const body = await readJson(request);
    const validation = validateCredentials(body.username, body.password);
    if (validation) return sendJson(response, 400, { message: validation });
    try {
      const created = await store.createUser({
        username: body.username.trim(),
        password: body.password,
        role: 'seller',
      });
      await backup.snapshotNow();
      sendJson(response, 201, created);
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        sendJson(response, 409, { message: t('users.exists') });
        return;
      }
      throw error;
    }
    return;
  }
  const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (userMatch && request.method === 'PATCH') {
    if (!requireAdmin(user, response)) return;
    const id = decodeURIComponent(userMatch[1]);
    const body = await readJson(request);
    if (body.password !== undefined && (typeof body.password !== 'string' || body.password.length < MIN_PASSWORD_LENGTH)) {
      return sendJson(response, 400, { message: t('users.shortPassword', { min: MIN_PASSWORD_LENGTH }) });
    }
    const target = store.listUsers().find((candidate) => candidate.id === id);
    if (!target) return sendJson(response, 404, { message: t('users.notFound') });
    if (target.role === 'admin' && body.active !== undefined) {
      return sendJson(response, 400, { message: t('users.cannotDeactivateAdmin') });
    }
    if (id === user.id && body.active === false) {
      return sendJson(response, 400, { message: t('users.cannotDeactivateSelf') });
    }
    const updated = await store.updateUser(id, body);
    if (!updated) return sendJson(response, 404, { message: t('users.notFound') });
    await backup.snapshotNow();
    sendJson(response, 200, { ok: true, reauthenticate: id === user.id && Boolean(body.password) });
    return;
  }

  if (pathname === '/api/backup/status') return sendJson(response, 405, { message: t('http.methodNotAllowed') });
  const summary = pathname === '/api/pos/summary' && request.method === 'GET';
  if (summary) {
    const since = url.searchParams.get('since') || '';
    if (Number.isNaN(Date.parse(since))) return sendJson(response, 400, { message: t('data.invalidQuery') });
    sendJson(response, 200, store.salesSummarySince(since));
    return;
  }
  if (pathname === '/api/pos/sales' && request.method === 'POST') {
    const body = await readJson(request);
    store.begin();
    try {
      const sale = await services.sales.registerSale(body);
      const attributedSale = { ...sale, soldBy: user.id };
      await repositories.saleRepository.save(attributedSale);
      store.commit();
      backup.scheduleSnapshot();
      sendJson(response, 201, attributedSale);
    } catch (error) {
      store.rollback();
      sendDomainError(response, error);
    }
    return;
  }
  if (pathname === '/api/pos/payments' && request.method === 'POST') {
    const body = await readJson(request);
    store.begin();
    try {
      const result = await services.credit.registerPayment(body);
      const payment = { ...result.payment, receivedBy: user.id };
      await repositories.paymentRepository.save(payment);
      store.commit();
      backup.scheduleSnapshot();
      sendJson(response, 201, { ...result, payment });
    } catch (error) {
      store.rollback();
      sendDomainError(response, error);
    }
    return;
  }

  const dataMatch = pathname.match(/^\/api\/data\/([a-z]+)(?:\/([^/]+))?$/);
  if (dataMatch) {
    const collection = dataMatch[1];
    if (!COLLECTIONS.has(collection)) return sendJson(response, 404, { message: t('data.notFound') });
    if (!canRead(user.role, collection)) return sendJson(response, 403, { message: t('data.forbiddenRead') });
    const id = dataMatch[2] ? decodeURIComponent(dataMatch[2]) : null;
    const repository = repositories[repositoryKey(collection)];

    if (request.method === 'GET') {
      if (id) {
        const entity = await repository.findById(id);
        if (!entity) return sendJson(response, 404, { name: 'NotFoundError', message: t('data.recordNotFound') });
        if (user.role === 'seller' && collection === 'sales' && entity.paymentMethod !== 'credit') {
          return sendJson(response, 404, { message: t('data.recordNotFound') });
        }
        return sendJson(response, 200, sanitizeEntity(user.role, collection, entity));
      }
      const query = hasQuery(url.searchParams) ? queryFromSearchParams(url.searchParams) : {};
      if (!query) return sendJson(response, 400, { message: t('data.invalidQuery') });
      // El vendedor solo ve ventas fiadas (para cobrar abonos), nunca las de contado.
      if (user.role === 'seller' && collection === 'sales') {
        query.where = { ...query.where, paymentMethod: 'credit' };
      }
      const entities = Object.keys(query).length === 0 ? await repository.findAll() : await repository.find(query);
      sendJson(response, 200, entities.map((entity) => sanitizeEntity(user.role, collection, entity)));
      return;
    }

    if (request.method === 'PUT' && id) {
      const body = await readJson(request);
      if (body.id !== id) return sendJson(response, 400, { message: t('data.idMismatch') });
      const existing = await repository.findById(id);
      if (!canWrite(user.role, collection, existing)) {
        return sendJson(response, 403, { message: t('data.forbiddenWrite') });
      }
      await repository.save(body);
      backup.scheduleSnapshot();
      sendJson(response, existing ? 200 : 201, body);
      return;
    }

    if (request.method === 'DELETE' && id) {
      const existing = await repository.findById(id);
      if (!canWrite(user.role, collection, existing) || !existing) {
        return sendJson(response, 403, { message: t('data.forbiddenDelete') });
      }
      await repository.delete(id);
      backup.scheduleSnapshot();
      sendJson(response, 200, { ok: true });
      return;
    }
    sendJson(response, 405, { message: t('http.methodNotAllowed') });
    return;
  }

  sendJson(response, 404, { message: t('data.notFound') });
}

async function login(request, response, store, username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return sendJson(response, 400, { message: t('auth.missingCredentials') });
  }
  const result = await store.authenticate(username.trim(), password);
  if (!result) return sendJson(response, 401, { message: t('auth.wrongCredentials') });
  response.setHeader('Set-Cookie', `${COOKIE}=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
  sendJson(response, 200, result.user);
}

function validateCredentials(username, password) {
  if (typeof username !== 'string' || !/^[\p{L}\p{N}._-]{3,40}$/u.test(username.trim())) {
    return t('users.invalidUsername');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return t('users.shortPassword', { min: MIN_PASSWORD_LENGTH });
  }
  return null;
}

function allowLoginAttempt(request) {
  const ip = request.socket.remoteAddress || 'local';
  const now = Date.now();
  const attempt = loginAttempts.get(ip) ?? { count: 0, resetAt: now + 60_000 };
  if (now > attempt.resetAt) {
    attempt.count = 0;
    attempt.resetAt = now + 60_000;
  }
  attempt.count += 1;
  loginAttempts.set(ip, attempt);
  return attempt.count <= 10;
}

function authenticatedUser(request, store) {
  const token = readCookie(request, COOKIE);
  return token ? store.userForToken(token) : null;
}

function readCookie(request, name) {
  const value = request.headers.cookie?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return value ? value.slice(name.length + 1) : null;
}

function requireAdmin(user, response) {
  if (user.role === 'admin') return true;
  sendJson(response, 403, { message: t('auth.adminOnly') });
  return false;
}

function canRead(role, collection) {
  if (role === 'admin') return true;
  return ['products', 'customers', 'sales', 'payments'].includes(collection);
}

function canWrite(role, collection, existing) {
  if (role === 'admin') return true;
  return collection === 'customers' && !existing;
}

function sanitizeEntity(role, collection, entity) {
  if (role !== 'seller') return entity;
  if (collection === 'products') {
    const { costCents: ignoredCost, ...product } = entity;
    return product;
  }
  if (collection === 'sales') {
    return { ...entity, items: entity.items.map(({ unitCostCents: ignoredCost, ...item }) => item) };
  }
  return entity;
}

function repositoryKey(collection) {
  return ({
    products: 'productRepository',
    movements: 'movementRepository',
    sales: 'saleRepository',
    customers: 'customerRepository',
    payments: 'paymentRepository',
  })[collection];
}

function sendDomainError(response, error) {
  const status = error.name === 'NotFoundError' ? 404
    : error.name === 'ConflictError' ? 409
      : error.name === 'ValidationError' || error.name === 'InsufficientStockError' ? 400 : 500;
  if (status === 500) {
    // El detalle técnico queda en la consola; al usuario se le explica sin jerga.
    console.error(error);
    sendJson(response, 500, { message: t('http.internalError') });
    return;
  }
  sendJson(response, status, { name: error.name, message: error.message, field: error.field ?? null });
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 2_000_000) {
      const error = new Error(t('http.payloadTooLarge'));
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    body = undefined;
  }
  // Todas las rutas esperan un objeto; null, un número o una lista no son válidos.
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error(t('http.invalidJson'));
    error.statusCode = 400;
    throw error;
  }
  return body;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function serveStatic(request, response, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end();
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (decoded === '/') decoded = '/index.html';
  const file = path.resolve(ROOT, `.${decoded}`);
  if (!file.startsWith(`${ROOT}${path.sep}`) || /(^|[\\/])(?:server|tests|node_modules)(?:[\\/]|$)/.test(file)) {
    response.writeHead(404).end();
    return;
  }
  try {
    if (!(await stat(file)).isFile()) throw new Error('No es un archivo.');
    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com data:; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      'Referrer-Policy': 'same-origin',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch {
    response.writeHead(404).end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  installFileLog(logFile());
  process.on('uncaughtException', (error) => {
    console.error(t('console.crashed'), error);
    process.exit(1);
  });
  // INVENTARIO_NO_BROWSER=1 arranca sin abrir el navegador (pruebas y diagnóstico).
  const server = startServer({ openBrowser: process.env.INVENTARIO_NO_BROWSER !== '1' });
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    console.log(t('console.savingBeforeExit'));
    try {
      await server.flushBackup();
    } finally {
      process.exit(0);
    }
  };
  // Ctrl+C, Ctrl+Break y cerrar la ventana de la consola en Windows.
  for (const signal of ['SIGINT', 'SIGBREAK', 'SIGHUP', 'SIGTERM']) process.on(signal, shutdown);
  // cerrar-inventario.cmd y restaurar-respaldo.cmd piden cerrar así (la app puede no tener ventana).
  server.on('shutdown-request', shutdown);
}
