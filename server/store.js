import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { QUERY_FIELDS } from '../src/infrastructure/query.js';

const scrypt = promisify(scryptCallback);
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

/** Expresión SQL de un campo del JSON guardado. Siempre la misma, para que use los índices. */
const field = (name) => `json_extract(data, '$.${name}')`;

/**
 * Base de datos SQLite de la aplicación.
 * Las entidades se guardan como JSON; los campos por los que se consulta
 * (fecha, forma de pago, cliente) tienen índices para que la app no se
 * vuelva lenta a medida que se acumulan ventas y movimientos.
 */
export class Store {
  #db;

  constructor(filePath) {
    this.#db = new DatabaseSync(filePath);
    this.#db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS entities (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      );
      CREATE INDEX IF NOT EXISTS entities_created_at ON entities (collection, ${field('createdAt')});
      CREATE INDEX IF NOT EXISTS entities_payment_method ON entities (collection, ${field('paymentMethod')});
      CREATE INDEX IF NOT EXISTS entities_customer ON entities (collection, ${field('customerId')});
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        role TEXT NOT NULL CHECK (role IN ('admin', 'seller')),
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      -- Sesiones guardadas (solo el hash del token): sobreviven a un reinicio de la app.
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
    `);
    this.#db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  }

  get database() {
    return this.#db;
  }

  get hasUsers() {
    return this.#db.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined;
  }

  repository(collection) {
    return {
      findAll: async () => this.#db.prepare('SELECT data FROM entities WHERE collection = ?')
        .all(collection).map(({ data }) => JSON.parse(data)),
      find: async (query) => this.#find(collection, query),
      findById: async (id) => {
        const row = this.#db.prepare('SELECT data FROM entities WHERE collection = ? AND id = ?')
          .get(collection, id);
        return row ? JSON.parse(row.data) : null;
      },
      save: async (entity) => {
        this.#db.prepare(`
          INSERT INTO entities (collection, id, data) VALUES (?, ?, ?)
          ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data
        `).run(collection, entity.id, JSON.stringify(entity));
        return entity;
      },
      delete: async (id) => this.#db.prepare('DELETE FROM entities WHERE collection = ? AND id = ?')
        .run(collection, id).changes > 0,
    };
  }

  /**
   * Mismo resultado que applyQuery() (src/infrastructure/query.js), resuelto en SQL.
   * @param {string} collection
   * @param {import('../src/infrastructure/query.js').FindQuery} [query]
   */
  #find(collection, { from, to, where = {}, limit } = {}) {
    const conditions = ['collection = ?'];
    const params = [collection];
    if (from) {
      conditions.push(`${field('createdAt')} >= ?`);
      params.push(from);
    }
    if (to) {
      conditions.push(`${field('createdAt')} < ?`);
      params.push(to);
    }
    for (const [name, value] of Object.entries(where)) {
      // Solo campos conocidos: el nombre va dentro del SQL, el valor siempre como parámetro.
      if (!QUERY_FIELDS.includes(name)) throw new Error(`Campo de consulta no permitido: ${name}`);
      conditions.push(`${field(name)} = ?`);
      params.push(value);
    }
    let sql = `SELECT data FROM entities WHERE ${conditions.join(' AND ')} ORDER BY ${field('createdAt')} DESC`;
    if (limit !== undefined) {
      sql += ' LIMIT ?';
      params.push(limit);
    }
    return this.#db.prepare(sql).all(...params).map(({ data }) => JSON.parse(data));
  }

  /** Total y número de ventas desde una fecha, calculado en SQL (sin leer cada venta). */
  salesSummarySince(sinceIso) {
    const row = this.#db.prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(${field('totalCents')}), 0) AS totalCents
      FROM entities WHERE collection = 'sales' AND ${field('createdAt')} >= ?
    `).get(sinceIso);
    return { count: Number(row.count), totalCents: Number(row.totalCents) };
  }

  begin() {
    this.#db.exec('BEGIN IMMEDIATE');
  }

  commit() {
    this.#db.exec('COMMIT');
  }

  rollback() {
    this.#db.exec('ROLLBACK');
  }

  async createUser({ username, password, role = 'seller' }) {
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
    const user = {
      id: randomUUID(),
      username,
      role,
      salt,
      passwordHash,
      active: 1,
      createdAt: new Date().toISOString(),
    };
    this.#db.prepare(`
      INSERT INTO users (id, username, role, salt, password_hash, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.username, user.role, user.salt, user.passwordHash, user.active, user.createdAt);
    return publicUser(user);
  }

  async authenticate(username, password) {
    const row = this.#db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
      .get(username);
    if (!row || !row.active) return null;
    const attempted = await scrypt(password, row.salt, 64);
    const expected = Buffer.from(row.password_hash, 'hex');
    if (attempted.length !== expected.length || !timingSafeEqual(attempted, expected)) return null;

    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    this.#db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    this.#db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hashToken(token), row.id, now + SESSION_DURATION_MS);
    return { token, user: { id: row.id, username: row.username, role: row.role } };
  }

  userForToken(token) {
    const row = this.#db.prepare(`
      SELECT users.id, users.username, users.role, sessions.expires_at AS expiresAt
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND users.active = 1
    `).get(hashToken(token));
    if (!row) return null;
    if (row.expiresAt <= Date.now()) {
      this.revokeToken(token);
      return null;
    }
    return { id: row.id, username: row.username, role: row.role };
  }

  revokeToken(token) {
    this.#db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }

  listUsers() {
    return this.#db.prepare('SELECT id, username, role, active, created_at AS createdAt FROM users ORDER BY username')
      .all().map((user) => ({ ...user, active: Boolean(user.active) }));
  }

  async updateUser(id, { active, password }) {
    const existing = this.#db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!existing) return false;
    if (typeof active === 'boolean') {
      this.#db.prepare('UPDATE users SET active = ? WHERE id = ?').run(Number(active), id);
      if (!active) this.#revokeUserSessions(id);
    }
    if (password) {
      const salt = randomBytes(16).toString('hex');
      const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
      this.#db.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?')
        .run(salt, passwordHash, id);
      this.#revokeUserSessions(id);
    }
    return true;
  }

  close() {
    if (!this.#db.isOpen) return;
    this.#db.exec('PRAGMA optimize');
    this.#db.close();
  }

  #revokeUserSessions(userId) {
    this.#db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}

/** En la base solo se guarda el hash: quien copie el archivo no obtiene sesiones válidas. */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    active: Boolean(user.active),
    createdAt: user.createdAt,
  };
}
