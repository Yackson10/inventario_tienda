import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { matchesProduct, matchesSpoken, matchesText, normalizeText } from '../../src/ui/shared/lib/search.js';

describe('búsqueda', () => {
  it('normaliza tildes y mayúsculas', () => {
    assert.equal(normalizeText('  Café MOLIDO '), 'cafe molido');
  });

  it('texto: encuentra por parte del nombre, sin importar tildes', () => {
    assert.equal(matchesText('Café molido', 'cafe'), true);
    assert.equal(matchesText('Arroz', 'arr'), true);
    assert.equal(matchesText('Arroz', 'leche'), false);
    assert.equal(matchesText('Arroz', ''), true);
  });

  it('encuentra productos por SKU escaneado, sin importar mayúsculas', () => {
    const product = { name: 'Café molido', sku: '7501234567890' };
    assert.equal(matchesProduct(product, '7501234567890'), true);
    assert.equal(matchesProduct(product, 'cafe'), true);
    assert.equal(matchesProduct(product, '7500000000000'), false);
  });

  it('voz: entiende frases y plurales', () => {
    assert.equal(matchesSpoken('Arroz', 'dame un arroz'), true);
    assert.equal(matchesSpoken('Galletas de soda', 'galleta'), true);
    assert.equal(matchesSpoken('Huevos', 'huevo por favor'), true);
    assert.equal(matchesSpoken('Arroz', 'leche'), false);
    assert.equal(matchesSpoken('Arroz', 'un'), false);
  });
});
