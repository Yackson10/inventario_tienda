/** Punto de entrada de la caja (index.html). */
import { createServices } from './composition.js';
import { SalesApp } from './ui/sales/sales-app.js';
import { requireUser } from './ui/shared/auth-session.js';

const user = await requireUser();
if (user) {
  const { sales, credit } = createServices();
  new SalesApp({ sales, credit }).start();
}
