import { MovementType } from '../../domain/movement.js';
import { $ } from '../shared/lib/dom.js';
import { userMessage } from '../shared/lib/errors.js';
import { formatMoney, formatNumber } from '../shared/lib/format.js';
import { t } from '../shared/strings/index.js';
import { HashRouter } from '../shared/router.js';
import { AccountDialog } from './components/account-dialog.js';
import { ConfirmDialog } from './components/confirm-dialog.js';
import { CustomerDrawer } from './components/customer-drawer.js';
import { MovementDialog } from './components/movement-dialog.js';
import { PaymentDialog } from './components/payment-dialog.js';
import { ProductDrawer } from './components/product-drawer.js';
import { Toaster } from './components/toaster.js';
import { CreditView } from './views/credit-view.js';
import { DashboardView } from './views/dashboard-view.js';
import { MovementsView } from './views/movements-view.js';
import { ProductsView } from './views/products-view.js';
import { ReportsView } from './views/reports-view.js';
import { UsersView } from './views/users-view.js';
import { requestFile, requestJson } from '../../infrastructure/api-repository.js';
import { saveBlob } from '../shared/lib/download.js';

/**
 * @typedef {Object} AdminServices
 * @property {import('../../application/inventory-service.js').InventoryService} inventory
 * @property {import('../../application/sales-service.js').SalesService} sales
 * @property {import('../../application/credit-service.js').CreditService} credit
 * @property {import('../../application/report-service.js').ReportService} reports
 */

const Route = Object.freeze({
  DASHBOARD: 'panel',
  PRODUCTS: 'productos',
  CREDIT: 'fiados',
  MOVEMENTS: 'movimientos',
  REPORTS: 'reportes',
  USERS: 'usuarios',
});

/**
 * Administración del inventario (para quien sabe leer).
 * Conecta vistas, diálogos y casos de uso; coordina los refrescos.
 */
export class AdminApp {
  #services;
  #root;
  #views;
  #router;
  #toaster;
  #confirm;
  #productDrawer;
  #movementDialog;
  #customerDrawer;
  #paymentDialog;
  #accountDialog;

  /**
   * @param {AdminServices} services
   * @param {Document} [root]
   */
  constructor(services, root = document) {
    this.#services = services;
    this.#root = root;

    this.#toaster = new Toaster($('[data-component="toaster"]', root));
    this.#confirm = new ConfirmDialog($('[data-component="confirm-dialog"]', root));
    this.#productDrawer = new ProductDrawer($('[data-component="product-drawer"]', root), {
      onSave: (input, id) => this.#saveProduct(input, id),
    });
    this.#movementDialog = new MovementDialog($('[data-component="movement-dialog"]', root), {
      onSubmit: (input) => this.#registerMovement(input),
    });
    this.#customerDrawer = new CustomerDrawer($('[data-component="customer-drawer"]', root), {
      onSave: (input, id) => this.#saveCustomer(input, id),
    });
    this.#paymentDialog = new PaymentDialog($('[data-component="payment-dialog"]', root), {
      onSubmit: (input) => this.#registerPayment(input),
    });
    this.#accountDialog = new AccountDialog($('[data-component="account-dialog"]', root));

    this.#views = {
      [Route.DASHBOARD]: new DashboardView(this.#viewRoot(Route.DASHBOARD), services, {
        onRestock: (product) => this.#movementDialog.openFor(product, MovementType.IN),
      }),
      [Route.PRODUCTS]: new ProductsView(this.#viewRoot(Route.PRODUCTS), services, {
        onCreate: () => this.#openCreateProduct(),
        onEdit: (product) => this.#openEditProduct(product),
        onMove: (product) => this.#movementDialog.openFor(product),
        onDelete: (product) => this.#deleteProduct(product),
      }),
      [Route.CREDIT]: new CreditView(this.#viewRoot(Route.CREDIT), services, {
        onCreate: () => this.#customerDrawer.openForCreate(),
        onPay: (customer) => this.#paymentDialog.openFor(customer),
        onHistory: (customer) => this.#showAccount(customer),
        onEdit: (customer) => this.#customerDrawer.openForEdit(customer),
        onDelete: (customer) => this.#deleteCustomer(customer),
      }),
      [Route.MOVEMENTS]: new MovementsView(this.#viewRoot(Route.MOVEMENTS), services),
      [Route.REPORTS]: new ReportsView(this.#viewRoot(Route.REPORTS), services),
      [Route.USERS]: new UsersView(this.#viewRoot(Route.USERS)),
    };

    this.#router = new HashRouter(
      Object.values(Route).map((path) => ({ name: path, path })),
      { fallback: Route.DASHBOARD, onChange: ({ name }) => this.#showView(name) },
    );
  }

  start() {
    this.#bindGlobalEvents();
    this.#router.start();
    this.#refreshBackupStatus();
  }

  async #refreshBackupStatus() {
    const status = $('[data-role="backup-status"]', this.#root);
    try {
      const backup = await requestJson('/api/backup/status');
      status.textContent = t(!backup.configured ? 'admin.backup.notConfigured'
        : backup.error ? 'admin.backup.error'
          : backup.lastSuccess ? 'admin.backup.active' : 'admin.backup.pending');
      status.dataset.variant = !backup.configured || backup.error ? 'error' : 'success';
      status.title = backup.error || backup.directory || t('admin.backup.hint');
    } catch (error) {
      status.textContent = t('admin.backup.checkFailed', { message: userMessage(error) });
      status.dataset.variant = 'error';
    }
  }

  /** Copia completa de los datos, para guardarla en una USB (además del respaldo de OneDrive). */
  async #downloadBackup(button) {
    button.disabled = true;
    try {
      const { blob, filename } = await requestFile('/api/backup/download');
      saveBlob(filename, blob);
      this.#toaster.success(t('admin.backup.downloaded', { filename }));
    } catch (error) {
      this.#toaster.error(userMessage(error, t('admin.backup.downloadFailed')));
    } finally {
      button.disabled = false;
    }
  }

  // ── Navegación ───────────────────────────────────────────────────────────

  #viewRoot(route) {
    return $(`[data-view="${route}"]`, this.#root);
  }

  async #showView(route) {
    for (const name of Object.keys(this.#views)) {
      this.#viewRoot(name).hidden = name !== route;
    }
    for (const link of this.#root.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    const { title } = this.#views[route];
    $('[data-role="page-title"]', this.#root).textContent = title;
    this.#root.title = t('admin.pageTitle', { title });
    // Desde cualquier sección se puede volver; el panel es el inicio.
    $('[data-action="back"]', this.#root).hidden = route === Route.DASHBOARD;

    await this.#refresh();
  }

  async #refresh() {
    try {
      await this.#views[this.#router.current.name].render();
    } catch (error) {
      this.#toaster.error(userMessage(error, t('admin.errors.loadData')));
    }
  }

  #bindGlobalEvents() {
    $('[data-action="download-backup"]', this.#root).addEventListener('click', (event) => this.#downloadBackup(event.currentTarget));
    $('[data-action="back"]', this.#root).addEventListener('click', () => this.#router.back());

    // Los enlaces internos pasan por el router para que "Volver" regrese a la sección anterior.
    this.#root.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#/"]');
      if (!link) return;
      event.preventDefault();
      this.#router.navigate(link.getAttribute('href').slice(2));
    });

    for (const button of this.#root.querySelectorAll('[data-action="new-product"]')) {
      button.addEventListener('click', () => this.#openCreateProduct());
    }
    for (const button of this.#root.querySelectorAll('[data-action="search"]')) {
      button.addEventListener('click', () => this.#openSearch());
    }

    this.#root.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.#openSearch();
      }
    });
  }

  #openSearch() {
    // navigate() muestra la vista de forma síncrona, así que se puede enfocar enseguida.
    if (this.#router.current?.name !== Route.PRODUCTS) this.#router.navigate(Route.PRODUCTS);
    this.#views[Route.PRODUCTS].focusSearch();
  }

  // ── Casos de uso desde la UI ─────────────────────────────────────────────

  async #openCreateProduct() {
    this.#productDrawer.openForCreate(await this.#services.inventory.listCategories());
  }

  async #openEditProduct(product) {
    this.#productDrawer.openForEdit(product, await this.#services.inventory.listCategories());
  }

  async #saveProduct(input, productId) {
    const { inventory } = this.#services;
    const isNew = productId === null;
    const product = isNew
      ? await inventory.addProduct(input)
      : await inventory.updateProduct(productId, input);

    const name = product.name || t('admin.product.fallbackLabel');
    this.#toaster.success(t(isNew ? 'admin.product.added' : 'admin.product.updated', { name }));
    await this.#refresh();
  }

  async #registerMovement(input) {
    const { product, movement } = await this.#services.inventory.registerMovement(input);
    this.#toaster.success(t('admin.movement.registered', {
      kind: t(movement.type === MovementType.IN ? 'admin.movement.in' : 'admin.movement.out'),
      quantity: formatNumber(movement.quantity),
      product: product.name,
      stock: formatNumber(product.stock),
    }));
    await this.#refresh();
  }

  async #deleteProduct(product) {
    const name = product.name || t('admin.product.fallbackThis');
    const confirmed = await this.#confirm.ask({
      title: t('admin.product.confirmDeleteTitle', { name }),
      message: t('admin.product.confirmDeleteMessage'),
      confirmLabel: t('admin.actions.delete'),
    });
    if (!confirmed) return;

    try {
      await this.#services.inventory.removeProduct(product.id);
      this.#toaster.success(t('admin.product.deleted', { name }));
    } catch (error) {
      this.#toaster.error(userMessage(error, t('admin.errors.deleteProduct')));
    }
    await this.#refresh();
  }

  // ── Fiados ───────────────────────────────────────────────────────────────

  async #saveCustomer(input, customerId) {
    const { credit } = this.#services;
    const customer = customerId === null
      ? await credit.addCustomer(input)
      : await credit.updateCustomer(customerId, input);

    const name = customer.name || t('admin.customer.fallbackLabel');
    this.#toaster.success(t(customerId === null ? 'admin.customer.added' : 'admin.customer.updated', { name }));
    await this.#refresh();
  }

  async #registerPayment(input) {
    const { balanceCents } = await this.#services.credit.registerPayment(input);
    this.#toaster.success(balanceCents === 0
      ? t('admin.payment.settled')
      : t('admin.payment.remaining', { amount: formatMoney(balanceCents) }));
    await this.#refresh();
  }

  async #showAccount(customer) {
    try {
      const [account, products] = await Promise.all([
        this.#services.credit.getAccount(customer.id),
        this.#services.inventory.listProducts(),
      ]);
      this.#accountDialog.open(account, new Map(products.map((p) => [p.id, p])));
    } catch (error) {
      this.#toaster.error(userMessage(error, t('admin.errors.loadHistory')));
    }
  }

  async #deleteCustomer(customer) {
    const name = customer.name || t('admin.customer.fallbackThis');
    const confirmed = await this.#confirm.ask({
      title: t('admin.customer.confirmDeleteTitle', { name }),
      message: t('admin.customer.confirmDeleteMessage'),
      confirmLabel: t('admin.actions.delete'),
    });
    if (!confirmed) return;

    try {
      await this.#services.credit.removeCustomer(customer.id);
      this.#toaster.success(t('admin.customer.deleted', { name }));
    } catch (error) {
      this.#toaster.error(userMessage(error, t('admin.errors.deleteCustomer')));
    }
    await this.#refresh();
  }
}
