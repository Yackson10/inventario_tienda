import { DomainError } from '../../../domain/errors.js';
import { ApiError } from '../../../infrastructure/errors.js';
import { t } from '../strings/index.js';

/**
 * ¿Es un error esperado, con un mensaje pensado para el usuario?
 * (validaciones, permisos, sesión vencida, sin conexión…)
 */
export const isUserFacing = (error) => error instanceof DomainError || error instanceof ApiError;

/**
 * Mensaje para mostrar al usuario. Si el error es inesperado (un fallo del
 * programa), el detalle técnico va a la consola y se muestra `fallback`.
 * @param {unknown} error
 * @param {string} [fallback]
 */
export function userMessage(error, fallback = t('common.errors.unexpected')) {
  if (isUserFacing(error)) return error.message;
  console.error(error);
  return fallback;
}
