import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PeriodKind, createPeriod, isWithin, shiftPeriod } from '../../src/domain/period.js';

// Miércoles 18 de noviembre de 2026, 15:30 (hora local).
const reference = new Date(2026, 10, 18, 15, 30);

describe('createPeriod', () => {
  it('día: de medianoche a medianoche, 24 tramos por hora', () => {
    const period = createPeriod(PeriodKind.DAY, reference);
    assert.deepEqual(period.start, new Date(2026, 10, 18));
    assert.deepEqual(period.end, new Date(2026, 10, 19));
    assert.equal(period.buckets.length, 24);
  });

  it('semana: empieza el lunes, 7 tramos', () => {
    const period = createPeriod(PeriodKind.WEEK, reference);
    assert.deepEqual(period.start, new Date(2026, 10, 16));
    assert.deepEqual(period.end, new Date(2026, 10, 23));
    assert.equal(period.buckets.length, 7);
  });

  it('semana: un domingo pertenece a la semana que empezó el lunes anterior', () => {
    const period = createPeriod(PeriodKind.WEEK, new Date(2026, 10, 22));
    assert.deepEqual(period.start, new Date(2026, 10, 16));
  });

  it('mes: un tramo por día del mes', () => {
    assert.equal(createPeriod(PeriodKind.MONTH, reference).buckets.length, 30);
    assert.equal(createPeriod(PeriodKind.MONTH, new Date(2028, 1, 10)).buckets.length, 29); // bisiesto
  });

  it('año: 12 tramos mensuales', () => {
    const period = createPeriod(PeriodKind.YEAR, reference);
    assert.deepEqual(period.start, new Date(2026, 0, 1));
    assert.deepEqual(period.end, new Date(2027, 0, 1));
    assert.equal(period.buckets.length, 12);
  });

  it('rechaza tipos desconocidos', () => {
    assert.throws(() => createPeriod('quincena', reference), TypeError);
  });
});

describe('shiftPeriod', () => {
  it('navega al período anterior y siguiente', () => {
    const month = createPeriod(PeriodKind.MONTH, reference);
    assert.deepEqual(shiftPeriod(month, -1).start, new Date(2026, 9, 1));
    assert.deepEqual(shiftPeriod(month, 2).start, new Date(2027, 0, 1));
  });
});

describe('isWithin', () => {
  it('incluye el inicio y excluye el fin', () => {
    const day = createPeriod(PeriodKind.DAY, reference);
    assert.equal(isWithin(day, new Date(2026, 10, 18)), true);
    assert.equal(isWithin(day, new Date(2026, 10, 19)), false);
  });
});
