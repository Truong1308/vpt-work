import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const g = globalThis as any;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  totp_secret_enc TEXT,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT,
  fee_type TEXT NOT NULL DEFAULT 'percent',
  fee_value REAL NOT NULL DEFAULT 0,
  vat_percent REAL NOT NULL DEFAULT 0,
  note TEXT,
  keyword TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ad_accounts (
  id TEXT PRIMARY KEY,
  name TEXT,
  status INTEGER,
  disable_reason INTEGER,
  currency TEXT,
  amount_spent REAL,
  spend_cap REAL,
  balance REAL,
  tracked INTEGER NOT NULL DEFAULT 1,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT,
  objective TEXT,
  status TEXT,
  effective_status TEXT,
  daily_budget REAL,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS insights_daily (
  campaign_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  date TEXT NOT NULL,
  spend REAL NOT NULL DEFAULT 0,
  results REAL NOT NULL DEFAULT 0,
  purchase_value REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, date)
);
CREATE INDEX IF NOT EXISTS idx_ins_acc_date ON insights_daily(account_id, date);
CREATE TABLE IF NOT EXISTS adset_daily (
  adset_id TEXT NOT NULL,
  adset_name TEXT,
  campaign_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  date TEXT NOT NULL,
  spend REAL NOT NULL DEFAULT 0,
  results REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (adset_id, date)
);
CREATE INDEX IF NOT EXISTS idx_adset_camp_date ON adset_daily(campaign_id, date);
CREATE TABLE IF NOT EXISTS disapproved_ads (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  campaign_id TEXT,
  name TEXT,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS alert_rules (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  threshold REAL
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY,
  rule_key TEXT NOT NULL,
  object_id TEXT NOT NULL,
  day TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(rule_key, object_id, day)
);
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  period_type TEXT NOT NULL,
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  currency TEXT NOT NULL,
  spend REAL NOT NULL,
  fee REAL NOT NULL,
  vat REAL NOT NULL,
  total REAL NOT NULL,
  data_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  paid_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  action TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL
);
`;

export function db(): DatabaseSync {
  if (!g.__fbdb) {
    const dir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
    fs.mkdirSync(dir, { recursive: true });
    const d = new DatabaseSync(path.join(dir, 'app.db'));
    d.exec(SCHEMA);
    // Bổ sung cột cho dữ liệu cũ
    for (const col of ['reach', 'impressions', 'messages']) {
      try { d.exec(`ALTER TABLE insights_daily ADD COLUMN ${col} REAL NOT NULL DEFAULT 0`); } catch {}
    }
    try { d.exec('ALTER TABLE clients ADD COLUMN sheet_url TEXT'); } catch {}
    const ins = d.prepare('INSERT OR IGNORE INTO alert_rules (key, enabled, threshold) VALUES (?, ?, ?)');
    for (const [k, e, t] of DEFAULT_RULES) ins.run(k, e, t);
    g.__fbdb = d;
  }
  return g.__fbdb;
}

export const DEFAULT_RULES: [string, number, number | null][] = [
  ['status', 1, null],
  ['rejected', 1, null],
  ['cpa', 1, 150000],
  ['roas', 1, 2],
  ['cap', 1, 80],
  ['daily', 0, 3000000],
];

/** Gán các chiến dịch chưa thuộc shop nào theo từ khoá trong tên chiến dịch */
export function autoAssignByKeyword() {
  const d = db();
  const shops = (d.prepare("SELECT id, keyword FROM clients WHERE keyword IS NOT NULL AND keyword != ''").all() as any[])
    .map((sh) => ({ id: sh.id, keys: String(sh.keyword).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) }));
  if (!shops.length) return;
  const free = d.prepare('SELECT id, name FROM campaigns WHERE client_id IS NULL').all() as any[];
  const upd = d.prepare('UPDATE campaigns SET client_id = ? WHERE id = ?');
  for (const c of free) {
    const n = String(c.name || '').toLowerCase();
    const sh = shops.find((x) => x.keys.some((k) => n.includes(k)));
    if (sh) upd.run(sh.id, c.id);
  }
}

export function all<T = any>(sql: string, ...p: any[]): T[] {
  return db().prepare(sql).all(...p) as T[];
}
export function one<T = any>(sql: string, ...p: any[]): T | undefined {
  return db().prepare(sql).get(...p) as T | undefined;
}
export function run(sql: string, ...p: any[]) {
  return db().prepare(sql).run(...p);
}
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec('BEGIN');
  try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; }
}

export function getSetting(key: string): string | null {
  const r = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return r ? r.value : null;
}
export function setSetting(key: string, value: string | null) {
  if (value === null) run('DELETE FROM settings WHERE key = ?', key);
  else run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}
