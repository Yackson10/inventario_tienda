/**
 * Errores de dominio. Todos extienden DomainError para que la capa de UI
 * pueda distinguir errores esperados (mostrar al usuario) de fallos inesperados.
 */
export class DomainError extends Error {
  /**
   * @param {string} message Mensaje legible para el usuario.
   * @param {{ field?: string }} [options] Campo asociado al error, si aplica.
   */
  constructor(message, { field } = {}) {
    super(message);
    this.name = new.target.name;
    this.field = field ?? null;
  }
}

export class ValidationError extends DomainError {}

export class NotFoundError extends DomainError {}

export class ConflictError extends DomainError {}

export class InsufficientStockError extends DomainError {}
