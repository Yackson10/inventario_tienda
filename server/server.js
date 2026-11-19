import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CreditService } from '../src/application/credit-service.js';
import { InventoryService } from '../src/application/inventory-service.js';
import { SalesService } from '../src/application/sales-service.js';
import { BackupManager } from './backup.js';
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
const loginAttempts = new Map();

export function startServer({
  port = Number(process.env.PORT ?? 5173),
  host = '127.0.0.1',
  env = process.env,
  setupCode = randomBytes(24).toString('base64url'),
  openBrowser = false,
} = {}) {
  const dataDirectory = path.join(env.LOCALAPPDATA || os.homedir(), 'App-inventario');
  mkdirSync(dataDirectory, { recursive: true });
  const store = new Store(path.join(dataDirectory, 'inventario.sqlite'));
  const backup = new BackupManager(store.database, env);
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
      await routeRequest(request, response, { store, backup, services, repositories, setup });
    } catch (error) {
      console.error(error);
      if (!response.headersSent) {
        const status = error.statusCode ?? 500;
        sendJson(response, status, { message: status < 500 ? error.message : 'Error interno del servidor.' });
      }
      else response.destroy();
    }
  });
  server.on('close', () => store.close());

  server.listen(port, host, () => {
    const address = server.address();
    const appUrl = `http://${host}:${typeof address === 'object' ? address.port : port}`;
    console.log(`Caja: ${appUrl}`);
    console.log(`Administración: ${appUrl}/admin.html`);
    console.log(`Base de datos: ${path.join(dataDirectory, 'inventario.sqlite')}`);
    if (setup.code) console.log(`Código inicial de configuración: ${setup.code}`);
    if (!backup.status.configured) console.error(backup.status.error);
    backup.dailySnapshot();
    if (openBrowser && process.platform === 'win32') {
      execFile('cmd.exe', ['/c', 'start', '', appUrl], (error) => {
        if (error) console.error('No se pudo abrir el navegador automáticamente.', error);
      });
    }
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

async function routeApi(request, response, url, { store, backup, services, repositories, setup }) {
  const { pathname } = url;
  if (pathname === '/api/auth/status' && request.method === 'GET') {
    sendJson(response, 200, { setupRequired: !store.hasUsers });
    return;
  }
  if (pathname === '/api/auth/setup' && request.method === 'POST') {
    const body = await readJson(request);
    if (store.hasUsers || !setup.code) {
      return sendJson(response, 409, { message: 'La configuración inicial ya se completó.' });
    }
    const providedCode = Buffer.from(typeof body.setupCode === 'string' ? body.setupCode : '');
    const expectedCode = Buffer.from(setup.code);
    if (providedCode.length !== expectedCode.length || !timingSafeEqual(providedCode, expectedCode)) {
      return sendJson(response, 403, { message: 'El código inicial no es válido.' });
    }
    const validation = validateCredentials(body.username, body.password);
    if (validation) return sendJson(response, 400, { message: validation });
    try {
      setup.code = null;
      await store.createUser({ username: body.username.trim(), password: body.password, role: 'admin' });
      await backup.dailySnapshot();
      return login(request, response, store, body.username.trim(), body.password);
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        return sendJson(response, 409, { message: 'Ese usuario ya existe.' });
      }
      throw error;
    }
  }
  if (pathname === '/api/auth/login' && request.method === 'POST') {
    const body = await readJson(request);
    if (!allowLoginAttempt(request)) return sendJson(response, 429, { message: 'Demasiados intentos. Espera un minuto.' });
    return login(request, response, store, body.username, body.password);
  }

  const user = authenticatedUser(request, store);
  if (!user) return sendJson(response, 401, { message: 'Inicia sesión para continuar.' });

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
      await backup.dailySnapshot();
      sendJson(response, 201, created);
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        sendJson(response, 409, { message: 'Ese usuario ya existe.' });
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
    if (body.password !== undefined && (typeof body.password !== 'string' || body.password.length < 12)) {
      return sendJson(response, 400, { message: 'La contraseña debe tener al menos 12 caracteres.' });
    }
    const target = store.listUsers().find((candidate) => candidate.id === id);
    if (!target) return sendJson(response, 404, { message: 'El usuario no existe.' });
    if (target.role === 'admin' && body.active !== undefined) {
      return sendJson(response, 400, { message: 'La cuenta de administrador no se puede desactivar.' });
    }
    if (id === user.id && body.active === false) {
      return sendJson(response, 400, { message: 'No puedes desactivar tu propia cuenta.' });
    }
    const updated = await store.updateUser(id, body);
    if (!updated) return sendJson(response, 404, { message: 'El usuario no existe.' });
    await backup.dailySnapshot();
    sendJson(response, 200, { ok: true, reauthenticate: id === user.id && Boolean(body.password) });
    return;
  }

  if (pathname === '/api/backup/status') return sendJson(response, 405, { message: 'Método no permitido.' });
  const summary = pathname === '/api/pos/summary' && request.method === 'GET';
  if (summary) {
    const since = url.searchParams.get('since') || '';
    const total = (await repositories.saleRepository.findAll())
      .filter((sale) => sale.createdAt >= since);
    sendJson(response, 200, {
      count: total.length,
      totalCents: total.reduce((sum, sale) => sum + sale.totalCents, 0),
    });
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
      await backup.dailySnapshot();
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
      await backup.dailySnapshot();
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
    if (!COLLECTIONS.has(collection)) return sendJson(response, 404, { message: 'Recurso no encontrado.' });
    if (!canRead(user.role, collection)) return sendJson(response, 403, { message: 'No tienes permiso para consultar estos datos.' });
    const id = dataMatch[2] ? decodeURIComponent(dataMatch[2]) : null;
    const repository = repositories[repositoryKey(collection)];

    if (request.method === 'GET') {
      if (id) {
        const entity = await repository.findById(id);
        if (!entity) return sendJson(response, 404, { name: 'NotFoundError', message: 'El registro no existe.' });
        if (user.role === 'seller' && collection === 'sales' && entity.paymentMethod !== 'credit') {
          return sendJson(response, 404, { message: 'El registro no existe.' });
        }
        return sendJson(response, 200, sanitizeEntity(user.role, collection, entity));
      }
      let entities = await repository.findAll();
      if (user.role === 'seller' && collection === 'sales') {
        entities = entities.filter((sale) => sale.paymentMethod === 'credit');
      }
      sendJson(response, 200, entities.map((entity) => sanitizeEntity(user.role, collection, entity)));
      return;
    }

    if (request.method === 'PUT' && id) {
      const body = await readJson(request);
      if (body.id !== id) return sendJson(response, 400, { message: 'El identificador no coincide.' });
      const existing = await repository.findById(id);
      if (!canWrite(user.role, collection, existing)) {
        return sendJson(response, 403, { message: 'No tienes permiso para modificar este registro.' });
      }
      await repository.save(body);
      await backup.dailySnapshot();
      sendJson(response, existing ? 200 : 201, body);
      return;
    }

    if (request.method === 'DELETE' && id) {
      const existing = await repository.findById(id);
      if (!canWrite(user.role, collection, existing) || !existing) {
        return sendJson(response, 403, { message: 'No tienes permiso para borrar este registro.' });
      }
      await repository.delete(id);
      await backup.dailySnapshot();
      sendJson(response, 200, { ok: true });
      return;
    }
    sendJson(response, 405, { message: 'Método no permitido.' });
    return;
  }

  sendJson(response, 404, { message: 'Recurso no encontrado.' });
}

async function login(request, response, store, username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return sendJson(response, 400, { message: 'Escribe usuario y contraseña.' });
  }
  const result = await store.authenticate(username.trim(), password);
  if (!result) return sendJson(response, 401, { message: 'Usuario o contraseña incorrectos.' });
  response.setHeader('Set-Cookie', `${COOKIE}=${result.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
  sendJson(response, 200, result.user);
}

function validateCredentials(username, password) {
  if (typeof username !== 'string' || !/^[\p{L}\p{N}._-]{3,40}$/u.test(username.trim())) {
    return 'El usuario debe tener entre 3 y 40 letras, números, puntos, guiones o guiones bajos.';
  }
  if (typeof password !== 'string' || password.length < 12) {
    return 'La contraseña debe tener al menos 12 caracteres.';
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
  sendJson(response, 403, { message: 'Solo el administrador puede hacer eso.' });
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
  if (status === 500) console.error(error);
  sendJson(response, status, { name: error.name, message: error.message, field: error.field ?? null });
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 2_000_000) {
      const error = new Error('La solicitud es demasiado grande.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('El cuerpo de la solicitud no contiene JSON válido.');
    error.statusCode = 400;
    throw error;
  }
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
  startServer({ openBrowser: true });
}
