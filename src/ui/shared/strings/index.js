/**
 * Punto único de acceso a los textos de la interfaz.
 *
 *   import { t } from '../shared/strings/index.js';
 *   t('voice.sell.added', { name, total })
 *
 * Cada archivo agrupa los textos de un área. Para cambiar una frase
 * se edita aquí, sin tocar la lógica de las pantallas.
 *
 * Los textos fijos de la estructura (títulos, etiquetas de formularios)
 * siguen en el HTML, que es donde se leen y se mantienen mejor.
 */
import { createTranslator } from '../../../shared/strings.js';
import admin from './admin.js';
import common from './common.js';
import login from './login.js';
import sales from './sales.js';
import voice from './voice.js';

export const t = createTranslator({ common, sales, voice, admin, login }, { name: 'interfaz' });
