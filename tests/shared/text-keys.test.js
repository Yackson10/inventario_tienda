/**
 * Verifica que cada clave de texto usada en el código exista en su diccionario.
 * Así, un error de escritura en una clave falla aquí y no en la caja.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { serverText } from '../../server/messages.js';
import { domainText } from '../../src/domain/messages.js';
import { BUCKET_UNIT, PeriodKind } from '../../src/domain/period.js';
import { infrastructureText } from '../../src/infrastructure/messages.js';
import { t as uiText } from '../../src/ui/shared/strings/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Qué diccionario usa cada carpeta. */
const LAYERS = [
  { name: 'servidor', dir: 'server', translator: serverText },
  { name: 'dominio', dir: 'src/domain', translator: domainText },
  { name: 'aplicación', dir: 'src/application', translator: domainText },
  { name: 'infraestructura', dir: 'src/infrastructure', translator: infrastructureText },
  { name: 'interfaz', dir: 'src/ui', translator: uiText },
];

function sourceFiles(dir) {
  return readdirSync(path.join(ROOT, dir), { recursive: true })
    .filter((file) => file.endsWith('.js') && !file.includes('strings') && !file.endsWith('messages.js'))
    .map((file) => path.join(dir, file));
}

/**
 * Claves usadas en un archivo:
 * - cualquier texto entre comillas simples con forma de clave de un grupo
 *   del diccionario ('voice.sell.added'), incluso dentro de un ternario;
 * - y cualquier clave pasada directamente a t('...').
 */
function usedKeys(source, translator) {
  const groups = new Set(translator.keys().map((key) => key.split('.')[0]));
  const dotted = [...source.matchAll(/'([a-zA-Z]+(?:\.[a-zA-Z]+)+)'/g)]
    .map((match) => match[1])
    .filter((key) => groups.has(key.split('.')[0]));
  const direct = [...source.matchAll(/\bt\(\s*'([\w.]+)'/g)].map((match) => match[1]);
  return [...new Set([...dotted, ...direct])];
}

describe('claves de texto', () => {
  for (const { name, dir, translator } of LAYERS) {
    it(`todas las claves usadas en ${name} existen`, () => {
      const missing = [];
      for (const file of sourceFiles(dir)) {
        const source = readFileSync(path.join(ROOT, file), 'utf8');
        for (const key of usedKeys(source, translator)) {
          if (!translator.has(key)) missing.push(`${file}: ${key}`);
        }
      }
      assert.deepEqual(missing, []);
    });
  }

  it('las claves que se arman con el período existen para cada tipo', () => {
    for (const kind of Object.values(PeriodKind)) {
      for (const group of ['previous', 'noPrevious', 'fileKind']) {
        assert.ok(uiText.has(`admin.reports.${group}.${kind}`), `${group}.${kind}`);
      }
      assert.ok(uiText.has(`admin.reports.bucketUnit.${BUCKET_UNIT[kind]}`), BUCKET_UNIT[kind]);
    }
  });

  it('los textos con valores no dejan marcadores sin reemplazar', () => {
    assert.equal(uiText('voice.sell.added', { name: 'Arroz', total: '2000 pesos' }), 'Arroz. Total 2000 pesos');
    assert.equal(uiText('voice.sell.found', { count: 0, query: 'pan' }), 'No encontré pan');
    assert.equal(uiText('admin.count.sales', { count: 1, formatted: '1' }), '1 venta');
    assert.equal(uiText('admin.count.sales', { count: 1200, formatted: '1.200' }), '1.200 ventas');
    assert.equal(serverText('users.shortPassword', { min: 12 }), 'La contraseña debe tener al menos 12 caracteres.');
  });
});
