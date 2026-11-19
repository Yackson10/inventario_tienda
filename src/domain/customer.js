import { ValidationError } from './errors.js';

/**
 * @typedef {Object} Customer
 * @property {string} id
 * @property {string} name      Opcional si hay imagen.
 * @property {string} image     Emoji o foto (data URL): así lo reconoce quien no lee.
 * @property {string} phone     Opcional.
 * @property {string} createdAt
 * @property {string} updatedAt
 */

const MAX_NAME_LENGTH = 80;
const MAX_IMAGE_LENGTH = 300_000;
const PHONE_PATTERN = /^[0-9+\-\s()]{0,20}$/;

/**
 * @param {Object} input
 * @param {{ id: string, now: string }} context
 * @returns {Readonly<Customer>}
 */
export function createCustomer(input, { id, now }) {
  return buildCustomer({ id, ...normalize(input), createdAt: now, updatedAt: now });
}

/**
 * @param {Customer} customer
 * @param {Object} changes
 * @param {{ now: string }} context
 */
export function updateCustomer(customer, changes, { now }) {
  return buildCustomer({ ...customer, ...normalize({ ...customer, ...changes }), updatedAt: now });
}

function normalize(input) {
  return {
    name: String(input.name ?? '').trim(),
    image: String(input.image ?? '').trim(),
    phone: String(input.phone ?? '').trim(),
  };
}

function buildCustomer(customer) {
  if (!customer.name && !customer.image) {
    throw new ValidationError('Elige un dibujo, toma una foto o escribe el nombre del cliente.', { field: 'image' });
  }
  if (customer.name.length > MAX_NAME_LENGTH) {
    throw new ValidationError(`El nombre admite máximo ${MAX_NAME_LENGTH} caracteres.`, { field: 'name' });
  }
  if (customer.image.length > MAX_IMAGE_LENGTH) {
    throw new ValidationError('La foto es demasiado grande. Toma otra.', { field: 'image' });
  }
  if (!PHONE_PATTERN.test(customer.phone)) {
    throw new ValidationError('El teléfono solo puede tener números, espacios, + o -.', { field: 'phone' });
  }
  return Object.freeze(customer);
}
