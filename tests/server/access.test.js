import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { after, before, describe, it } from 'node:test';

import { startServer } from '../../server/server.js';

describe('acceso local', () => {
  let directory;
  let server;
  let origin;
  let adminCookie;
  let sellerCookie;
  let sellerId;
  let serverOptions;

  before(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'inventario-test-'));
    serverOptions = {
      port: 0,
      setupCode: 'test-setup-code',
      env: { ...process.env, LOCALAPPDATA: directory, OneDrive: directory },
    };
    server = startServer(serverOptions);
    await once(server, 'listening');
    origin = `http://127.0.0.1:${server.address().port}`;

    const setup = await post('/api/auth/setup', {
      username: 'admin-test',
      password: 'clave-segura-admin',
      setupCode: 'test-setup-code',
    });
    adminCookie = setup.cookie;
    await post('/api/users', {
      username: 'vendedor-test',
      password: 'clave-segura-vendedor',
    }, adminCookie);
    const login = await post('/api/auth/login', {
      username: 'vendedor-test',
      password: 'clave-segura-vendedor',
    });
    sellerCookie = login.cookie;
    sellerId = login.body.id;
  });

  after(async () => {
    if (server) {
      server.close();
      await once(server, 'close');
    }
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it('limita administración y oculta los costos al vendedor', async () => {
    const product = {
      id: 'product-test',
      name: 'Arroz',
      sku: 'ARR-001',
      image: '',
      category: 'Granos',
      priceCents: 1000,
      costCents: 500,
      stock: 3,
      minStock: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const saved = await request(`/api/data/products/${product.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      body: product,
    });
    assert.equal(saved.response.status, 201);

    const listing = await request('/api/data/products', { cookie: sellerCookie });
    assert.equal(listing.response.status, 200);
    assert.equal(listing.body[0].costCents, undefined);

    const deniedWrite = await request(`/api/data/products/${product.id}`, {
      method: 'PUT',
      cookie: sellerCookie,
      body: { ...product, priceCents: 1 },
    });
    assert.equal(deniedWrite.response.status, 403);

    const deniedUsers = await request('/api/users', { cookie: sellerCookie });
    assert.equal(deniedUsers.response.status, 403);
  });

  it('registra la venta en el servidor con precio de catálogo y vendedor atribuido', async () => {
    const result = await request('/api/pos/sales', {
      method: 'POST',
      cookie: sellerCookie,
      body: { items: [{ productId: 'product-test', quantity: 1 }], receivedCents: 1000 },
    });
    assert.equal(result.response.status, 201);
    assert.equal(result.body.totalCents, 1000);
    assert.equal(result.body.soldBy, sellerId);
    assert.equal(result.body.items[0].unitPriceCents, 1000);

    const stored = await request('/api/data/products/product-test', { cookie: adminCookie });
    assert.equal(stored.body.stock, 2);
    assert.equal(stored.body.costCents, 500);
  });

  it('permite al vendedor fiar y registrar abonos sin administrar productos', async () => {
    const customer = {
      id: 'customer-test',
      name: 'Cliente',
      image: '',
      phone: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await request(`/api/data/customers/${customer.id}`, {
      method: 'PUT',
      cookie: sellerCookie,
      body: customer,
    });
    assert.equal(created.response.status, 201);

    const creditSale = await request('/api/pos/sales', {
      method: 'POST',
      cookie: sellerCookie,
      body: {
        items: [{ productId: 'product-test', quantity: 1 }],
        paymentMethod: 'credit',
        customerId: customer.id,
      },
    });
    assert.equal(creditSale.response.status, 201);
    assert.equal(creditSale.body.soldBy, sellerId);

    const payment = await request('/api/pos/payments', {
      method: 'POST',
      cookie: sellerCookie,
      body: { customerId: customer.id, amountCents: creditSale.body.totalCents },
    });
    assert.equal(payment.response.status, 201);
    assert.equal(payment.body.payment.receivedBy, sellerId);

    const backups = await readdir(path.join(directory, 'App-inventario', 'backups'));
    assert.ok(backups.some((name) => /^inventario-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name)));
  });

  it('conserva el inventario después de reiniciar el servidor', async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    server = startServer(serverOptions);
    await once(server, 'listening');
    origin = `http://127.0.0.1:${server.address().port}`;

    const unauthenticated = await request('/api/data/products/product-test');
    assert.equal(unauthenticated.response.status, 401);

    const login = await post('/api/auth/login', {
      username: 'admin-test',
      password: 'clave-segura-admin',
    });
    adminCookie = login.cookie;
    const product = await request('/api/data/products/product-test', { cookie: adminCookie });
    assert.equal(product.body.stock, 1);
  });

  it('responde errores con mensajes claros, sin detalles técnicos', async () => {
    const noSession = await request('/api/data/products');
    assert.equal(noSession.response.status, 401);
    assert.match(noSession.body.message, /sesión terminó/);

    for (const body of [null, 42, ['lista']]) {
      const invalid = await request('/api/pos/sales', { method: 'POST', body, cookie: adminCookie });
      assert.equal(invalid.response.status, 400, JSON.stringify(body));
      assert.match(invalid.body.message, /no son válidos/);
    }

    const sale = await request('/api/pos/sales', {
      method: 'POST',
      cookie: adminCookie,
      body: { items: [{ productId: 'product-test', quantity: 999 }] },
    });
    assert.equal(sale.response.status, 400);
    assert.equal(sale.body.name, 'InsufficientStockError');
    assert.doesNotMatch(sale.body.message, /Error|undefined|\bat\b/);
  });

  it('solo el administrador descarga la copia de seguridad, y es una base válida', async () => {
    const seller = await fetch(`${origin}/api/backup/download`, { headers: { Cookie: sellerCookie } });
    assert.equal(seller.status, 403);

    const admin = await fetch(`${origin}/api/backup/download`, { headers: { Cookie: adminCookie } });
    assert.equal(admin.status, 200);
    assert.match(admin.headers.get('content-disposition'), /inventario-copia-\d{4}-\d{2}-\d{2}\.sqlite/);
    const header = Buffer.from(await admin.arrayBuffer()).subarray(0, 15).toString();
    assert.equal(header, 'SQLite format 3');
  });

  it('nadie puede cerrar la aplicación sin la llave de control', async () => {
    const result = await request('/api/system/shutdown', { method: 'POST', cookie: adminCookie, body: {} });
    assert.equal(result.response.status, 403);
  });

  async function post(url, body, cookie) {
    const result = await request(url, { method: 'POST', body, cookie });
    assert.equal(result.response.status < 400, true, result.body.message);
    return { ...result, cookie: result.response.headers.get('set-cookie')?.split(';')[0] ?? cookie };
  }

  async function request(url, { method = 'GET', body, cookie } = {}) {
    const response = await fetch(`${origin}${url}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { response, body: await response.json() };
  }
});
