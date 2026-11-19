import { DomainError } from '../../../domain/errors.js';

const UNEXPECTED_ERROR = 'Ocurrió un error inesperado. Intenta de nuevo.';

/** Limpia los mensajes de error de campo y el error general del formulario. */
export function clearFormErrors(form) {
  for (const slot of form.querySelectorAll('[data-error-for]')) slot.textContent = '';
  for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');

  const general = form.querySelector('[data-role="form-error"]');
  if (general) {
    general.textContent = '';
    general.hidden = true;
  }
}

/**
 * Muestra un error junto al campo que lo causó o, si no hay campo,
 * como error general del formulario.
 *
 * @param {HTMLFormElement} form
 * @param {unknown} error
 * @param {Record<string, string>} [fieldAliases] Mapea nombres del dominio a nombres del formulario.
 */
export function showFormError(form, error, fieldAliases = {}) {
  if (!(error instanceof DomainError)) {
    console.error(error);
    showGeneralError(form, UNEXPECTED_ERROR);
    return;
  }

  const fieldName = error.field && (fieldAliases[error.field] ?? error.field);
  const slot = fieldName && form.querySelector(`[data-error-for="${fieldName}"]`);
  const field = fieldName && form.elements.namedItem(fieldName);

  if (slot && field instanceof HTMLElement) {
    slot.textContent = error.message;
    field.setAttribute('aria-invalid', 'true');
    if (field.type !== 'hidden') field.focus();
    return;
  }

  showGeneralError(form, error.message);
}

function showGeneralError(form, message) {
  const general = form.querySelector('[data-role="form-error"]');
  if (!general) return;
  general.textContent = message;
  general.hidden = false;
}
