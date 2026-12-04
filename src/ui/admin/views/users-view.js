import { h } from '../../shared/lib/dom.js';
import { userMessage } from '../../shared/lib/errors.js';
import { requestJson } from '../../../infrastructure/api-repository.js';
import { t } from '../../shared/strings/index.js';

export class UsersView {
  title = t('admin.views.users');

  #root;
  #createForm;
  #passwordForm;
  #table;
  #message;
  #users = [];

  constructor(root) {
    this.#root = root;
    this.#createForm = root.querySelector('[data-role="create-user-form"]');
    this.#passwordForm = root.querySelector('[data-role="password-form"]');
    this.#table = root.querySelector('[data-role="users-table"]');
    this.#message = root.querySelector('[data-role="users-message"]');
    this.#createForm.addEventListener('submit', (event) => this.#createUser(event));
    this.#passwordForm.addEventListener('submit', (event) => this.#changePassword(event));
    this.#table.addEventListener('click', (event) => this.#toggleUser(event));
  }

  async render() {
    this.#users = await requestJson('/api/users');
    this.#table.replaceChildren(...this.#users.map((user) => h('tr', {}, [
      h('td', { text: user.username }),
      h('td', { text: t(user.active ? 'admin.users.active' : 'admin.users.inactive') }),
      h('td', {}, user.role === 'seller' ? h('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        dataset: { action: 'toggle-user', userId: user.id, active: String(user.active) },
        text: t(user.active ? 'admin.users.deactivate' : 'admin.users.activate'),
      }) : h('span', { text: t('admin.users.admin') })),
    ])));

    const passwordTargets = this.#users.filter((user) => user.active);
    const select = this.#passwordForm.elements.namedItem('userId');
    select.replaceChildren(...passwordTargets.map((user) => h('option', {
      value: user.id,
      text: user.role === 'admin' ? t('admin.users.adminSuffix', { username: user.username }) : user.username,
    })));
    this.#passwordForm.hidden = passwordTargets.length === 0;
  }

  async #createUser(event) {
    event.preventDefault();
    const data = new FormData(this.#createForm);
    try {
      await requestJson('/api/users', {
        method: 'POST',
        body: { username: data.get('username'), password: data.get('password') },
      });
      this.#createForm.reset();
      this.#showMessage(t('admin.users.created'));
      await this.render();
    } catch (error) {
      this.#showMessage(userMessage(error), true);
    }
  }

  async #changePassword(event) {
    event.preventDefault();
    const data = new FormData(this.#passwordForm);
    try {
      const result = await requestJson(`/api/users/${encodeURIComponent(data.get('userId'))}`, {
        method: 'PATCH',
        body: { password: data.get('password') },
      });
      this.#passwordForm.reset();
      if (result.reauthenticate) {
        location.replace('/login.html');
        return;
      }
      this.#showMessage(t('admin.users.passwordUpdated'));
      await this.render();
    } catch (error) {
      this.#showMessage(userMessage(error), true);
    }
  }

  async #toggleUser(event) {
    const button = event.target.closest('[data-action="toggle-user"]');
    if (!button) return;
    try {
      const active = button.dataset.active !== 'true';
      await requestJson(`/api/users/${encodeURIComponent(button.dataset.userId)}`, {
        method: 'PATCH',
        body: { active },
      });
      this.#showMessage(t(active ? 'admin.users.activated' : 'admin.users.deactivated'));
      await this.render();
    } catch (error) {
      this.#showMessage(userMessage(error), true);
    }
  }

  #showMessage(message, isError = false) {
    this.#message.textContent = message;
    this.#message.dataset.variant = isError ? 'error' : 'success';
    this.#message.hidden = false;
  }
}
