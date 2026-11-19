/**
 * Dibujos para identificar clientes sin leer: personas y símbolos variados,
 * para que cada cliente tenga uno distinto y fácil de recordar.
 * Solo Unicode ≤ 12 (se ven bien en Windows 10 y Android antiguos).
 */
export const AVATAR_CATALOG = Object.freeze([
  ['👩', 'Señora'], ['👨', 'Señor'], ['👵', 'Abuela'], ['👴', 'Abuelo'],
  ['👧', 'Niña'], ['👦', 'Niño'], ['🧔', 'Señor con barba'], ['👱', 'Persona rubia'],
  ['🧕', 'Señora con pañuelo'], ['👷', 'Obrero'], ['👮', 'Policía'], ['🤠', 'Vaquero'],
  ['🐶', 'Perro'], ['🐱', 'Gato'], ['🦁', 'León'], ['🐮', 'Vaca'],
  ['🐷', 'Cerdo'], ['🐸', 'Rana'], ['🐵', 'Mono'], ['🐔', 'Gallina'],
  ['🌻', 'Girasol'], ['🌹', 'Rosa'], ['⭐', 'Estrella'], ['⚽', 'Balón'],
  ['🚗', 'Carro'], ['🏍️', 'Moto'], ['🎸', 'Guitarra'], ['☂️', 'Sombrilla'],
].map(([emoji, name]) => Object.freeze({ emoji, name })));
