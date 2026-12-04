/**
 * Textos de la capa de infraestructura (cliente de la API local).
 * Se usan solo cuando el servidor no envía su propio mensaje.
 */
import { createTranslator } from '../shared/strings.js';

export const infrastructureText = createTranslator({
  connection: 'La aplicación no está abierta. Ábrela con el ícono «Inventario y Caja» del escritorio y vuelve a intentar.',
  invalidResponse: 'La aplicación respondió algo inesperado. Recarga la página e intenta de nuevo.',
  status: {
    badRequest: 'Los datos enviados no son válidos. Revisa la información e intenta de nuevo.',
    unauthorized: 'Tu sesión terminó. Vuelve a iniciar sesión.',
    forbidden: 'Tu cuenta no tiene permiso para hacer esto.',
    notFound: 'Lo que buscas ya no existe. Recarga la página.',
    conflict: 'Ese dato choca con otro que ya existe. Revisa la información.',
    tooLarge: 'Los datos son demasiado grandes (por ejemplo, una foto muy pesada).',
    tooManyRequests: 'Demasiados intentos seguidos. Espera un minuto.',
    serverError: 'La aplicación tuvo un problema inesperado. Intenta de nuevo; si sigue pasando, cierra y abre la aplicación.',
    unknown: 'No se pudo completar la acción. Intenta de nuevo.',
  },
}, { name: 'infraestructura' });
