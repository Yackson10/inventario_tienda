/**
 * Billetes y monedas colombianos. Quien no lee los reconoce por el color
 * y el tamaño del número, así que cada uno tiene su clase de color en CSS
 * (styles/sales/components.css → .money--<valor>).
 */
export const DENOMINATIONS = Object.freeze([
  { pesos: 100_000, kind: 'bill' },
  { pesos: 50_000, kind: 'bill' },
  { pesos: 20_000, kind: 'bill' },
  { pesos: 10_000, kind: 'bill' },
  { pesos: 5_000, kind: 'bill' },
  { pesos: 2_000, kind: 'bill' },
  { pesos: 1_000, kind: 'coin' },
  { pesos: 500, kind: 'coin' },
  { pesos: 200, kind: 'coin' },
].map(Object.freeze));
