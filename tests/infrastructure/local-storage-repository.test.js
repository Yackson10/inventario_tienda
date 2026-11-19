import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { LocalStorageRepository } from '../../src/infrastructure/local-storage-repository.js';

/** Implementación mínima de la interfaz Storage para pruebas. */
class FakeStorage {
  #data = new Map();
  getItem(key) { return this.#data.has(key) ? this.#data.get(key) : null; }
  setItem(key, value) { this.#data.set(key, String(value)); }
}

describe('LocalStorageRepository', () => {
  let storage;
  let repository;

  beforeEach(() => {
    storage = new FakeStorage();
    repository = new LocalStorageRepository('test', storage);
  });

  it('guarda, lee y elimina entidades', async () => {
    await repository.save({ id: 'a', value: 1 });
    await repository.save({ id: 'b', value: 2 });

    assert.deepEqual(await repository.findById('a'), { id: 'a', value: 1 });
    assert.equal((await repository.findAll()).length, 2);

    assert.equal(await repository.delete('a'), true);
    assert.equal(await repository.delete('a'), false);
    assert.equal(await repository.findById('a'), null);
  });

  it('persiste entre instancias', async () => {
    await repository.save({ id: 'a', value: 1 });
    const other = new LocalStorageRepository('test', storage);
    assert.deepEqual(await other.findAll(), [{ id: 'a', value: 1 }]);
  });

  it('tolera datos corruptos devolviendo una colección vacía', async () => {
    storage.setItem('test', '{no es json');
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      assert.deepEqual(await repository.findAll(), []);
    } finally {
      console.warn = originalWarn;
    }
  });
});
