import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'binews-')), B = 'http://127.0.0.1:3987';
let srv;
before(async () => {
  srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(import.meta.dirname, '..', 'server.js')], { env: { ...process.env, DATA_DIR: dir, PORT: '3987', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'owner-pass-123' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(ok => srv.stdout.on('data', d => String(d).includes('실행 중') && ok()));
});
after(() => { srv.kill(); rmSync(dir, { recursive: true, force: true }); });

const post = (path, data, cookie = '', h = {}) => fetch(B + path, { method: 'POST', redirect: 'manual', headers: { cookie, ...h }, body: new URLSearchParams(data) });
const text = async (path, cookie = '') => (await fetch(B + path, { headers: { cookie } })).text();
async function login(email, password) {
  const r = await post('/admin/login', { email, password }); assert.equal(r.status, 303);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return { cookie, csrf: /name="csrf" value="([^"]+)"/.exec(await text('/admin', cookie))[1] };
}
const art = { title: '테스트 <b>기사</b>', sub: 'center-news', summary: '요약', body: '본문 <script>x</script>\n\n[나쁜 링크](javascript:alert(1))' };

test('메뉴와 화면의 모든 내부 링크가 열린다', async () => {
  const seen = new Set(['/']), todo = ['/'];
  while (todo.length) {
    const p = todo.pop(), r = await fetch(B + p); assert.equal(r.status, 200, p);
    if (!r.headers.get('content-type').includes('html')) continue;
    for (const m of (await r.text()).matchAll(/(?:href|src)="(\/[^"#]*)/g)) { const u = m[1].replaceAll('&amp;', '&'); if (!u.startsWith('/admin') && !seen.has(u)) { seen.add(u); todo.push(u); } }
  }
  assert.ok(seen.size > 60);
});
test('엑셀 1단계 메뉴만 보인다', async () => {
  const h = await text('/');
  for (const s of ['창업보육센터 뉴스', '입주기업 모집', '창보매가 된다', '창업보육센터 탐방']) assert.ok(h.includes(s));
  assert.ok(!h.includes('창업·스타트업')); assert.equal((await fetch(B + '/c/startup')).status, 404);
});
test('편집자는 발행할 수 없고, 대표자는 확인 표시 후에만 발행한다', async () => {
  const o = await login('owner@example.com', 'owner-pass-123');
  assert.equal((await post('/admin/users', { csrf: o.csrf, name: '편집자', email: 'ed@example.com', password: 'editor-pass-1', role: 'editor' }, o.cookie)).status, 303);
  const e = await login('ed@example.com', 'editor-pass-1');
  assert.equal((await post('/admin/articles/new', { ...art, csrf: e.csrf, act: 'approve', checked: 1 }, e.cookie)).status, 403);
  const r = await post('/admin/articles/new', { ...art, csrf: e.csrf, act: 'submit' }, e.cookie), id = /articles\/(\d+)/.exec(r.headers.get('location'))[1];
  assert.equal((await fetch(B + '/a/' + id)).status, 404);
  assert.equal((await post('/admin/articles/' + id, { ...art, csrf: o.csrf, act: 'approve' }, o.cookie)).status, 422);
  assert.equal((await post('/admin/articles/' + id, { ...art, csrf: 'x', act: 'approve', checked: 1 }, o.cookie)).status, 403);
  assert.equal((await post('/admin/articles/' + id, { ...art, csrf: o.csrf, act: 'approve', checked: 1 }, o.cookie)).status, 303);
  const h = await text('/a/' + id);
  assert.ok(h.includes('테스트 &lt;b&gt;기사') && !h.includes('<script>x') && !h.includes('href="javascript'));
  assert.equal((await post('/admin/articles/' + id, { ...art, csrf: e.csrf }, e.cookie)).status, 403);
  assert.equal((await fetch(B + '/admin/settings', { headers: { cookie: e.cookie } })).status, 403);
  assert.ok((await text('/rss.xml')).includes('/a/' + id));
  assert.equal((await post('/admin/samples/delete', { csrf: e.csrf }, e.cookie)).status, 403);
  assert.equal((await post('/admin/samples/delete', { csrf: o.csrf }, o.cookie)).status, 303);
  const home = await text('/'); assert.ok(home.includes('테스트') && !home.includes('class="sample"'));
  await post('/admin/articles/' + id, { ...art, csrf: o.csrf, act: 'unpublish' }, o.cookie);
  assert.equal((await fetch(B + '/a/' + id)).status, 404); assert.equal((await fetch(B + '/')).status, 200);
  await post('/admin/settings', { csrf: o.csrf, phase: '3', regNo: '테스트-등록번호' }, o.cookie);
  const h3 = await text('/'); assert.ok(h3.includes('창업·스타트업') && h3.includes('테스트-등록번호'));
});
test('구독, 해지, 필진 신청이 관리자 화면에 접수된다', async () => {
  const o = await login('owner@example.com', 'owner-pass-123');
  assert.equal((await post('/subscribe', { email: 'a@example.com' })).status, 422);
  assert.equal((await post('/subscribe', { email: 'a@example.com', agree: 1 })).status, 303);
  assert.ok((await text('/admin/subscribers.csv', o.cookie)).includes('a@example.com'));
  await post('/unsubscribe', { email: 'a@example.com' });
  assert.ok(!(await text('/admin/subscribers.csv', o.cookie)).includes('a@example.com'));
  assert.equal((await post('/contact/writer', { name: '홍길동', email: 'w@example.com', field: '창업보육', mode: '정기 기고형', message: '칼럼 주제', agree: 1 })).status, 303);
  assert.equal((await post('/contact/tip', { name: '봇', email: 'b@example.com', message: '광고', agree: 1, website: 'x' })).status, 303);
  const h = await text('/admin/inbox', o.cookie); assert.ok(h.includes('홍길동') && !h.includes('b@example.com'));
});
test('사진 형식과 외부 요청을 검사한다', async () => {
  const o = await login('owner@example.com', 'owner-pass-123'), up = b => fetch(B + '/admin/upload', { method: 'POST', headers: { cookie: o.cookie, 'x-csrf': o.csrf }, body: b });
  assert.equal((await up('<svg onload=alert(1)>')).status, 415);
  const r = await up(Buffer.from('89504e470d0a1a0a00', 'hex')); assert.equal((await fetch(B + (await r.json()).url)).status, 200);
  assert.equal((await fetch(B + '/admin', { redirect: 'manual' })).status, 303);
  assert.equal((await fetch(B + '/%E0%A4')).status, 404);
  assert.equal((await fetch(B + '/uploads/..%2fbinews.db')).status, 404);
});
