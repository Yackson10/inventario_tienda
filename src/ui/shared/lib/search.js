/**
 * Búsqueda tolerante: ignora mayúsculas y tildes ("cafe" encuentra "Café").
 */

const STOP_WORDS = new Set(['un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'me', 'dame', 'quiero', 'por', 'favor', 'y']);

/** "Café Molido" → "cafe molido" */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Búsqueda escrita: el nombre contiene lo escrito ("arr" → "Arroz").
 * @param {string} name
 * @param {string} query
 */
export function matchesText(name, query) {
  const term = normalizeText(query);
  return !term || normalizeText(name).includes(term);
}

/** Busca productos por nombre o SKU, útil para lectores que actúan como teclado. */
export function matchesProduct(product, query) {
  return matchesText(product.name, query) || matchesText(product.sku, query);
}

/**
 * Búsqueda hablada: basta con que una palabra dicha coincida con el inicio
 * de una palabra del nombre ("dame un arroz" → "Arroz", "galleta" → "Galletas de soda").
 * @param {string} name
 * @param {string} spoken
 */
export function matchesSpoken(name, spoken) {
  const words = normalizeText(spoken).split(/\s+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  if (words.length === 0) return false;
  const nameWords = normalizeText(name).split(/\s+/);
  return words.some((word) => nameWords.some((nameWord) => nameWord.startsWith(word) || word.startsWith(nameWord) && nameWord.length >= 3));
}
