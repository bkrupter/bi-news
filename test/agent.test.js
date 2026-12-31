import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mirror, calls, log } from './mirror.js';

const dir = mkdtempSync(join(tmpdir(), 'binews-')), B = 'http://127.0.0.1:3988';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'binews-'));
const G = await import('../lib/agent.js');
let srv, m, mode = 'ok', cookie, csrf;
const reply = a => ({ body: { stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 500 }, content: [{ type: 'text', text: JSON.stringify(a) }] } });
before(async () => {
  m = await mirror(3989, j => {
    if (mode === '401') return { status: 401, body: { error: { message: 'bad key' } } };
    if (mode === 'broken') return { body: { stop_reason: 'schema_enforcement_failed', content: [] } };
    return reply({ usable: true, reason: '', sub: 'center-news', title: '초안 ' + calls.length, summary: '요약', facts: ['지원 규모: 987억원'], body: '본문 <b>x</b>', org: '', region: '', deadline: '', check: [] });
  });
  srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(import.meta.dirname, '..', 'server.js')], { env: { ...process.env, DATA_DIR: dir, PORT: '3988', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'owner-pass-123', ANTHROPIC_API_KEY: '', AGENT_MIRROR: 'http://127.0.0.1:3989', AGENT_API_URL: 'http://127.0.0.1:3989/v1/messages' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(ok => srv.stdout.on('data', d => String(d).includes('실행 중') && ok()));
  const r = await fetch(B + '/admin/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ email: 'owner@example.com', password: 'owner-pass-123' }) });
  cookie = r.headers.get('set-cookie').split(';')[0]; csrf = /name="csrf" value="([^"]+)"/.exec(await page('/admin'))[1];
});
after(() => { srv.kill(); m.close(); rmSync(dir, { recursive: true, force: true }); rmSync(process.env.DATA_DIR, { recursive: true, force: true }); });
const page = async p => (await fetch(B + p, { headers: { cookie } })).text();
const post = (p, d = {}) => fetch(B + p, { method: 'POST', redirect: 'manual', headers: { cookie }, body: new URLSearchParams({ csrf, ...d }) });
const sql = s => { const d = new DatabaseSync(join(dir, 'binews.db')); try { return d.prepare(s).all(); } finally { d.close(); } };
const go = async p => { assert.equal((await post(p)).status, 303); for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 50)); if (!(await page('/admin/agent')).includes('작업 중…')) return; } assert.fail('끝나지 않음'); };
const conf = d => post('/admin/agent', { agentOn: '0', agentTimes: '16,7, 12, 99', agentDaily: '10', agentModel: 'claude-sonnet-5-6', ...d });

test('키가 없으면 자료만 모으고, 지난 소식은 제외한다', async () => {
  await go('/admin/agent/run');
  assert.deepEqual(sql('SELECT id,error FROM agent_sources WHERE error<>\'\''), []); assert.equal(calls.length, 0);
  const it = sql('SELECT * FROM agent_items'), by = s => it.find(i => i.source === s && i.status === 'new');
  assert.equal(it.length, 9); assert.equal(it.find(i => i.title === '옛 공고').status, 'skip'); assert.ok(!it.some(i => i.title === '배너'));
  assert.equal(by('mss').date.length, 10); assert.equal(by('semas-news').date.length, 10); assert.equal(by('bizinfo').key, 'NEWS_1276'); assert.equal(by('kstartup').org, '창업진흥원');
  assert.equal(by('binet-jobs').org, '한빛대학교 창업보육센터'); assert.equal(by('binet-jobs').title, '창업보육 매니저 채용 공고 모…'); assert.ok(by('sbiz24').text.includes('7707'));
});
test('키는 화면에 보이지 않고 권한이 제한된 파일에 저장된다', async () => {
  assert.equal((await conf({ key: 'wrong' })).status, 422);
  assert.equal((await conf({ key: 'sk-ant-test-1234' })).status, 303);
  const h = await page('/admin/agent'); assert.ok(!h.includes('sk-ant-test') && h.includes('7, 12, 16'));
  assert.equal(statSync(join(dir, 'anthropic-key.txt')).mode & 0o777, 0o600); assert.equal(sql("SELECT 1 FROM settings WHERE value LIKE 'sk-ant%'").length, 0);
});
test('키 오류는 자료를 실패로 만들지 않는다', async () => {
  mode = '401'; await go('/admin/agent/run'); assert.equal(sql("SELECT 1 FROM agent_items WHERE status='fail' OR tries>0").length, 0);
  assert.ok((await page('/admin/agent')).includes('API 키가 맞지 않습니다'));
});
test('초안은 승인 대기로만 올라가고, 중복과 빈 자료는 제외되며, 지어낸 숫자를 알려준다', async () => {
  mode = 'ok'; calls.length = 0; await go('/admin/agent/run');
  const a = sql("SELECT * FROM articles WHERE sample=0"); assert.equal(a.length, 6); assert.ok(a.every(x => x.status === 'review' && x.ai === 1 && x.published === null && x.source_url));
  const dup = sql("SELECT note FROM agent_items WHERE note LIKE '이미 다룬%'"); assert.equal(dup.length, 1);
  assert.ok(sql("SELECT note FROM agent_items WHERE source='semas-news'")[0].note.includes('너무 짧습니다'));
  assert.ok(!log.some(u => u.includes('/afile')), 'robots.txt가 막은 첨부는 받지 않는다');
  const c = calls[0]; assert.equal(c.h['x-api-key'], 'sk-ant-test-1234'); assert.equal(c.j.model, 'claude-sonnet-5-6');
  assert.ok(calls.some(c => c.j.messages[0].content.at(-1).text.includes('SURVEY PDF 7788')) || sql("SELECT note FROM agent_items WHERE note LIKE '%poppler%'").length);
  assert.ok(calls.some(c => c.j.messages[0].content[0].type === 'image'));
  const k = a.find(x => x.source_name.startsWith('K-Startup')), h = await page('/admin/articles/' + k.id);
  assert.ok(h.includes('원문에서 찾지 못한 숫자: 987') && h.includes('AI 에이전트가 쓴 초안')); assert.equal((await fetch(B + '/a/' + k.id)).status, 404);
  calls.length = 0; await go('/admin/agent/run'); assert.equal(calls.length, 0, '같은 자료로 다시 쓰지 않는다');
});
test('형식이 깨진 응답은 실패로 남고 기사가 되지 않는다', async () => {
  mode = 'broken'; const id = sql("SELECT id FROM agent_items WHERE title='옛 공고'")[0].id, n = sql('SELECT count(*) n FROM articles')[0].n;
  await go('/admin/agent/' + id); assert.equal(sql('SELECT status FROM agent_items WHERE id=' + id)[0].status, 'fail'); assert.equal(sql('SELECT count(*) n FROM articles')[0].n, n);
});
test('편집자와 외부인은 에이전트를 쓸 수 없다', async () => {
  assert.equal((await fetch(B + '/admin/agent/run', { method: 'POST', redirect: 'manual', body: 'x=1' })).status, 401);
  await post('/admin/users', { name: '편집', email: 'e@example.com', password: 'editor-pass-1', role: 'editor' });
  const r = await fetch(B + '/admin/login', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ email: 'e@example.com', password: 'editor-pass-1' }) });
  assert.equal((await fetch(B + '/admin/agent', { headers: { cookie: r.headers.get('set-cookie').split(';')[0] } })).status, 403);
});
test('숫자 대조와 실행 시각 계산', () => {
  assert.deepEqual(G.unknownNumbers('2027년 1월 6일 16시, 2,104조원, 0.62%p, 35억원', "'27.1.6.(수) 16시 2,104조원 0.62%p"), ['35']);
  assert.ok(G.similar('2027년 소상공인 고용보험료 지원사업 모집 공고', '2027년 [소상공인 고용보험료 지원사업] 소상공인 모집 공고') > .6);
  assert.ok(G.similar('제조 창업 활성화 지원사업 주관기관 모집 공고', '글로벌스타트업페스티벌(컴업) 주관기관 모집 공고') < .6);
  assert.equal(G.due(6, '2027-01-02', [7, 12, 16], '2027-01-01 16'), null);
  assert.deepEqual(G.due(13, '2027-01-02', [7, 12, 16], '2027-01-02 07'), { slot: '2027-01-02 12', share: 2 / 3 });
  assert.equal(G.due(13, '2027-01-02', [7, 12, 16], '2027-01-02 12'), null);
});
