import { requestJson } from '../../infrastructure/api-repository.js';
import { userMessage } from './lib/errors.js';
import { t } from './strings/index.js';

const form = document.querySelector('[data-role="form"]');
const title = document.querySelector('[data-role="title"]');
const description = document.querySelector('[data-role="description"]');
const confirmField = document.querySelector('[data-role="confirm-field"]');
const setupCodeField = document.querySelector('[data-role="setup-code-field"]');
const error = document.querySelector('[data-role="error"]');
const submit = document.querySelector('[data-role="submit"]');

const params = new URLSearchParams(location.search);
const next = params.get('next');
let setupRequired = false;

if (params.get('expired') === '1') showError(t('login.sessionExpired'));

try {
  const status = await requestJson('/api/auth/status');
  setupRequired = status.setupRequired;
  if (setupRequired) {
    title.textContent = t('login.setupTitle');
    description.textContent = t('login.setupDescription');
    confirmField.hidden = false;
    setupCodeField.hidden = false;
    form.elements.namedItem('confirmPassword').required = true;
    form.elements.namedItem('setupCode').required = true;
    submit.textContent = t('login.setupSubmit');
  }
} catch (cause) {
  showError(userMessage(cause));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideError();
  const username = form.elements.namedItem('username').value.trim();
  const password = form.elements.namedItem('password').value;
  if (setupRequired && password !== form.elements.namedItem('confirmPassword').value) {
    showError(t('login.passwordsDoNotMatch'));
    return;
  }

  submit.disabled = true;
  try {
    if (setupRequired) {
      await requestJson('/api/auth/setup', {
        method: 'POST',
        body: { username, password, setupCode: form.elements.namedItem('setupCode').value.trim() },
      });
    } else {
      await requestJson('/api/auth/login', { method: 'POST', body: { username, password } });
    }
    const user = await requestJson('/api/auth/me');
    const destination = user.role === 'admin' && next?.startsWith('/') && !next.startsWith('//')
      ? next : user.role === 'admin' ? '/admin.html' : '/';
    location.replace(destination);
  } catch (cause) {
    showError(userMessage(cause));
  } finally {
    submit.disabled = false;
  }
});

function showError(message) {
  error.textContent = message;
  error.hidden = false;
}

function hideError() {
  error.textContent = '';
  error.hidden = true;
}
