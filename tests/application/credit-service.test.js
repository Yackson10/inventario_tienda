import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { CreditService } from '../../src/application/credit-service.js';
import { InventoryService } from '../../src/application/inventory-service.js';
import { CREDIT_SALE_MOVEMENT_REASON, SalesService } from '../../src/application/sales-service.js';
import { ConflictError, NotFoundError, ValidationError } from '../../src/domain/errors.js';
import { PaymentMethod } from '../../src/domain/sale.js';
import { InMemoryRepository } from '../../src/infrastructure/in-memory-repository.js';

function createServices() {
  let sequence = 0;
  let tick = 0;
  const deps = {
    productRepository: new InMemoryRepository(),
    movementRepository: new InMemoryRepository(),
    saleRepository: new InMemoryRepository(),
    customerRepository: new InMemoryRepository(),
    paymentRepository: new InMemoryRepository(),
    clock: () => new Date(Date.UTC(2026, 0, 1, 12, 0, tick++)).toISOString(),
    idGenerator: () => `id-${++sequence}`,
  };
  return {
    inventory: new InventoryService(deps),
    sales: new SalesService(deps),
    credit: new CreditService(deps),
  };
}

describe('Fiados', () => {
  let inventory;
  let sales;
  let credit;
  let coffee;
  let maria;

  beforeEach(async () => {
    ({ inventory, sales, credit } = createServices());
    coffee = await inventory.addProduct({ image: '☕', name: 'Café', priceCents: 850_000, costCents: 500_000, stock: 10 });
    maria = await credit.addCustomer({ image: '👩', name: 'María' });
  });

  const sellOnCredit = (quantity, customerId = maria.id) => sales.registerSale({
    items: [{ productId: coffee.id, quantity }],
    paymentMethod: PaymentMethod.CREDIT,
    customerId,
  });

  it('una venta fiada descuenta stock y crea deuda', async () => {
    const sale = await sellOnCredit(2);

    assert.equal(sale.paymentMethod, PaymentMethod.CREDIT);
    assert.equal(sale.receivedCents, 0);
    assert.equal((await inventory.getProduct(coffee.id)).stock, 8);
    assert.equal((await credit.getAccount(maria.id)).customer.balanceCents, 1_700_000);

    const [movement] = await inventory.listMovements();
    assert.equal(movement.reason, CREDIT_SALE_MOVEMENT_REASON);
  });

  it('fiar exige un cliente existente', async () => {
    await assert.rejects(
      sales.registerSale({ items: [{ productId: coffee.id, quantity: 1 }], paymentMethod: PaymentMethod.CREDIT }),
      ValidationError,
    );
    await assert.rejects(sellOnCredit(1, 'nadie'), NotFoundError);
    assert.equal((await inventory.getProduct(coffee.id)).stock, 10);
  });

  it('los abonos reducen la deuda y no pueden superarla', async () => {
    await sellOnCredit(2);
    const { balanceCents } = await credit.registerPayment({ customerId: maria.id, amountCents: 700_000 });
    assert.equal(balanceCents, 1_000_000);

    await assert.rejects(
      credit.registerPayment({ customerId: maria.id, amountCents: 1_000_001 }),
      ValidationError,
    );
    await assert.rejects(credit.registerPayment({ customerId: maria.id, amountCents: 0 }), ValidationError);
  });

  it('el estado de cuenta muestra fiados y abonos, el más reciente primero', async () => {
    await sellOnCredit(1);
    await credit.registerPayment({ customerId: maria.id, amountCents: 50_000 });

    const { entries, customer } = await credit.getAccount(maria.id);
    assert.deepEqual(entries.map((e) => e.type), ['payment', 'credit']);
    assert.equal(customer.balanceCents, 800_000);
    assert.equal(customer.lastActivityAt, entries[0].createdAt);
  });

  it('lista deudores por deuda y calcula el total por cobrar', async () => {
    const pedro = await credit.addCustomer({ image: '👨', name: 'Pedro' });
    await credit.addCustomer({ image: '👵', name: 'Rosa' }); // no debe nada
    await sellOnCredit(1);
    await sellOnCredit(3, pedro.id);

    const debtors = await credit.listCustomers({ debtorsOnly: true });
    assert.deepEqual(debtors.map((c) => c.name), ['Pedro', 'María']);
    assert.equal((await credit.listCustomers()).length, 3);
    assert.deepEqual(await credit.getTotals(), { outstandingCents: 4 * 850_000, debtorsCount: 2 });
  });

  it('las ventas de contado no generan deuda', async () => {
    await sales.registerSale({ items: [{ productId: coffee.id, quantity: 1 }] });
    assert.equal((await credit.getTotals()).outstandingCents, 0);
  });

  it('no deja borrar un cliente que debe', async () => {
    await sellOnCredit(1);
    await assert.rejects(credit.removeCustomer(maria.id), ConflictError);

    await credit.registerPayment({ customerId: maria.id, amountCents: 850_000 });
    await credit.removeCustomer(maria.id);
    await assert.rejects(credit.getCustomer(maria.id), NotFoundError);
  });

  it('un cliente necesita imagen o nombre', async () => {
    await assert.rejects(credit.addCustomer({ name: '  ' }), ValidationError);
    const onlyImage = await credit.addCustomer({ image: '🐶' });
    assert.equal(onlyImage.name, '');
  });
});
