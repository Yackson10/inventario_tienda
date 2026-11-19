import { h } from '../../shared/lib/dom.js';
import { requestJson } from '../../../infrastructure/api-repository.js';

export class UsersView {
  title = 'Usuarios';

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
      h('td', { text: user.active ? 'Activo' : 'Desactivado' }),
      h('td', {}, user.role === 'seller' ? h('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        dataset: { action: 'toggle-user', userId: user.id, active: String(user.active) },
        text: user.active ? 'Desactivar' : 'Activar',
      }) : h('span', { text: 'Administrador' })),
    ])));

    const passwordTargets = this.#users.filter((user) => user.active);
    const select = this.#passwordForm.elements.namedItem('userId');
    select.replaceChildren(...passwordTargets.map((user) => h('option', {
      value: user.id,
      text: `${user.username}${user.role === 'admin' ? ' (administrador)' : ''}`,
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
      this.#showMessage('Se creó la cuenta de vendedor.');
      await this.render();
    } catch (error) {
      this.#showMessage(error.message, true);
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
      this.#showMessage('Se actualizó la contraseña.');
      await this.render();
    } catch (error) {
      this.#showMessage(error.message, true);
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
      this.#showMessage(active ? 'Se activó la cuenta.' : 'Se desactivó la cuenta.');
      await this.render();
    } catch (error) {
      this.#showMessage(error.message, true);
    }
  }

  #showMessage(message, isError = false) {
    this.#message.textContent = message;
    this.#message.dataset.variant = isError ? 'error' : 'success';
    this.#message.hidden = false;
  }
}
