import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { MerchantOverride, Override, Transaction } from '@saynomore/core';

// Loaded via require so bundlers and test runners don't try to resolve the builtin themselves.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

export class Store {
  readonly db: DatabaseSyncType;

  constructor(dataDir: string | ':memory:') {
    if (dataDir !== ':memory:') mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(dataDir === ':memory:' ? ':memory:' : join(dataDir, 'saynomore.db'));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS imports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT NOT NULL,
        kind TEXT NOT NULL,
        preset TEXT,
        added INTEGER NOT NULL,
        duplicates INTEGER NOT NULL,
        period_from TEXT,
        period_to TEXT,
        created TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        import_id INTEGER NOT NULL REFERENCES imports(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        description TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        fingerprint TEXT NOT NULL UNIQUE
      );
      CREATE INDEX IF NOT EXISTS tx_date ON transactions(date);
      CREATE TABLE IF NOT EXISTS overrides (sub_id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS merchant_overrides (merchant_key TEXT PRIMARY KEY, data TEXT NOT NULL);
    `);
  }

  getSetting<T>(key: string): T | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? (JSON.parse(row.value) as T) : undefined;
  }

  setSetting(key: string, value: unknown): void {
    this.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  }

  /** Saves transactions, skipping rows already imported from an overlapping statement. */
  saveImport(filename: string, kind: string, preset: string | undefined, txns: Transaction[]): { id: number; added: number; duplicates: number } {
    const seen = new Map<string, number>();
    const rows = txns.map((t) => {
      const base = `${t.date}|${t.amount.toFixed(2)}|${t.currency}|${t.description.toUpperCase().replace(/\s+/g, ' ')}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      return { t, fp: `${base}|#${n}` };
    });
    const dates = txns.map((t) => t.date).sort();
    this.db.exec('BEGIN');
    try {
      const info = this.db
        .prepare('INSERT INTO imports(filename, kind, preset, added, duplicates, period_from, period_to, created) VALUES(?, ?, ?, 0, 0, ?, ?, ?)')
        .run(filename, kind, preset ?? null, dates[0] ?? null, dates[dates.length - 1] ?? null, new Date().toISOString());
      const id = Number(info.lastInsertRowid);
      const ins = this.db.prepare('INSERT OR IGNORE INTO transactions(import_id, date, description, amount, currency, fingerprint) VALUES(?, ?, ?, ?, ?, ?)');
      let added = 0;
      for (const { t, fp } of rows) added += Number(ins.run(id, t.date, t.description, t.amount, t.currency, fp).changes);
      const duplicates = rows.length - added;
      this.db.prepare('UPDATE imports SET added = ?, duplicates = ? WHERE id = ?').run(added, duplicates, id);
      this.db.exec('COMMIT');
      return { id, added, duplicates };
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  listImports() {
    return this.db.prepare('SELECT id, filename, kind, preset, added, duplicates, period_from AS periodFrom, period_to AS periodTo, created FROM imports ORDER BY id DESC').all();
  }

  deleteImport(id: number): boolean {
    return Number(this.db.prepare('DELETE FROM imports WHERE id = ?').run(id).changes) > 0;
  }

  transactions(): Transaction[] {
    return this.db.prepare('SELECT date, description, amount, currency FROM transactions ORDER BY date').all() as unknown as Transaction[];
  }

  overrides(): Record<string, Override> {
    const out: Record<string, Override> = {};
    for (const r of this.db.prepare('SELECT sub_id, data FROM overrides').all() as { sub_id: string; data: string }[]) out[r.sub_id] = JSON.parse(r.data);
    return out;
  }

  setOverride(id: string, patch: Override): Override {
    const next = { ...(this.overrides()[id] ?? {}), ...patch };
    this.db.prepare('INSERT INTO overrides(sub_id, data) VALUES(?, ?) ON CONFLICT(sub_id) DO UPDATE SET data = excluded.data').run(id, JSON.stringify(next));
    return next;
  }

  merchantOverrides(): Record<string, MerchantOverride> {
    const out: Record<string, MerchantOverride> = {};
    for (const r of this.db.prepare('SELECT merchant_key, data FROM merchant_overrides').all() as { merchant_key: string; data: string }[]) out[r.merchant_key] = JSON.parse(r.data);
    return out;
  }

  setMerchantOverride(key: string, data: MerchantOverride): void {
    this.db.prepare('INSERT INTO merchant_overrides(merchant_key, data) VALUES(?, ?) ON CONFLICT(merchant_key) DO UPDATE SET data = excluded.data').run(key, JSON.stringify(data));
  }

  /** Deletes all financial data but keeps the login. */
  wipeData(): void {
    this.db.exec('DELETE FROM transactions; DELETE FROM imports; DELETE FROM overrides; DELETE FROM merchant_overrides;');
    this.db.exec('VACUUM');
  }
}
