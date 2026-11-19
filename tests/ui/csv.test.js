import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toCsv } from '../../src/ui/admin/lib/csv.js';

describe('toCsv', () => {
  it('usa ";" como separador y CRLF entre filas', () => {
    assert.equal(toCsv([['a', 1], ['b', 2]]), 'a;1\r\nb;2');
  });

  it('entrecomilla celdas con separadores, comillas o saltos de línea', () => {
    assert.equal(toCsv([['Café; molido', 'dice "hola"']]), '"Café; molido";"dice ""hola"""');
  });

  it('neutraliza textos que Excel ejecutaría como fórmula', () => {
    assert.equal(toCsv([['=HYPERLINK("x")', '+1', '@cmd']]), '"\'=HYPERLINK(""x"")";\'+1;\'@cmd');
  });

  it('no altera números negativos', () => {
    assert.equal(toCsv([[-500]]), '-500');
  });
});
