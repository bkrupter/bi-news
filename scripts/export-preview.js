// 임시 미리보기용 정적 페이지 만들기: node scripts/export-preview.js <저장할 폴더> [주소 앞부분, 기본 /bi-news]
// 새 예시 데이터로 만들며, 신청·검색·관리자 기능은 동작하지 않습니다.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, extname } from 'node:path';

const out = process.argv[2], base = process.argv[3] ?? '/bi-news', O = 'http://127.0.0.1:3988';
if (!out) { console.error('저장할 폴더를 적어 주세요.'); process.exit(1); }
const dir = mkdtempSync(join(tmpdir(), 'binews-export-'));
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(import.meta.dirname, '..', 'server.js')], { env: { ...process.env, DATA_DIR: dir, PORT: '3988', HOST: '127.0.0.1', ADMIN_PASSWORD: 'preview-only-unused' }, stdio: ['ignore', 'pipe', 'inherit'] });
const off = p => p.startsWith('/admin') || p === '/rss.xml';
const NOTE = '임시 미리보기 화면입니다. 신청, 검색, 관리자 기능은 정식 서버를 연결하면 사용할 수 있습니다.';
const SCRIPT = `<script>for(const t of['submit','click'])document.addEventListener(t,e=>{if(t==='submit'||e.target.closest('[data-off]')){e.preventDefault();alert(${JSON.stringify(NOTE)})}},true)</script>`;
const save = (p, b) => { const f = join(out, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); };
try {
  await new Promise((ok, no) => { srv.stdout.on('data', d => String(d).includes('실행 중') && ok()); srv.on('exit', no); });
  const seen = new Set(['/', '/static/shapes.svg']), todo = [...seen]; let n = 0;
  while (todo.length) {
    const p = todo.pop(), r = await fetch(O + p, { headers: { 'user-agent': 'bot' } }), type = r.headers.get('content-type');
    if (!r.ok) throw Error(`${r.status} ${p}`);
    if (!/html|css/.test(type)) { save(p, Buffer.from(await r.arrayBuffer())); continue; }
    let t = await r.text();
    const add = u => { u = u.replaceAll('&amp;', '&').split(/[?#]/)[0]; if (!off(u) && !seen.has(u)) { seen.add(u); todo.push(u); } };
    if (type.includes('css')) { t = t.replace(/url\((\/[^)]+)\)/g, (_, u) => { add(u); return `url(${base}${u})`; }); save(p, t); continue; }
    t = t.replace(/<link rel="(canonical|alternate)"[^>]*>|<meta name="robots"[^>]*>/g, '').replace('</title>', '</title>\n<meta name="robots" content="noindex,nofollow">')
      .replace(/(href|src|action)="(\/[^"]*)"/g, (_, k, u) => { if (k === 'action') return 'action="#"'; if (off(u)) return 'href="#" data-off'; add(u); return `${k}="${base}${u}${u !== '/' && !extname(u.split(/[?#]/)[0]) ? '/' : ''}"`; })
      .replace(/<p class="notice">.*?<\/p>/, `<p class="notice">임시 미리보기입니다. 실린 기사는 모두 예시이며 신청과 검색은 동작하지 않습니다.</p>`).replace('</body>', SCRIPT + '</body>');
    save(join(p, 'index.html'), t); n++;
  }
  save('.nojekyll', ''); save('robots.txt', 'User-agent: *\nDisallow: /\n');
  console.log(`화면 ${n}개를 저장했습니다: ${out}`);
} finally { srv.kill(); rmSync(dir, { recursive: true, force: true }); }
