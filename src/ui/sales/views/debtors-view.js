import { $, cloneTemplate } from '../../shared/lib/dom.js';
import { formatMoney, spokenMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { customerCard } from '../components/customer-card.js';

/** Fiados: quién debe y cuánto. Tocar un cliente abre su cuenta para abonar. */
export class DebtorsView {
  say = '';
  #ctx;

  /** @param {import('../sales-app.js').SalesContext} ctx */
  constructor(ctx) {
    this.#ctx = ctx;
  }

  async render() {
    const { credit, router } = this.#ctx;
    const [debtors, totals] = await Promise.all([
      credit.listCustomers({ debtorsOnly: true }),
      credit.getTotals(),
    ]);

    const root = cloneTemplate('tpl-debtors');
    $('[data-role="outstanding"]', root).textContent = formatMoney(totals.outstandingCents);
    $('[data-role="customers"]', root).replaceChildren(...debtors.map((customer) => {
      const card = customerCard(customer);
      card.addEventListener('click', () => router.navigate(`fiado/${customer.id}`));
      return card;
    }));
    $('[data-role="empty"]', root).hidden = debtors.length > 0;

    this.say = debtors.length === 0
      ? t('voice.debtors.none')
      : t('voice.debtors.intro', { total: spokenMoney(totals.outstandingCents) });
    return root;
  }
}
