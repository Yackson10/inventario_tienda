/**
 * Dibujos disponibles para identificar productos sin necesidad de leer.
 * Cada entrada incluye el nombre que se dice en voz alta al tocarla.
 *
 * Solo se usan emojis de Unicode 12 o anteriores: los más nuevos
 * (🫘 🫒 🪥...) aparecen como cuadros vacíos en Windows 10 y Android viejos.
 */
export const EMOJI_CATALOG = Object.freeze([
  ['🍚', 'Arroz'], ['🍲', 'Fríjoles'], ['🥚', 'Huevos'], ['🥛', 'Leche'],
  ['🧀', 'Queso'], ['🧈', 'Mantequilla'], ['🍞', 'Pan'], ['🍪', 'Galletas'],
  ['🍫', 'Chocolate'], ['🍬', 'Dulces'], ['🍝', 'Pasta'], ['🥫', 'Enlatado'],
  ['🛢️', 'Aceite'], ['🧂', 'Sal'], ['🍯', 'Panela'], ['🌽', 'Maíz'],
  ['🥔', 'Papa'], ['🧅', 'Cebolla'], ['🍅', 'Tomate'], ['🥕', 'Zanahoria'],
  ['🍌', 'Plátano'], ['🍎', 'Manzana'], ['🍊', 'Naranja'], ['🥑', 'Aguacate'],
  ['🍗', 'Pollo'], ['🥩', 'Carne'], ['🐟', 'Pescado'], ['🌭', 'Salchicha'],
  ['🥤', 'Gaseosa'], ['🧃', 'Jugo'], ['☕', 'Café'], ['🍵', 'Té'],
  ['🍺', 'Cerveza'], ['🍷', 'Vino'], ['💧', 'Agua'], ['🧊', 'Hielo'],
  ['🧼', 'Jabón'], ['🧻', 'Papel higiénico'], ['🧽', 'Esponja'], ['🦷', 'Crema dental'],
  ['🧴', 'Champú'], ['🕯️', 'Velas'], ['🔋', 'Pilas'], ['💡', 'Bombillo'],
  ['💊', 'Medicamento'], ['🍼', 'Tetero'], ['🧹', 'Escoba'], ['📦', 'Otro'],
].map(([emoji, name]) => Object.freeze({ emoji, name })));
