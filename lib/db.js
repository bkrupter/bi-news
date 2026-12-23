import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULTS } from './config.js';
import { SAMPLES } from './seed.js';

export const DATA = process.env.DATA_DIR || join(import.meta.dirname, '..', 'data');
mkdirSync(join(DATA, 'uploads'), { recursive: true });
export const db = new DatabaseSync(join(DATA, 'binews.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('owner','editor')), pass TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS articles(
  id INTEGER PRIMARY KEY, sub TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', facts TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '편집국', affil TEXT NOT NULL DEFAULT '', org TEXT NOT NULL DEFAULT '', region TEXT NOT NULL DEFAULT '', deadline TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '',
  ai INTEGER NOT NULL DEFAULT 0, placement TEXT NOT NULL DEFAULT 'auto', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','review','published')),
  correction TEXT NOT NULL DEFAULT '', sample INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, updated TEXT NOT NULL, published TEXT);
CREATE INDEX IF NOT EXISTS art_pub ON articles(status,published);
CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, who TEXT NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', org TEXT NOT NULL DEFAULT '', field TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS subscribers(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
const cache = new Map();
export const q = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
export const now = () => new Date().toISOString();
export function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

export const today = (offset = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(Date.now() + offset * 864e5));

export const hash = pw => { const s = randomBytes(16); return s.toString('hex') + ':' + scryptSync(pw, s, 32).toString('hex'); };
export function verify(pw, stored) {
  const [s, h] = stored.split(':');
  return timingSafeEqual(scryptSync(pw, Buffer.from(s, 'hex'), 32), Buffer.from(h, 'hex'));
}

export function settings() {
  return { ...DEFAULTS, ...Object.fromEntries(q('SELECT key,value FROM settings').all().map(r => [r.key, r.value])) };
}
export function saveSettings(o) {
  tx(() => { for (const [k, v] of Object.entries(o)) q('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, v); });
}

export function init() {
  q('DELETE FROM sessions WHERE expires<?').run(Date.now());
  if (q('SELECT count(*) n FROM users').get().n) return;
  const email = process.env.ADMIN_EMAIL || 'admin@bi-news.com';
  const pw = process.env.ADMIN_PASSWORD || randomBytes(9).toString('base64url');
  tx(() => {
    q('INSERT INTO users(email,name,role,pass,created) VALUES(?,?,?,?,?)').run(email.toLowerCase(), '대표자', 'owner', hash(pw), now());
    const ins = q(`INSERT INTO articles(sub,title,summary,facts,body,author,affil,org,region,deadline,source_name,placement,ai,sample,status,created,updated,published)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)`);
    SAMPLES.forEach((s, i) => {
      const at = new Date(Date.now() - (i * 5 + 1) * 36e5).toISOString();
      const st = s.status || 'published';
      ins.run(s.sub, s.title, s.summary, s.facts || '', s.body, s.author || '편집국', s.affil || '', s.org || '', s.region || '',
        s.due ? today(s.due) : '', s.source || '', s.place || 'auto', s.author ? 0 : 1, st, at, at, st === 'published' ? at : null);
    });
  });
  if (!process.env.ADMIN_PASSWORD) writeFileSync(join(DATA, '최초-관리자-비밀번호.txt'), `주소: /admin\n이메일: ${email}\n비밀번호: ${pw}\n\n로그인 후 비밀번호를 바꾸고 이 파일을 삭제하세요.\n`, { mode: 0o600 });
  console.log(`\n최초 관리자 계정을 만들었습니다.\n  이메일: ${email}\n  비밀번호: ${process.env.ADMIN_PASSWORD ? '(ADMIN_PASSWORD로 지정한 값)' : pw}\n로그인 후 바로 비밀번호를 바꾸세요.\n`);
}
