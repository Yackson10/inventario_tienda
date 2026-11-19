import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';

const scrypt = promisify(scryptCallback);

export class Store {
  #db;
  #sessions = new Map();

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
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        role TEXT NOT NULL CHECK (role IN ('admin', 'seller')),
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
    `);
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
    const user = { id: row.id, username: row.username, role: row.role };
    this.#sessions.set(token, { ...user, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
    return { token, user };
  }

  userForToken(token) {
    const user = this.#sessions.get(token);
    if (!user || user.expiresAt <= Date.now()) {
      this.#sessions.delete(token);
      return null;
    }
    return { id: user.id, username: user.username, role: user.role };
  }

  revokeToken(token) {
    this.#sessions.delete(token);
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
      if (!active) {
        for (const [token, user] of this.#sessions) {
          if (user.id === id) this.#sessions.delete(token);
        }
      }
    }
    if (password) {
      const salt = randomBytes(16).toString('hex');
      const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
      this.#db.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?')
        .run(salt, passwordHash, id);
      for (const [token, user] of this.#sessions) {
        if (user.id === id) this.#sessions.delete(token);
      }
    }
    return true;
  }

  close() {
    this.#db.close();
  }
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
