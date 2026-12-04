import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { serverText as t } from './messages.js';
import { BACKUP_FILE_PATTERN, backupDirectory } from './paths.js';

const RETAINED_DAYS = 30;
const DEFAULT_DELAY_MS = 10 * 60_000;

export class BackupManager {
  #db;
  #directory;
  #delayMs;
  #timer = null;
  #lastSuccess = null;
  #lastError = null;
  #queue = Promise.resolve();

  /**
   * @param {{ database: import('node:sqlite').DatabaseSync }} store
   * @param {NodeJS.ProcessEnv} [environment]
   */
  constructor(store, environment = process.env, { delayMs = DEFAULT_DELAY_MS } = {}) {
    this.#db = store.database;
    this.#delayMs = delayMs;
    this.#directory = backupDirectory(environment);
    if (!this.#directory) this.#lastError = t('backup.notConfigured');
  }

  get status() {
    return {
      configured: Boolean(this.#directory),
      directory: this.#directory,
      lastSuccess: this.#lastSuccess,
      error: this.#lastError,
      pending: this.#timer !== null,
    };
  }

  get hasPendingChanges() {
    return this.#timer !== null;
  }

  /** Copia inmediata (arranque, cuentas de usuario, cierre). */
  snapshotNow() {
    this.cancelScheduled();
    this.#queue = this.#queue.then(() => this.#createSnapshot(), () => this.#createSnapshot());
    return this.#queue;
  }

  /**
   * Copia diferida: varias ventas seguidas producen una sola copia.
   * Así vender no se vuelve lento cuando la base de datos crece.
   */
  scheduleSnapshot() {
    if (this.#timer) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.snapshotNow();
    }, this.#delayMs);
    this.#timer.unref?.();
  }

  cancelScheduled() {
    if (!this.#timer) return;
    clearTimeout(this.#timer);
    this.#timer = null;
  }

  /**
   * Copia completa y consistente de la base en `file` (para descargarla o guardarla en una USB).
   * Funciona aunque OneDrive no esté configurado.
   */
  exportTo(file) {
    this.#db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  }

  async #createSnapshot() {
    if (!this.#directory) return false;

    const filename = `inventario-${localDate()}.sqlite`;
    const destination = path.join(this.#directory, filename);
    const temporary = path.join(this.#directory, `.${filename}-${process.pid}.tmp`);
    const previous = `${destination}.previous`;

    try {
      await mkdir(this.#directory, { recursive: true });
      await rm(temporary, { force: true });
      this.exportTo(temporary);
      await rm(previous, { force: true });
      try {
        await rename(destination, previous);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      try {
        await rename(temporary, destination);
      } catch (error) {
        try {
          await rename(previous, destination);
        } catch (restoreError) {
          if (restoreError.code !== 'ENOENT') throw restoreError;
        }
        throw error;
      }
      await rm(previous, { force: true });
      this.#lastSuccess = new Date().toISOString();
      this.#lastError = null;
      await this.#pruneOldSnapshots();
      return true;
    } catch (error) {
      this.#lastError = t('backup.failed', { message: error.message });
      await rm(temporary, { force: true }).catch(() => {});
      console.error(this.#lastError);
      // Reintenta más tarde (por ejemplo, si OneDrive tenía el archivo bloqueado).
      this.scheduleSnapshot();
      return false;
    }
  }

  async #pruneOldSnapshots() {
    const snapshots = (await readdir(this.#directory))
      .filter((name) => BACKUP_FILE_PATTERN.test(name))
      .sort()
      .reverse();
    await Promise.all(snapshots.slice(RETAINED_DAYS).map((name) => rm(path.join(this.#directory, name))));
  }
}

/** Fecha según la hora de la PC (no UTC), para que el respaldo de la noche quede en el día correcto. */
export function localDate(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
