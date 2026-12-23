// 사용법: node scripts/backup.js  → data/backup-날짜/ 에 기사 DB와 사진을 복사합니다.
import { DatabaseSync } from 'node:sqlite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const D = process.env.DATA_DIR || join(import.meta.dirname, '..', 'data');
if (!existsSync(join(D, 'binews.db'))) { console.error('데이터가 없습니다: ' + D); process.exit(1); }
const out = join(process.argv[2] || D, 'backup-' + new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(out, { recursive: true });
new DatabaseSync(join(D, 'binews.db')).exec(`VACUUM INTO '${join(out, 'binews.db').replaceAll("'", "''")}'`);
cpSync(join(D, 'uploads'), join(out, 'uploads'), { recursive: true });
console.log('백업했습니다: ' + out);
