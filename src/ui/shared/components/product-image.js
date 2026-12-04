import { h } from '../lib/dom.js';
import { isPhoto } from '../lib/image.js';
import { t } from '../strings/index.js';

const FALLBACK_EMOJI = '📦';

/**
 * Representación visual de un producto: foto o dibujo (emoji).
 * Es el principal medio de identificación para quien no lee.
 * @param {{ image?: string, name?: string }} product
 * @param {string} [className]
 */
export function productImage(product, className = '') {
  const image = product?.image || FALLBACK_EMOJI;
  const classes = `product-image ${className}`.trim();

  if (isPhoto(image)) {
    return h('span', { className: `${classes} product-image--photo` }, [
      h('img', { src: image, alt: product.name || '', loading: 'lazy', decoding: 'async' }),
    ]);
  }
  return h('span', { className: classes, role: 'img', 'aria-label': product?.name || t('common.fallback.product'), text: image });
}
