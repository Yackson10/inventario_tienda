import { productImage } from '../../shared/components/product-image.js';
import { $, cloneTemplate, h, icon } from '../../shared/lib/dom.js';
import { formatMoney, formatRelativeTime, spokenMoney } from '../../shared/lib/format.js';
import { t } from '../../shared/strings/index.js';
import { spokenCustomer } from '../components/customer-card.js';
import { MoneyCounter } from '../components/money-counter.js';

/**
 * Cuenta de un cliente: cuánto debe, abonar con billetes y ver el historial.
 * Si entrega más de lo que debe, se abona toda la deuda y se calculan las vueltas.
 */
export class AccountView {
  say = '';
  #ctx;
  #customerId;
  #customer = null;
  #money;
  #elements = {};

  /**
   * @param {import('../sales-app.js').SalesContext} ctx
   * @param {string} customerId
   */
  constructor(ctx, customerId) {
    this.#ctx = ctx;
    this.#customerId = customerId;
  }

  get #balanceCents() {
    return this.#customer.balanceCents;
  }

  async render() {
    const { customer, entries } = await this.#ctx.credit.getAccount(this.#customerId);
    this.#customer = customer;

    const root = cloneTemplate('tpl-account');
    this.#elements = {
      received: $('[data-role="received"]', root),
      clearReceived: $('[data-action="clear-received"]', root),
      change: $('[data-role="change"]', root),
      changeEmoji: $('[data-role="change-emoji"]', root),
      changeValue: $('[data-role="change-value"]', root),
      confirm: $('[data-action="confirm"]', root),
      payBlock: $('[data-role="pay-block"]', root),
    };

    $('[data-role="avatar"]', root).replaceChildren(productImage(customer, 'product-image--lg'));
    $('[data-role="name"]', root).textContent = customer.name;
    $('[data-role="balance"]', root).textContent = formatMoney(customer.balanceCents);
    $('[data-role="history"]', root).replaceChildren(...entries.map((entry) => this.#historyRow(entry)));
    this.#elements.payBlock.hidden = customer.balanceCents === 0;
    this.#elements.confirm.hidden = customer.balanceCents === 0;

    this.#money = new MoneyCounter($('[data-role="money"]', root), {
      onChange: () => {
        this.#update();
        this.#announce();
      },
    });
    this.#bindEvents(root);
    this.#update();

    const who = spokenCustomer(customer);
    this.say = customer.balanceCents === 0
      ? t('voice.account.noDebt', { who })
      : t('voice.account.intro', { who, balance: spokenMoney(customer.balanceCents) });
    return root;
  }

  #bindEvents(root) {
    const { voice, router } = this.#ctx;

    $('[data-role="balance-button"]', root).addEventListener('click', () => {
      voice.say(t('voice.account.balance', { balance: spokenMoney(this.#balanceCents) }));
    });
    $('[data-role="received-button"]', root).addEventListener('click', () => this.#announce());
    this.#elements.change.addEventListener('click', () => this.#announce());
    this.#elements.clearReceived.addEventListener('click', () => {
      this.#money.reset();
      voice.say(t('voice.cleared'));
    });
    $('[data-action="back"]', root).addEventListener('click', () => router.back());
    this.#elements.confirm.addEventListener('click', () => this.#confirm());
  }

  #update() {
    const received = this.#money.receivedCents;
    const change = received - this.#balanceCents;
    const { received: receivedEl, clearReceived, change: changeEl, changeEmoji, changeValue, confirm } = this.#elements;

    receivedEl.textContent = formatMoney(received);
    clearReceived.hidden = received === 0;

    // Solo se muestran vueltas si entregó más de lo que debe.
    changeEl.hidden = change <= 0;
    changeEmoji.textContent = '💵';
    changeValue.textContent = formatMoney(Math.max(change, 0));
    confirm.disabled = received === 0;
  }

  #announce() {
    const { voice } = this.#ctx;
    const received = this.#money.receivedCents;
    if (received === 0) {
      voice.say(t('voice.noMoney'));
      return;
    }
    const remaining = this.#balanceCents - received;
    if (remaining > 0) {
      voice.say(t('voice.account.partial', { received: spokenMoney(received), remaining: spokenMoney(remaining) }));
    } else if (remaining === 0) {
      voice.say(t('voice.account.exact', { received: spokenMoney(received) }));
    } else {
      voice.say(t('voice.account.overpaid', { change: spokenMoney(-remaining) }));
    }
  }

  async #confirm() {
    const { credit, feedback, handleError, refreshHeader, router } = this.#ctx;
    const received = this.#money.receivedCents;
    const amountCents = Math.min(received, this.#balanceCents);
    const changeCents = received - amountCents;
    this.#elements.confirm.disabled = true;

    try {
      const { balanceCents } = await credit.registerPayment({ customerId: this.#customerId, amountCents });
      const who = spokenCustomer(this.#customer);

      if (balanceCents === 0) {
        feedback.success({
          emoji: '🎉',
          text: changeCents > 0
            ? t('sales.account.paidWithChange', { change: formatMoney(changeCents) })
            : t('sales.account.paid'),
          spoken: changeCents > 0
            ? t('voice.account.paidWithChange', { who, change: spokenMoney(changeCents) })
            : t('voice.account.paid', { who }),
          duration: changeCents > 0 ? 4000 : 2500,
        });
      } else {
        feedback.success({
          emoji: '📒',
          text: t('sales.owes', { amount: formatMoney(balanceCents) }),
          spoken: t('voice.account.paymentDone', { who, balance: spokenMoney(balanceCents) }),
          duration: 3000,
          tone: 'credit',
        });
      }
      await refreshHeader();
      router.replace('fiados');
    } catch (error) {
      this.#elements.confirm.disabled = false;
      handleError(error);
    }
  }

  #historyRow(entry) {
    const isCredit = entry.type === 'credit';
    const when = formatRelativeTime(entry.createdAt);
    const spoken = t(isCredit ? 'voice.account.historyCredit' : 'voice.account.historyPayment', {
      amount: spokenMoney(entry.amountCents),
      when,
    });

    const row = h('button', {
      type: 'button',
      className: `history-row history-row--${isCredit ? 'credit' : 'payment'}`,
      'aria-label': spoken,
    }, [
      h('span', { className: 'history-row__icon', 'aria-hidden': 'true', text: isCredit ? '📒' : '💵' }),
      h('span', { className: 'history-row__amount' }, [
        icon(isCredit ? 'plus' : 'minus'),
        formatMoney(entry.amountCents),
      ]),
      h('span', { className: 'history-row__time', text: when }),
    ]);
    row.addEventListener('click', () => this.#ctx.voice.say(spoken));
    return h('li', {}, row);
  }
}
