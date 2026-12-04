/**
 * Dónde guarda la aplicación cada archivo. Un solo lugar para que el
 * servidor, los respaldos y la restauración usen exactamente las mismas rutas.
 *
 *   %LOCALAPPDATA%\App-inventario\
 *     inventario.sqlite   Datos del negocio
 *     app.log             Registro de lo que pasa (útil si la app corre sin ventana)
 *     control.token       Llave para cerrar la app de forma ordenada
 *   %OneDrive%\App-inventario\backups\
 *     inventario-AAAA-MM-DD.sqlite   Un respaldo por día (30 días)
 */
import os from 'node:os';
import path from 'node:path';

export const APP_FOLDER = 'App-inventario';
export const DEFAULT_PORT = 5173;

export const dataDirectory = (env = process.env) => path.join(env.LOCALAPPDATA || os.homedir(), APP_FOLDER);
export const databaseFile = (env = process.env) => path.join(dataDirectory(env), 'inventario.sqlite');
export const logFile = (env = process.env) => path.join(dataDirectory(env), 'app.log');
export const controlTokenFile = (env = process.env) => path.join(dataDirectory(env), 'control.token');

/** Carpeta de respaldos en OneDrive, o null si OneDrive no está configurado. */
export function backupDirectory(env = process.env) {
  const oneDrive = env.OneDrive || env.OneDriveCommercial || env.OneDriveConsumer;
  return oneDrive ? path.join(oneDrive, APP_FOLDER, 'backups') : null;
}

/** Nombre de los respaldos diarios: inventario-2026-12-02.sqlite */
export const BACKUP_FILE_PATTERN = /^inventario-\d{4}-\d{2}-\d{2}\.sqlite$/;
