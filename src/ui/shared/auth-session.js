import { requestJson } from '../../infrastructure/api-repository.js';

export async function requireUser({ adminOnly = false } = {}) {
  try {
    const user = await requestJson('/api/auth/me');
    if (adminOnly && user.role !== 'admin') {
      window.location.replace('/');
      return null;
    }
    if (user.role !== 'admin') {
      document.querySelectorAll('a[href="admin.html"]').forEach((link) => { link.hidden = true; });
    }
    document.querySelectorAll('[data-action="logout"]').forEach((button) => {
      button.addEventListener('click', async () => {
        await requestJson('/api/auth/logout', { method: 'POST' });
        window.location.replace('/login.html');
      });
    });
    return user;
  } catch (error) {
    if (error.message === 'Inicia sesión para continuar.') {
      const next = encodeURIComponent(`${window.location.pathname}${window.location.hash}`);
      window.location.replace(`/login.html?next=${next}`);
      return null;
    }
    throw error;
  }
}
