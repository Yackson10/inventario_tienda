/**
 * Restaurar un respaldo (por ejemplo, en un PC nuevo después de que se dañó el anterior).
 *
 *   node server/restore.js                 Muestra los respaldos y pregunta cuál usar
 *   node server/restore.js <archivo>       Restaura ese archivo (p. ej. una copia en una USB)
 *   node server/restore.js --if-empty      Solo ofrece restaurar si este PC aún no tiene datos
 *                                          (lo usa instalar.cmd)
 *
 * Antes de reemplazar los datos: revisa que el respaldo no esté dañado, cierra la
 * aplicación de forma ordenada y guarda una copia de los datos actuales.
 *
 * Código de salida: 0 = restaurado, 1 = error, 2 = no se hizo nada,
 * 3 = (--if-empty) este PC ya tenía datos.
 */
import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { localDate } from './backup.js';
import { serverText as t } from './messages.js';
import { BACKUP_FILE_PATTERN, DEFAULT_PORT, backupDirectory, controlTokenFile, databaseFile } from './paths.js';

const DOWNLOAD_PATTERN = /^inventario-copia-\d{4}-\d{2}-\d{2}( \(\d+\))?\.sqlite$/;

/**
 * Qué contiene un archivo de respaldo. Lanza un error si no es un respaldo válido.
 * @param {string} file
 */
export function inspectBackup(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const integrity = db.prepare('PRAGMA integrity_check').get();
    if (Object.values(integrity)[0] !== 'ok') throw new Error(t('restore.damaged'));
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
    if (!tables.has('entities') || !tables.has('users')) throw new Error(t('restore.notABackup'));

    const counts = Object.fromEntries(db.prepare('SELECT collection, COUNT(*) AS total FROM entities GROUP BY collection')
      .all().map((row) => [row.collection, Number(row.total)]));
    const lastSale = db.prepare("SELECT MAX(json_extract(data, '$.createdAt')) AS at FROM entities WHERE collection = 'sales'").get().at;
    const users = Number(db.prepare('SELECT COUNT(*) AS total FROM users').get().total);
    return {
      products: counts.products ?? 0,
      sales: counts.sales ?? 0,
      customers: counts.customers ?? 0,
      users,
      lastSaleAt: lastSale ?? null,
    };
  } catch (error) {
    if (error.message === t('restore.damaged') || error.message === t('restore.notABackup')) throw error;
    throw new Error(t('restore.unreadable', { message: error.message }));
  } finally {
    db?.close();
  }
}

/** ¿Este PC ya tiene datos del negocio? */
export function hasLocalData(env = process.env) {
  const file = databaseFile(env);
  if (!existsSync(file)) return false;
  try {
    const summary = inspectBackup(file);
    return summary.users > 0 || summary.products > 0 || summary.sales > 0;
  } catch {
    return true; // Si no se puede leer, mejor no asumir que está vacío.
  }
}

/**
 * Respaldos disponibles, el más reciente primero: los diarios de OneDrive y las
 * copias descargadas desde la administración (carpeta Descargas).
 */
export async function findBackups(env = process.env) {
  const folders = [
    { dir: backupDirectory(env), pattern: BACKUP_FILE_PATTERN, source: 'OneDrive' },
    { dir: path.join(env.USERPROFILE || os.homedir(), 'Downloads'), pattern: DOWNLOAD_PATTERN, source: 'Descargas' },
  ];
  const found = [];
  for (const { dir, pattern, source } of folders) {
    if (!dir) continue;
    const names = await readdir(dir).catch(() => []);
    for (const name of names.filter((n) => pattern.test(n))) {
      const file = path.join(dir, name);
      found.push({ file, name, source, modifiedAt: (await stat(file)).mtime });
    }
  }
  return found.sort((a, b) => b.modifiedAt - a.modifiedAt);
}

/**
 * Reemplaza los datos de este PC por el respaldo. La app debe estar cerrada.
 * @returns {Promise<string | null>} Dónde quedó la copia de los datos anteriores.
 */
export async function restoreBackup(source, env = process.env) {
  inspectBackup(source);
  const target = databaseFile(env);
  // En un PC nuevo la carpeta de datos todavía no existe.
  await mkdir(path.dirname(target), { recursive: true });
  let safetyCopy = null;
  if (existsSync(target)) {
    const stamp = new Date().toTimeString().slice(0, 8).replaceAll(':', '');
    safetyCopy = path.join(path.dirname(target), `inventario-antes-de-restaurar-${localDate()}-${stamp}.sqlite`);
    await copyFile(target, safetyCopy);
  }
  await rm(`${target}-journal`, { force: true });
  await copyFile(source, target);
  inspectBackup(target); // Confirma que la copia quedó bien.
  return safetyCopy;
}

/** Pide a la aplicación abierta que se cierre (guardando su respaldo) y espera a que termine. */
async function stopRunningApp(env) {
  const url = `http://127.0.0.1:${env.PORT || DEFAULT_PORT}`;
  const isRunning = () => fetch(`${url}/api/auth/status`).then(() => true, () => false);
  if (!(await isRunning())) return;

  console.log(t('restore.closingApp'));
  const token = await readFile(controlTokenFile(env), 'utf8').catch(() => '');
  await fetch(`${url}/api/system/shutdown`, { method: 'POST', headers: { 'X-Control-Token': token } }).catch(() => {});
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!(await isRunning())) return;
  }
  throw new Error(t('restore.cannotClose'));
}

function describe(summary) {
  const lastSale = summary.lastSaleAt ? new Date(summary.lastSaleAt).toLocaleString('es-CO') : t('restore.noSales');
  return t('restore.summary', { products: summary.products, sales: summary.sales, customers: summary.customers, lastSale });
}

async function main(args) {
  const env = process.env;
  const ifEmpty = args.includes('--if-empty');
  const fileArg = args.find((arg) => !arg.startsWith('--'));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  // Se lee línea por línea (sin perder respuestas si llegan todas juntas).
  // null = no hay más respuestas: se trata como cancelar.
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question) => {
    process.stdout.write(question);
    const { value, done } = await lines.next();
    return done ? null : value.trim().toLowerCase();
  };

  try {
    if (ifEmpty && hasLocalData(env)) return 3;

    let source;
    if (fileArg) {
      source = path.resolve(fileArg);
    } else {
      const backups = await findBackups(env);
      if (backups.length === 0) {
        if (!ifEmpty) console.log(t('restore.noneFound', { dir: backupDirectory(env) ?? t('restore.oneDriveMissing') }));
        return 2;
      }
      console.log(ifEmpty ? t('restore.foundOnNewPc') : t('restore.available'));
      const shown = backups.slice(0, 15);
      shown.forEach((backup, index) => {
        let detail;
        try {
          detail = describe(inspectBackup(backup.file));
        } catch (error) {
          detail = error.message;
        }
        console.log(`  ${index + 1}. ${backup.name} (${backup.source})\n     ${detail}`);
      });
      const answer = await ask(t('restore.choose', { max: shown.length }));
      const index = answer === '' ? 0 : Number(answer) - 1;
      if (answer === null || !Number.isInteger(index) || index < 0 || index >= shown.length) {
        console.log(t('restore.cancelled'));
        return 2;
      }
      source = shown[index].file;
    }

    const summary = inspectBackup(source);
    console.log(`\n${t('restore.selected', { file: source })}\n  ${describe(summary)}`);
    if (hasLocalData(env)) console.log(t('restore.willReplace'));
    if ((await ask(t('restore.confirm'))) !== 's') {
      console.log(t('restore.cancelled'));
      return 2;
    }

    await stopRunningApp(env);
    const safetyCopy = await restoreBackup(source, env);
    console.log(`\n${t('restore.done')}`);
    if (safetyCopy) console.log(t('restore.safetyCopy', { file: safetyCopy }));
    return 0;
  } catch (error) {
    console.error(`\n${t('restore.failed', { message: error.message })}`);
    return 1;
  } finally {
    rl.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
