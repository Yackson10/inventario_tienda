import { $ } from '../../shared/lib/dom.js';
import { centsToInputValue, formatMoney, parseMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { FormDialog } from './form-dialog.js';

/** Registrar un abono de un cliente. "Paga todo" llena la deuda completa. */
export class PaymentDialog extends FormDialog {
  #onSubmit;
  #customer = null;
  #customerName;
  #balance;

  /**
   * @param {HTMLDialogElement} dialog
   * @param {{ onSubmit: (input: { customerId: string, amountCents: number }) => Promise<void> }} handlers
   */
  constructor(dialog, { onSubmit }) {
    super(dialog, { fieldAliases: { amountCents: 'amount' } });
    this.#onSubmit = onSubmit;
    this.#customerName = $('[data-role="customer-name"]', dialog);
    this.#balance = $('[data-role="balance"]', dialog);

    $('[data-action="pay-all"]', dialog).addEventListener('click', () => {
      this.form.elements.namedItem('amount').value = centsToInputValue(this.#customer.balanceCents);
    });
  }

  /** @param {import('../../../application/credit-service.js').CustomerWithBalance} customer */
  openFor(customer) {
    this.#customer = customer;
    this.form.reset();
    this.#customerName.textContent = customer.name || customer.image;
    this.#balance.textContent = t('admin.customer.owes', { amount: formatMoney(customer.balanceCents) });
    const amount = this.form.elements.namedItem('amount');
    amount.max = centsToInputValue(customer.balanceCents);
    this.open();
    amount.focus();
  }

  async handleSubmit(data) {
    await this.#onSubmit({ customerId: this.#customer.id, amountCents: parseMoney(data.get('amount')) });
  }
}
