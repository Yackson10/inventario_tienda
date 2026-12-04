import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { capitalize, createTranslator, interpolate, normalizeText, plural } from '../../src/shared/strings.js';

describe('utilidades de texto', () => {
  it('interpolate reemplaza marcadores y deja visibles los que faltan', () => {
    assert.equal(interpolate('Debe {amount}', { amount: '$ 5.000' }), 'Debe $ 5.000');
    assert.equal(interpolate('{a} y {b}', { a: 1 }), '1 y {b}');
    assert.equal(interpolate('Total {n}', { n: 0 }), 'Total 0');
  });

  it('createTranslator busca claves anidadas, interpola y admite funciones', () => {
    const t = createTranslator({
      saludo: 'Hola {nombre}',
      grupo: { cuenta: ({ count }) => plural(count, 'una venta', `${count} ventas`) },
    });
    assert.equal(t('saludo', { nombre: 'Ana' }), 'Hola Ana');
    assert.equal(t('grupo.cuenta', { count: 1 }), 'una venta');
    assert.equal(t('grupo.cuenta', { count: 3 }), '3 ventas');
    assert.deepEqual(t.keys(), ['saludo', 'grupo.cuenta']);
  });

  it('una clave inexistente devuelve la clave (sin romper la pantalla)', (context) => {
    const warn = context.mock.method(console, 'warn', () => {});
    const t = createTranslator({ grupo: { texto: 'x' } });
    assert.equal(t('grupo.nada'), 'grupo.nada');
    assert.equal(t('grupo'), 'grupo', 'un grupo no es un texto');
    assert.equal(t('toString'), 'toString', 'no lee propiedades heredadas');
    assert.equal(warn.mock.callCount(), 3);
    assert.equal(t.has('grupo.texto'), true);
    assert.equal(t.has('grupo'), false);
  });

  it('los diccionarios quedan congelados', () => {
    const dictionary = { a: { b: 'c' } };
    createTranslator(dictionary);
    assert.throws(() => { dictionary.a.b = 'd'; }, TypeError);
  });

  it('normalizeText, capitalize y plural', () => {
    assert.equal(normalizeText('  Café MOLIDO '), 'cafe molido');
    assert.equal(capitalize('lunes 3'), 'Lunes 3');
    assert.equal(plural(1, 'cliente', 'clientes'), 'cliente');
    assert.equal(plural(0, 'cliente', 'clientes'), 'clientes');
  });
});
