/**
 * Raíz de composición compartida: el único lugar donde se eligen las
 * implementaciones concretas. La caja y la administración usan los mismos
 * servicios sobre los mismos datos.
 *
 * La caja y la administración usan la API local sobre SQLite.
 */
import { CreditService } from './application/credit-service.js';
import { InventoryService } from './application/inventory-service.js';
import { ReportService } from './application/report-service.js';
import { SalesService } from './application/sales-service.js';
import { ApiRepository } from './infrastructure/api-repository.js';

export function createServices() {
  const repositories = {
    productRepository: new ApiRepository('products'),
    movementRepository: new ApiRepository('movements'),
    saleRepository: new ApiRepository('sales'),
    customerRepository: new ApiRepository('customers'),
    paymentRepository: new ApiRepository('payments'),
  };

  return {
    inventory: new InventoryService(repositories),
    sales: new SalesService({
      ...repositories,
      registerSaleCommand: (input) => repositories.saleRepository.registerSale(input),
    }),
    credit: new CreditService({
      ...repositories,
      registerPaymentCommand: (input) => repositories.paymentRepository.registerPayment(input),
    }),
    reports: new ReportService(repositories),
  };
}
