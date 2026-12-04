/**
 * Frases que la caja DICE en voz alta (para quien no lee).
 * Los montos llegan ya convertidos a palabras con `spokenMoney()`.
 */
export default {
  money: '{amount} pesos',
  units: ({ count }) => (count === 1 ? 'una unidad' : `${count} unidades`),
  thisProduct: 'este producto',
  thisCustomer: 'este cliente',
  total: 'Total {total}',
  cleared: 'Borrado',
  noMoney: 'No has puesto dinero',
  soundOn: 'Sonido encendido',
  todaySales: 'Hoy vendiste {amount}',
  errors: {
    generic: 'Algo salió mal. Intenta otra vez.',
    photo: 'No se pudo usar la foto. Intenta otra vez.',
    microphone: 'No puedo usar el micrófono. Busca escribiendo.',
  },
  sell: {
    noProducts: 'No hay productos para vender.',
    intro: 'Toca lo que vas a vender.',
    carrying: 'Llevas {total}.',
    productLabel: '{name}, {price}',
    added: '{name}. Total {total}',
    outOfStock: 'No hay más {name}',
    allProducts: 'Todos los productos',
    notHeard: 'No te escuché. Toca el micrófono y di el producto.',
    found: ({ count, query }) => {
      if (count === 0) return `No encontré ${query}`;
      if (count === 1) return 'Encontré uno. Tócalo para venderlo.';
      return `Encontré ${count}.`;
    },
    cleared: 'Venta borrada',
    removeOne: 'Quitar un {name}',
    addOne: 'Agregar un {name}',
    removed: 'Quitado {name}. Total {total}',
    remaining: '{count}. Total {total}',
  },
  checkout: {
    intro: 'Cobrar {total}. Toca los billetes que te dieron, el chulo verde si pagaron exacto, o el cuaderno para fiar.',
    change: 'Recibí {received}. Vueltas {change}',
    missing: 'Recibí {received}. Faltan {missing}',
    done: 'Venta lista',
    doneWithChange: 'Venta lista. Entrega de vueltas {change}',
  },
  credit: {
    noCustomers: 'No hay clientes. Toca el más para crear uno.',
    intro: 'Fiar {total}. ¿A quién? Toca el cliente.',
    selected: ({ who, debt }) => (debt
      ? `${who}. Ya debe ${debt}. Toca el chulo para fiar.`
      : `${who}. Toca el chulo para fiar.`),
    done: 'Fiado a {who}. Ahora debe {balance}.',
  },
  customer: {
    owes: '{who}, debe {balance}',
    noDebt: '{who}, no debe nada',
  },
  customerForm: {
    intro: 'Cliente nuevo. Toma una foto o elige un dibujo.',
    photoReady: 'Foto lista. Toca el chulo para guardar.',
  },
  debtors: {
    none: 'Nadie debe nada.',
    intro: 'Te deben {total}. Toca un cliente para abonar.',
  },
  account: {
    noDebt: '{who} no debe nada.',
    intro: '{who} debe {balance}. Toca los billetes que te da para abonar.',
    balance: 'Debe {balance}',
    partial: 'Abona {received}. Queda debiendo {remaining}',
    exact: 'Paga todo: {received}',
    overpaid: 'Paga todo. Vueltas {change}',
    paid: '{who} pagó todo. Ya no debe nada.',
    paidWithChange: '{who} pagó todo. Entrega de vueltas {change}',
    paymentDone: 'Abono listo. {who} queda debiendo {balance}',
    historyCredit: 'Fiado de {amount}, {when}',
    historyPayment: 'Abono de {amount}, {when}',
  },
};
