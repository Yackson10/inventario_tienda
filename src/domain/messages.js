/**
 * Textos del dominio y de los casos de uso: errores de validación y
 * valores que se guardan en la base de datos.
 *
 * Esta capa no conoce la interfaz, por eso tiene su propio diccionario.
 */
import { createTranslator } from '../shared/strings.js';

export const domainText = createTranslator({
  product: {
    stockLabel: 'El stock',
    priceLabel: 'El precio',
    costLabel: 'El costo',
    minStockLabel: 'El stock mínimo',
    nonNegativeInteger: '{label} debe ser un número válido mayor o igual a 0.',
    invalidSku: 'El código debe tener entre 2 y 32 caracteres: letras, números o guiones.',
    imageOrName: 'Elige un dibujo, toma una foto o di el nombre.',
    nameTooLong: 'El nombre admite máximo {max} caracteres.',
    categoryTooLong: 'La categoría admite máximo {max} caracteres.',
    insufficientStock: 'Stock insuficiente: hay {stock} unidades y se intentaron retirar {requested}.',
    notFound: 'El producto no existe o fue eliminado.',
    duplicateSku: 'Ya existe un producto con el código {sku}.',
    noCategory: 'Sin categoría',
  },
  customer: {
    imageOrName: 'Elige un dibujo, toma una foto o escribe el nombre del cliente.',
    nameTooLong: 'El nombre admite máximo {max} caracteres.',
    invalidPhone: 'El teléfono solo puede tener números, espacios, + o -.',
    notFound: 'El cliente no existe.',
    cannotDeleteWithDebt: 'No se puede borrar un cliente que todavía debe.',
  },
  shared: {
    photoTooLarge: 'La foto es demasiado grande. Toma otra.',
  },
  movement: {
    invalidType: 'El tipo de movimiento no es válido.',
    invalidQuantity: 'La cantidad debe ser un número entero mayor que 0.',
    reasonTooLong: 'El motivo admite máximo {max} caracteres.',
  },
  payment: {
    notPositive: 'El abono debe ser mayor que 0.',
    exceedsDebt: 'El abono es mayor que lo que debe el cliente.',
  },
  sale: {
    noItems: 'La venta no tiene productos.',
    invalidPaymentMethod: 'La forma de pago no es válida.',
    missingCustomer: 'Elige a quién se le fía.',
    invalidReceived: 'El dinero recibido no es válido.',
    notEnoughMoney: 'Falta dinero para completar la venta.',
    unknownItem: 'Hay un producto sin identificar en la venta.',
    invalidQuantity: 'La cantidad vendida debe ser mayor que 0.',
    invalidPrice: 'El precio de un producto no es válido.',
    invalidCost: 'El costo de un producto no es válido.',
    productGone: 'Un producto de la venta ya no existe.',
  },
  period: {
    unknownKind: 'Tipo de período desconocido: {kind}',
  },
}, { name: 'dominio' });

/**
 * Motivos de movimiento que se GUARDAN en la base de datos.
 * No son textos de pantalla: cambiarlos rompe la identificación de los
 * movimientos ya registrados (ventas, ventas fiadas, stock inicial).
 */
export const MovementReason = Object.freeze({
  SALE: 'Venta',
  CREDIT_SALE: 'Venta fiada',
  INITIAL_STOCK: 'Stock inicial',
});
