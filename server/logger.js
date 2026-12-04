/**
 * Copia todo lo que la app escribe en la consola a un archivo (app.log).
 * Así, aunque la app corra sin ventana, se puede ver qué pasó.
 */
import { appendFileSync, existsSync, renameSync, statSync } from 'node:fs';
import { format } from 'node:util';

const MAX_LOG_BYTES = 1_000_000;

/** @param {string} file */
export function installFileLog(file) {
  rotate(file);
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      original(...args);
      try {
        appendFileSync(file, `${new Date().toISOString()} ${level.toUpperCase()} ${format(...args)}\n`);
      } catch {
        // Si no se puede escribir el registro, la app sigue funcionando igual.
      }
    };
  }
}

/** Al arrancar, si el registro es muy grande se guarda como app.log.old y se empieza uno nuevo. */
function rotate(file) {
  try {
    if (existsSync(file) && statSync(file).size > MAX_LOG_BYTES) renameSync(file, `${file}.old`);
  } catch {
    // Sin rotación no pasa nada grave.
  }
}
