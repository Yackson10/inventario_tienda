/** Punto de entrada de la administración (admin.html). */
import { createServices } from './composition.js';
import { AdminApp } from './ui/admin/admin-app.js';
import { requireUser } from './ui/shared/auth-session.js';

const user = await requireUser({ adminOnly: true });
if (user) new AdminApp(createServices()).start();
