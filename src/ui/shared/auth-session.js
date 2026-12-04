import { onSessionExpired, requestJson } from '../../infrastructure/api-repository.js';

/**
 * Exige una sesión activa. Sin sesión, lleva al inicio de sesión y vuelve
 * a la misma pantalla después de entrar.
 */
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
        await requestJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
        window.location.replace('/login.html');
      });
    });
    // Si la sesión vence mientras se usa la app (12 horas, o el servidor se
    // reinició), se avisa en el inicio de sesión en lugar de mostrar errores.
    onSessionExpired(() => goToLogin({ expired: true }));
    return user;
  } catch (error) {
    if (error.status === 401) {
      goToLogin();
      return null;
    }
    throw error;
  }
}

function goToLogin({ expired = false } = {}) {
  const params = new URLSearchParams({ next: `${window.location.pathname}${window.location.hash}` });
  if (expired) params.set('expired', '1');
  window.location.replace(`/login.html?${params}`);
}
