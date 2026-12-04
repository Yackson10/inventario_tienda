import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { applyQuery } from '../../src/infrastructure/query.js';
import { Store } from '../../server/store.js';

describe('base de datos SQLite', () => {
  let directory;
  let file;
  let store;
  const sales = [];

  before(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'inventario-store-'));
    file = path.join(directory, 'inventario.sqlite');
    store = new Store(file);
    const repository = store.repository('sales');
    for (let day = 1; day <= 60; day += 1) {
      for (let n = 0; n < 5; n += 1) {
        const sale = {
          id: `s-${day}-${n}`,
          totalCents: 1000 * (n + 1),
          paymentMethod: n === 0 ? 'credit' : 'cash',
          customerId: n === 0 ? `c-${day % 3}` : null,
          createdAt: new Date(Date.UTC(2026, 0, day, 12, n)).toISOString(),
        };
        sales.push(sale);
        await repository.save(sale);
      }
    }
  });

  after(async () => {
    store.close();
    await rm(directory, { recursive: true, force: true });
  });

  it('find() en SQL devuelve lo mismo que la versión en memoria', async () => {
    const repository = store.repository('sales');
    const queries = [
      {},
      { from: '2026-01-10T00:00:00.000Z', to: '2026-01-20T00:00:00.000Z' },
      { where: { paymentMethod: 'credit' } },
      { where: { paymentMethod: 'credit', customerId: 'c-1' } },
      { from: '2026-02-01T00:00:00.000Z', limit: 7 },
    ];
    for (const query of queries) {
      const ids = (items) => items.map((sale) => sale.id);
      assert.deepEqual(ids(await repository.find(query)), ids(applyQuery(sales, query)), JSON.stringify(query));
    }
  });

  it('rechaza campos de consulta desconocidos', async () => {
    await assert.rejects(store.repository('sales').find({ where: { 'x) OR 1=1 --': 'a' } }));
  });

  it('el resumen del día se calcula en SQL', () => {
    const since = '2026-03-01T00:00:00.000Z';
    const expected = sales.filter((sale) => sale.createdAt >= since);
    assert.deepEqual(store.salesSummarySince(since), {
      count: expected.length,
      totalCents: expected.reduce((sum, sale) => sum + sale.totalCents, 0),
    });
  });

  it('las consultas por fecha y por forma de pago usan índices (no recorren todo)', () => {
    const plan = (sql) => store.database.prepare(`EXPLAIN QUERY PLAN ${sql}`).all()
      .map((row) => row.detail).join(' | ');
    const byDate = plan("SELECT data FROM entities WHERE collection = 'sales' AND json_extract(data, '$.createdAt') >= '2026'");
    const byPayment = plan("SELECT data FROM entities WHERE collection = 'sales' AND json_extract(data, '$.paymentMethod') = 'credit'");
    assert.match(byDate, /entities_created_at/);
    assert.match(byPayment, /entities_payment_method/);
  });

  it('las sesiones sobreviven a un reinicio y se cierran al desactivar la cuenta', async () => {
    const user = await store.createUser({ username: 'vendedor', password: 'clave-segura-123', role: 'seller' });
    const { token } = await store.authenticate('vendedor', 'clave-segura-123');

    store.close();
    store = new Store(file);
    assert.equal(store.userForToken(token)?.id, user.id);

    await store.updateUser(user.id, { active: false });
    assert.equal(store.userForToken(token), null);
  });

  it('solo guarda el hash del token, no el token', async () => {
    await store.createUser({ username: 'otro', password: 'clave-segura-456', role: 'seller' });
    const { token } = await store.authenticate('otro', 'clave-segura-456');
    const stored = store.database.prepare('SELECT token_hash FROM sessions').all().map((row) => row.token_hash);
    assert.ok(!stored.includes(token));
  });
});
