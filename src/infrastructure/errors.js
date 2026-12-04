/**
 * Errores al hablar con la API local. Siempre traen un mensaje para el
 * usuario (qué pasó y qué hacer), nunca un código HTTP suelto.
 */
export class ApiError extends Error {
  /**
   * @param {string} message Mensaje legible para el usuario.
   * @param {{ status?: number, field?: string | null, cause?: unknown }} [options]
   */
  constructor(message, { status = 0, field = null, cause } = {}) {
    super(message, { cause });
    this.name = new.target.name;
    this.status = status;
    this.field = field;
  }
}

/** El servidor no responde: la ventana de la aplicación está cerrada o se detuvo. */
export class ConnectionError extends ApiError {}

/** La sesión terminó (por tiempo o porque el servidor se reinició). */
export class SessionExpiredError extends ApiError {}
