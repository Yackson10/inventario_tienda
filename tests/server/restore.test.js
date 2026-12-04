import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, it } from 'node:test';
import { BackupManager } from '../../server/backup.js';
import { serverText } from '../../server/messages.js';
import { backupDirectory, databaseFile } from '../../server/paths.js';
import { findBackups, hasLocalData, inspectBackup, restoreBackup } from '../../server/restore.js';
import { Store } from '../../server/store.js';

describe('recuperar el inventario desde un respaldo', () => {
  let root;
  let oldPc;
  let newPc;

  before(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'inventario-restore-'));
    const oneDrive = path.join(root, 'OneDrive');
    // Dos "PC" que comparten la misma cuenta de OneDrive.
    oldPc = { LOCALAPPDATA: path.join(root, 'pc-viejo'), OneDrive: oneDrive, USERPROFILE: path.join(root, 'pc-viejo') };
    newPc = { LOCALAPPDATA: path.join(root, 'pc-nuevo'), OneDrive: oneDrive, USERPROFILE: path.join(root, 'pc-nuevo') };
    await mkdir(path.join(oldPc.LOCALAPPDATA, 'App-inventario'), { recursive: true });

    const store = new Store(databaseFile(oldPc));
    await store.createUser({ username: 'admin', password: 'clave-segura-admin', role: 'admin' });
    await store.repository('products').save({ id: 'p1', name: 'Arroz', stock: 7, createdAt: '2026-11-01T10:00:00.000Z' });
    await store.repository('sales').save({ id: 's1', totalCents: 300000, createdAt: '2026-12-01T15:30:00.000Z' });
    await new BackupManager(store, oldPc).snapshotNow();
    store.close();
  });

  after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('encuentra el respaldo de OneDrive y muestra qué contiene', async () => {
    const backups = await findBackups(newPc);
    assert.equal(backups.length, 1);
    assert.equal(backups[0].source, 'OneDrive');
    assert.deepEqual(inspectBackup(backups[0].file), {
      products: 1, sales: 1, customers: 0, users: 1, lastSaleAt: '2026-12-01T15:30:00.000Z',
    });
  });

  it('en un PC nuevo recupera productos, stock, ventas y cuentas', async () => {
    assert.equal(hasLocalData(newPc), false);
    const [backup] = await findBackups(newPc);
    const safetyCopy = await restoreBackup(backup.file, newPc);
    assert.equal(safetyCopy, null, 'no había datos que respaldar');

    assert.equal(hasLocalData(newPc), true);
    const store = new Store(databaseFile(newPc));
    assert.equal((await store.repository('products').findById('p1')).stock, 7);
    assert.ok(await store.authenticate('admin', 'clave-segura-admin'));
    store.close();
  });

  it('antes de reemplazar datos existentes guarda una copia de ellos', async () => {
    const [backup] = await findBackups(newPc);
    const safetyCopy = await restoreBackup(backup.file, newPc);
    assert.match(path.basename(safetyCopy), /^inventario-antes-de-restaurar-/);
    const files = await readdir(path.dirname(databaseFile(newPc)));
    assert.ok(files.includes(path.basename(safetyCopy)));
  });

  it('rechaza archivos dañados o que no son respaldos, sin tocar los datos', async () => {
    const broken = path.join(root, 'dañado.sqlite');
    await writeFile(broken, 'esto no es una base de datos');
    assert.throws(() => inspectBackup(broken), /No se pudo leer|dañado/);
    await assert.rejects(restoreBackup(broken, newPc));

    const other = path.join(root, 'otra.sqlite');
    const otherDb = new DatabaseSync(other);
    otherDb.exec('CREATE TABLE x (y)');
    otherDb.close();
    assert.throws(() => inspectBackup(other), { message: serverText('restore.notABackup') });

    assert.equal(hasLocalData(newPc), true, 'los datos siguen ahí');
  });

  it('sin OneDrive no hay carpeta de respaldos', () => {
    assert.equal(backupDirectory({ LOCALAPPDATA: root }), null);
  });
});
