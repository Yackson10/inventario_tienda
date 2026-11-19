import { requestJson } from '../../infrastructure/api-repository.js';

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

try {
  const status = await requestJson('/api/auth/status');
  setupRequired = status.setupRequired;
  if (setupRequired) {
    title.textContent = 'Crear cuenta de administrador';
    description.textContent = 'Esta cuenta tendrá acceso completo. Usa una contraseña segura de al menos 12 caracteres.';
    confirmField.hidden = false;
    setupCodeField.hidden = false;
    form.elements.namedItem('confirmPassword').required = true;
    form.elements.namedItem('setupCode').required = true;
    submit.textContent = 'Crear cuenta y entrar';
  }
} catch (cause) {
  showError(cause.message);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideError();
  const username = form.elements.namedItem('username').value.trim();
  const password = form.elements.namedItem('password').value;
  if (setupRequired && password !== form.elements.namedItem('confirmPassword').value) {
    showError('Las contraseñas no coinciden.');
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
    showError(cause.message);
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
