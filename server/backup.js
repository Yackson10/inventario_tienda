import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';

const RETAINED_DAYS = 30;

export class BackupManager {
  #db;
  #directory;
  #lastSuccess = null;
  #lastError = null;
  #queue = Promise.resolve();

  constructor(db, environment = process.env) {
    this.#db = db;
    const oneDrive = environment.OneDrive || environment.OneDriveCommercial || environment.OneDriveConsumer;
    this.#directory = oneDrive ? path.join(oneDrive, 'App-inventario', 'backups') : null;
  }

  get status() {
    return {
      configured: Boolean(this.#directory),
      directory: this.#directory,
      lastSuccess: this.#lastSuccess,
      error: this.#lastError,
    };
  }

  dailySnapshot() {
    this.#queue = this.#queue.then(() => this.#createSnapshot(), () => this.#createSnapshot());
    return this.#queue;
  }

  async #createSnapshot() {
    if (!this.#directory) {
      this.#lastError = 'OneDrive no está configurado en esta cuenta de Windows.';
      return false;
    }

    const date = new Date().toISOString().slice(0, 10);
    const filename = `inventario-${date}.sqlite`;
    const destination = path.join(this.#directory, filename);
    const temporary = path.join(this.#directory, `.inventario-${date}-${process.pid}.tmp`);
    const previous = `${destination}.previous`;

    try {
      await mkdir(this.#directory, { recursive: true });
      await rm(temporary, { force: true });
      this.#db.exec(`VACUUM INTO '${temporary.replace(/'/g, "''")}'`);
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
      this.#lastError = `No se pudo guardar el respaldo en OneDrive: ${error.message}`;
      await rm(temporary, { force: true }).catch(() => {});
      console.error(this.#lastError);
      return false;
    }
  }

  async #pruneOldSnapshots() {
    const snapshots = (await readdir(this.#directory))
      .filter((name) => /^inventario-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name))
      .sort()
      .reverse();
    await Promise.all(snapshots.slice(RETAINED_DAYS).map((name) => rm(path.join(this.#directory, name))));
  }
}
