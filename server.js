import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { q, tx, db, now, today, init, settings, saveSettings, hash, verify, DATA } from './lib/db.js';
import { menu, INQUIRY, WRITER_FIELDS, WRITER_MODES } from './lib/config.js';
import { esc } from './lib/html.js';
import * as V from './lib/views.js';
import * as A from './lib/admin.js';
import * as G from './lib/agent.js';

const PORT = +process.env.PORT || 3000, PROXY = process.env.TRUST_PROXY === '1', PUB = join(import.meta.dirname, 'public');
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8' };
const STATIC = new Map();
for (const d of ['', 'fonts/']) for (const f of readdirSync(join(PUB, d))) if (TYPES[extname(f)]) STATIC.set('/static/' + d + f, { type: TYPES[extname(f)], buf: readFileSync(join(PUB, d, f)) });
const VER = createHash('sha1').update(['site.css', 'site.js', 'admin.css', 'admin.js'].map(f => STATIC.get('/static/' + f)?.buf.toString()).join()).digest('hex').slice(0, 8);
init();

class Http extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const clean = (s, n = 300) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
const multi = (s, n = 100000) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);
const isEmail = s => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(s) && s.length <= 120;

// 짧은 시간에 반복되는 요청 제한 (메모리에만 보관)
const hits = new Map();
function limited(key, max, ms) {
  const t = Date.now(), h = hits.get(key);
  if (!h || h.until < t) { hits.set(key, { n: 1, until: t + ms }); return false; }
  return ++h.n > max;
}
setInterval(() => { const t = Date.now(); for (const [k, h] of hits) if (h.until < t) hits.delete(k); }, 6e4).unref();

function readBody(req, max) {
  return new Promise((ok, no) => { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(new Http(413, '보낸 내용이 너무 큽니다.')); req.resume(); req.removeAllListeners('data'); } else b.push(c); }); req.on('end', () => ok(Buffer.concat(b))); req.on('error', no); });
}
const form = async req => Object.fromEntries(new URLSearchParams((await readBody(req, 1e6)).toString()));

const LIVE = `status='published'`;
const subsIn = m => `sub IN(${m.flatMap(c => c.subs).map(s => `'${s.slug}'`).join()})`;
function sidebar(c) {
  const live = `${LIVE} AND ${subsIn(c.menu)}`, t = today();
  const open = db.prepare(`SELECT sub,count(*) n FROM articles WHERE ${live} AND deadline>=? GROUP BY sub`).all(t);
  const n = slugs => open.filter(o => slugs.includes(o.sub)).reduce((s, o) => s + o.n, 0);
  const cat = s => c.menu.find(m => m.slug === s)?.subs.map(x => x.slug) || [];
  return {
    open: db.prepare(`SELECT * FROM articles WHERE ${live} AND deadline>=? ORDER BY deadline,id LIMIT 5`).all(t),
    counts: [[n(cat('policy')), '지원사업', '/c/policy'], [n(['recruit']), '입주 모집', '/c/incubation/recruit'], [n(cat('jobs')), '채용', '/c/jobs/manager-jobs']],
    popular: db.prepare(`SELECT * FROM articles WHERE ${live} ORDER BY published>? DESC, views DESC, published DESC LIMIT 5`).all(new Date(Date.now() - 30 * 864e5).toISOString()),
    latest: db.prepare(`SELECT * FROM articles WHERE ${live} ORDER BY published DESC LIMIT 6`).all(),
  };
}
function homeData(c) {
  const all = db.prepare(`SELECT * FROM articles WHERE ${LIVE} AND placement<>'none' AND ${subsIn(c.menu)} ORDER BY published DESC LIMIT 300`).all();
  const col = c.menu.find(m => m.slug === 'column')?.subs.map(s => s.slug) || [], used = new Set();
  const news = all.filter(a => !col.includes(a.sub));
  const take = a => (a && used.add(a.id), a);
  const lead = take(all.find(a => a.placement === 'lead') || news[0]);
  const sides = all.filter(a => a.placement === 'side' && !used.has(a.id)).slice(0, 3); sides.forEach(take);
  for (const a of news) if (sides.length < 3 && !used.has(a.id)) sides.push(take(a));
  const main = news.filter(a => !used.has(a.id)).slice(0, 7); main.forEach(take);
  const blocks = c.menu.map(m => {
    const own = all.filter(a => m.subs.some(s => s.slug === a.sub)), fresh = own.filter(a => !used.has(a.id));
    const [top, ...more] = [...fresh, ...own.filter(a => used.has(a.id))].slice(0, 5);
    return { ...m, items: top ? [top, ...more.sort((a, b) => a.published < b.published ? 1 : -1)] : [] };
  });
  return { lead, sides, main, blocks, columns: all.filter(a => col.includes(a.sub) && a !== lead).slice(0, 6), ...sidebar(c) };
}
function paged(where, args, page, size = 12) {
  const total = db.prepare(`SELECT count(*) n FROM articles WHERE ${where}`).get(...args).n, pages = Math.max(1, Math.ceil(total / size));
  page = Math.min(Math.max(1, page | 0), pages);
  return { total, pages, page, items: db.prepare(`SELECT * FROM articles WHERE ${where} ORDER BY coalesce(published,updated) DESC,id DESC LIMIT ? OFFSET ?`).all(...args, size, (page - 1) * size) };
}
const like = s => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';

async function route(req, res, c) {
  const { path, url, post } = c, p = path.split('/').slice(1).map(decodeURIComponent);
  if (post && (req.headers['sec-fetch-site'] === 'cross-site')) throw new Http(403, '다른 사이트에서 보낸 요청은 처리하지 않습니다.');
  if (p[0] === 'admin') return admin(req, res, c, p);
  if (path === '/healthz') return res.send('ok', 'text/plain');
  if (path === '/') return res.send(V.home(c, homeData(c)));
  if (p[0] === 'c' && p.length <= 3) {
    const cat = c.menu.find(m => m.slug === p[1]), sub = p[2] && cat?.subs.find(s => s.slug === p[2]);
    if (!cat || (p[2] && !sub)) throw new Http(404);
    const s = (sub ? [sub] : cat.subs).map(x => x.slug);
    return res.send(V.list(c, { ...sidebar(c), ...paged(`${LIVE} AND sub IN(${s.map(() => '?')})`, s, url.searchParams.get('page')) }, cat, sub || null));
  }
  if (p[0] === 'a' && p.length === 2) {
    const a = /^\d{1,12}$/.test(p[1]) && q(`SELECT * FROM articles WHERE id=? AND ${LIVE}`).get(+p[1]);
    if (!a) throw new Http(404);
    if (req.method === 'GET' && !/bot|crawl|spider|slurp|yeti/i.test(req.headers['user-agent'] || 'bot') && !limited(`v${c.ip}:${a.id}`, 1, 18e5)) q('UPDATE articles SET views=views+1 WHERE id=?').run(a.id);
    return res.send(V.article(c, a, { ...sidebar(c), related: q(`SELECT * FROM articles WHERE sub=? AND id<>? AND ${LIVE} ORDER BY published DESC LIMIT 5`).all(a.sub, a.id) }));
  }
  if (path === '/search') {
    const s = clean(url.searchParams.get('q'), 60), l = like(s);
    const d = s ? paged(`${LIVE} AND (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR org LIKE ? ESCAPE '\\' OR author LIKE ? ESCAPE '\\')`, [l, l, l, l, l], url.searchParams.get('page')) : { items: [], total: 0, pages: 1, page: 1 };
    return res.send(V.search(c, { ...d, q: s }));
  }
  if (path === '/about') return res.send(V.about(c));
  if (path === '/terms') return res.send(V.policy(c, 'terms', '이용약관'));
  if (path === '/privacy') return res.send(V.policy(c, 'privacy', '개인정보처리방침'));
  if (path === '/youth') return res.send(V.policy(c, 'youth', '청소년보호정책'));
  if (path === '/writers') return res.send(V.writers(c));
  if (p[0] === 'contact' && p.length === 2 && Object.hasOwn(INQUIRY, p[1])) {
    const kind = p[1], view = (b, e) => kind === 'writer' ? V.writers(c, b, e) : V.contact(c, kind, b, e);
    if (!post) return kind === 'writer' ? res.go('/writers') : res.send(view());
    const b = await form(req), v = { name: clean(b.name, 60), email: clean(b.email, 120).toLowerCase(), phone: clean(b.phone, 40), org: clean(b.org, 100), field: '', mode: '', message: multi(b.message, 5000) };
    if (kind === 'writer') { v.field = WRITER_FIELDS.includes(b.field) ? b.field : ''; v.mode = WRITER_MODES.some(m => m[0] === b.mode) ? b.mode : ''; }
    const err = !v.name || !v.message ? '이름과 내용을 입력해 주세요.' : !isEmail(v.email) ? '이메일 주소를 확인해 주세요.' : !b.agree ? '개인정보 수집에 동의해야 접수할 수 있습니다.' : kind === 'writer' && (!v.field || !v.mode) ? '전문 분야와 참여 방식을 선택해 주세요.' : '';
    if (err) return res.send(view(v, err), 0, 422);
    if (!b.website) {
      if (limited('f' + c.ip, 8, 36e5)) return res.send(view(v, '짧은 시간에 여러 번 접수했습니다. 잠시 뒤 다시 시도해 주세요.'), 0, 429);
      q('INSERT INTO inbox(kind,name,email,phone,org,field,mode,message,at) VALUES(?,?,?,?,?,?,?,?,?)').run(kind, v.name, v.email, v.phone, v.org, v.field, v.mode, v.message, now());
    }
    return res.go('/thanks');
  }
  if (path === '/thanks') return res.send(V.message(c, '접수했습니다', '담당자가 내용을 확인한 뒤 입력하신 이메일로 연락드립니다.'));
  if (path === '/subscribe') {
    if (!post) return res.send(V.subscribe(c));
    const b = await form(req), e = clean(b.email, 121).toLowerCase();
    if (!isEmail(e) || !b.agree) return res.send(V.subscribe(c, isEmail(e) ? '수신과 수집에 동의해야 구독할 수 있습니다.' : '이메일 주소를 확인해 주세요.'), 0, 422);
    if (!b.website) {
      if (limited('s' + c.ip, 8, 36e5)) return res.send(V.subscribe(c, '잠시 뒤 다시 시도해 주세요.'), 0, 429);
      q('INSERT OR IGNORE INTO subscribers(email,at) VALUES(?,?)').run(e, now());
    }
    return res.go('/subscribed');
  }
  if (path === '/subscribed') return res.send(V.message(c, '구독을 신청했습니다', '다음 뉴스레터부터 이메일로 보내드립니다.'));
  if (path === '/unsubscribe') {
    if (!post) return res.send(V.unsubscribe(c, clean(url.searchParams.get('email'), 120)));
    if (limited('u' + c.ip, 20, 36e5)) throw new Http(429, '잠시 뒤 다시 시도해 주세요.');
    q('DELETE FROM subscribers WHERE email=?').run(clean((await form(req)).email, 120).toLowerCase());
    return res.send(V.message(c, '구독을 해지했습니다', '입력하신 이메일 주소를 구독자 명단에서 삭제했습니다.'));
  }
  if (path === '/robots.txt') return res.send(`User-agent: *\nDisallow: /admin\nDisallow: /search\nSitemap: ${c.set.siteUrl}/sitemap.xml\n`, 'text/plain; charset=utf-8');
  if (path === '/sitemap.xml') {
    const u = ['/', '/about', '/writers', ...c.menu.flatMap(m => ['/c/' + m.slug, ...m.subs.map(s => `/c/${m.slug}/${s.slug}`)])].map(x => `<url><loc>${esc(c.set.siteUrl + x)}</loc></url>`);
    for (const a of q(`SELECT id,updated FROM articles WHERE ${LIVE} AND sample=0 ORDER BY published DESC LIMIT 40000`).all()) u.push(`<url><loc>${esc(c.set.siteUrl)}/a/${a.id}</loc><lastmod>${a.updated}</lastmod></url>`);
    return res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.join('')}</urlset>`, 'application/xml; charset=utf-8');
  }
  if (path === '/rss.xml') {
    const x = q(`SELECT * FROM articles WHERE ${LIVE} AND sample=0 ORDER BY published DESC LIMIT 30`).all().map(a => { const l = esc(`${c.set.siteUrl}/a/${a.id}`); return `<item><title>${esc(a.title)}</title><link>${l}</link><guid>${l}</guid><description>${esc(a.summary)}</description><pubDate>${new Date(a.published).toUTCString()}</pubDate></item>`; });
    return res.send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>BI-NEWS.COM</title><link>${esc(c.set.siteUrl)}</link><description>${esc(c.set.tagline)}</description><language>ko</language>${x.join('')}</channel></rss>`, 'application/rss+xml; charset=utf-8');
  }
  throw new Http(404);
}

const sniff = b => b.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? '.jpg' : b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? '.png' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? '.webp' : /^GIF8[79]a/.test(b.toString('latin1', 0, 6)) ? '.gif' : null;
const sid = req => createHash('sha256').update(/(?:^|;\s*)bsid=([\w-]+)/.exec(req.headers.cookie || '')?.[1] || '').digest('hex');
const DUMMY = hash('dummy');

async function admin(req, res, c, p) {
  const { path, url, post } = c;
  res.setHeader('Cache-Control', 'no-store');
  c.user = q('SELECT u.id,u.name,u.email,u.role,s.csrf FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires>?').get(sid(req), Date.now());
  c.menu = menu(3); c.names = Object.fromEntries(c.menu.flatMap(m => m.subs.map(s => [s.slug, `${m.name} > ${s.name}`])));
  c.flash = { saved: '저장했습니다.', submit: '승인을 요청했습니다.', approve: '승인하고 발행했습니다.', reject: '반려했습니다.', unpublish: '발행을 취소했습니다.', deleted: '삭제했습니다.', pw: '비밀번호를 바꿨습니다.', user: '계정을 만들었습니다.', run: '작업을 시작했습니다.', busy: '이미 작업하고 있습니다.' }[url.searchParams.get('ok')];
  if (path === '/admin/login') {
    if (c.user) return res.go('/admin');
    if (!post) return res.send(A.login(c));
    const b = await form(req), email = clean(b.email, 120).toLowerCase();
    if (limited('l' + c.ip, 10, 9e5)) return res.send(A.login(c, '로그인 시도가 많습니다. 15분 뒤 다시 시도하세요.', email), 0, 429);
    const u = q('SELECT * FROM users WHERE email=?').get(email);
    if (!verify(String(b.password || '').slice(0, 200), u ? u.pass : DUMMY) || !u) return res.send(A.login(c, '이메일 또는 비밀번호가 맞지 않습니다.', email), 0, 401);
    const t = randomBytes(32).toString('base64url');
    q('INSERT INTO sessions VALUES(?,?,?,?)').run(createHash('sha256').update(t).digest('hex'), u.id, randomBytes(18).toString('base64url'), Date.now() + 12 * 36e5);
    hits.delete('l' + c.ip);
    res.setHeader('Set-Cookie', `bsid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${c.https ? '; Secure' : ''}`);
    return res.go('/admin');
  }
  if (!c.user) { if (post) throw new Http(401, '로그인이 필요합니다. 새 창에서 로그인한 뒤 다시 시도하세요.'); return res.go('/admin/login'); }
  const own = c.user.role === 'owner', needOwner = () => { if (!own) throw new Http(403, '대표자만 할 수 있는 작업입니다.'); };
  const guard = t => { if (t !== c.user.csrf) throw new Http(403, '화면이 오래되었습니다. 새로 고친 뒤 다시 시도하세요.'); };
  if (path === '/admin/upload' && post) {
    guard(req.headers['x-csrf']);
    const b = await readBody(req, 8e6), ext = sniff(b);
    if (!ext) throw new Http(415, 'JPG, PNG, WEBP, GIF 사진만 올릴 수 있습니다.');
    const n = today().replaceAll('-', '') + '-' + randomBytes(8).toString('hex') + ext;
    writeFileSync(join(DATA, 'uploads', n), b);
    return res.send(JSON.stringify({ url: '/uploads/' + n }), 'application/json');
  }
  const b = post ? await form(req) : null;
  if (post) guard(b.csrf);
  if (path === '/admin/logout' && post) { q('DELETE FROM sessions WHERE id=?').run(sid(req)); return res.go('/admin/login'); }
  if (path === '/admin') return res.send(A.dash(c, {
    n: Object.fromEntries(q('SELECT status,count(*) n FROM articles GROUP BY status').all().map(r => [r.status, r.n])),
    inbox: q('SELECT count(*) n FROM inbox WHERE done=0').get().n, subs: q('SELECT count(*) n FROM subscribers').get().n, samples: q('SELECT count(*) n FROM articles WHERE sample=1').get().n,
    review: q(`SELECT * FROM articles WHERE status='review' ORDER BY updated`).all(), recent: q(`SELECT * FROM articles WHERE status<>'review' ORDER BY updated DESC LIMIT 8`).all() }));
  if (path === '/admin/samples/delete' && post) { needOwner(); q('DELETE FROM articles WHERE sample=1').run(); return res.go('/admin?ok=deleted'); }
  if (path === '/admin/password') {
    if (!post) return res.send(A.password(c));
    if (limited('p' + c.user.id, 10, 9e5)) return res.send(A.password(c, '잠시 뒤 다시 시도하세요.'), 0, 429);
    if (!verify(b.old || '', q('SELECT pass FROM users WHERE id=?').get(c.user.id).pass)) return res.send(A.password(c, '현재 비밀번호가 맞지 않습니다.'), 0, 422);
    if ((b.password || '').length < 10) return res.send(A.password(c, '새 비밀번호는 10자 이상이어야 합니다.'), 0, 422);
    q('UPDATE users SET pass=? WHERE id=?').run(hash(b.password), c.user.id);
    q('DELETE FROM sessions WHERE user_id=? AND id<>?').run(c.user.id, sid(req));
    return res.go('/admin?ok=pw');
  }
  if (p[1] === 'users') {
    needOwner();
    const view = (e, s) => res.send(A.users(c, q('SELECT * FROM users ORDER BY id').all(), e), 0, s);
    if (!post) return view();
    if (p[2]) { if (+p[2] !== c.user.id) q('DELETE FROM users WHERE id=?').run(+p[2]); return res.go('/admin/users?ok=deleted'); }
    const e = clean(b.email, 120).toLowerCase();
    if (!isEmail(e) || !clean(b.name) || (b.password || '').length < 10) return view('이름과 이메일을 확인하고, 비밀번호를 10자 이상 입력하세요.', 422);
    if (q('SELECT 1 FROM users WHERE email=?').get(e)) return view('이미 등록된 이메일입니다.', 422);
    q('INSERT INTO users(email,name,role,pass,created) VALUES(?,?,?,?,?)').run(e, clean(b.name, 40), b.role === 'owner' ? 'owner' : 'editor', hash(b.password), now());
    return res.go('/admin/users?ok=user');
  }
  if (path === '/admin/settings') {
    needOwner();
    if (!post) return res.send(A.settings(c));
    const o = {};
    for (const [, f] of A.SETTING_GROUPS) for (const [k, , t] of f) if (k in b) o[k] = t && t !== 'phase' ? multi(b[k]) : clean(b[k]);
    if (!['1', '2', '3'].includes(o.phase)) delete o.phase;
    if (o.siteUrl) o.siteUrl = o.siteUrl.replace(/\/+$/, '');
    for (const i of [1, 2, 3]) if (!/^(\/(?!\/)|https?:\/\/)/.test(o[`card${i}Url`] || '')) delete o[`card${i}Url`];
    saveSettings(o); return res.go('/admin/settings?ok=saved');
  }
  if (p[1] === 'agent') {
    needOwner();
    if (!post) return res.send(A.agent(c, G.status(), G.MODELS));
    if (p[2]) {
      if (G.running) return res.go('/admin/agent?ok=busy');
      if (p[2] !== 'run' && !q("SELECT 1 FROM agent_items WHERE id=? AND status<>'done'").get(+p[2] || 0)) throw new Http(404);
      G.run(p[2] === 'run' ? '직접 실행' : '한 건 작성', p[2] === 'run' ? {} : { only: +p[2] });
      return res.go('/admin/agent?ok=run');
    }
    const key = clean(b.key, 300), hours = [...new Set(String(b.agentTimes || '').match(/\d+/g)?.map(Number).filter(h => h < 24))].sort((x, y) => x - y);
    if (key && !/^sk-ant-[\w-]+$/.test(key)) throw new Http(422, 'API 키는 sk-ant-로 시작해야 합니다. 뒤로 가서 다시 입력하세요.');
    if (key || b.delkey) G.saveKey(key);
    saveSettings({ agentOn: b.agentOn === '1' ? '1' : '0', agentTimes: hours.join(', ') || '7', agentDaily: String(Math.min(30, Math.max(1, parseInt(b.agentDaily) || 10))), agentModel: G.MODELS[b.agentModel] ? b.agentModel : c.set.agentModel });
    return res.go('/admin/agent?ok=saved');
  }
  if (p[1] === 'inbox') {
    if (post) { if (b.act === 'delete') q('DELETE FROM inbox WHERE id=?').run(+p[2]); else q('UPDATE inbox SET done=1-done WHERE id=?').run(+p[2]); return res.go('/admin/inbox?ok=' + (b.act === 'delete' ? 'deleted' : 'saved')); }
    const k = url.searchParams.get('kind') || '';
    return res.send(A.inbox(c, q(`SELECT * FROM inbox WHERE ?1='' OR kind=?1 ORDER BY done,id DESC LIMIT 500`).all(k), k));
  }
  if (path === '/admin/subscribers.csv') {
    const cell = s => '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
    res.setHeader('Content-Disposition', 'attachment; filename="subscribers.csv"');
    return res.send('\ufeff이메일,신청일,구독 해지 주소\r\n' + q('SELECT * FROM subscribers ORDER BY id').all().map(s => [s.email, V.ymd(s.at), `${c.set.siteUrl}/unsubscribe?email=${encodeURIComponent(s.email)}`].map(cell).join()).join('\r\n'), 'text/csv; charset=utf-8');
  }
  if (p[1] === 'subscribers') {
    if (post && p[3] === 'delete') { q('DELETE FROM subscribers WHERE id=?').run(+p[2]); return res.go('/admin/subscribers?ok=deleted'); }
    return res.send(A.subscribers(c, q('SELECT * FROM subscribers ORDER BY id DESC').all()));
  }
  if (path === '/admin/articles') {
    const g = k => clean(url.searchParams.get(k), 60), status = g('status'), sub = g('sub'), s = g('q'), w = ['1=1'], v = [];
    if (status) { w.push('status=?'); v.push(status); } if (sub) { w.push('sub=?'); v.push(sub); } if (s) { w.push(`title LIKE ? ESCAPE '\\'`); v.push(like(s)); }
    return res.send(A.articles(c, { ...paged(w.join(' AND '), v, url.searchParams.get('page'), 30), status, sub, q: s, qs: new URLSearchParams({ status, sub, q: s }) + '&' }));
  }
  if (p[1] === 'articles' && p[2]) {
    const isNew = p[2] === 'new', old = isNew ? null : q('SELECT * FROM articles WHERE id=?').get(+p[2] || 0);
    if (!isNew && !old) throw new Http(404);
    if (p[3] === 'preview') return res.send(V.article({ ...c, menu: menu(3) }, old, { ...sidebar(c), related: [] }, true));
    c.ai = old && old.status !== 'published' ? q('SELECT url,note FROM agent_items WHERE article_id=?').get(old.id) : null;
    const hist = old ? q('SELECT * FROM history WHERE article_id=? ORDER BY id DESC').all(old.id) : [];
    if (!post) return res.send(A.edit(c, old || { author: '편집국', ai: 0, status: 'draft', placement: 'auto' }, hist));
    if (old?.status === 'published') needOwner();
    const act = b.act || 'save';
    if (['approve', 'reject', 'unpublish'].includes(act)) needOwner();
    if (act === 'delete' && old) { q('DELETE FROM articles WHERE id=?').run(old.id); return res.go('/admin/articles?ok=deleted'); }
    const n = { sub: clean(b.sub), title: clean(b.title, 200), summary: clean(b.summary, 400), facts: multi(b.facts, 3000), body: multi(b.body), author: clean(b.author, 60) || '편집국', affil: clean(b.affil, 100), org: clean(b.org, 100), region: clean(b.region, 40),
      deadline: /^\d{4}-\d\d-\d\d$/.test(b.deadline) ? b.deadline : '', source_name: clean(b.source_name, 200), source_url: clean(b.source_url, 1000), image: clean(b.image, 1000), caption: clean(b.caption, 300), ai: b.ai ? 1 : 0,
      placement: ['lead', 'side', 'none'].includes(b.placement) ? b.placement : 'auto', correction: multi(b.correction ?? old?.correction, 2000) };
    const err = !n.title ? '제목을 입력하세요.' : !c.names[n.sub] ? '분류를 선택하세요.' : n.source_url && !/^https?:\/\//.test(n.source_url) ? '원문 주소는 https://로 시작해야 합니다.' : n.image && !/^(\/uploads\/|https:\/\/)/.test(n.image) ? '대표 사진은 사진 올리기로 등록하거나 https:// 주소를 넣으세요.' : ['approve', 'submit'].includes(act) && (!n.body || !n.summary) ? '요약문과 본문을 모두 입력하세요.' : act === 'approve' && !b.checked ? '발행하려면 ‘사실관계와 출처를 확인했습니다’에 표시하세요.' : '';
    if (err) return res.send(A.edit(c, { ...old, ...n, id: old?.id, status: old?.status || 'draft' }, hist, err), 0, 422);
    const status = { approve: 'published', submit: 'review', reject: 'draft', unpublish: 'draft' }[act] || old?.status || 'draft', t = now();
    const id = tx(() => {
      const f = { ...n, status, updated: t, published: status === 'published' ? old?.published || t : old?.published ?? null }, k = Object.keys(f);
      if (f.placement === 'lead' && status === 'published') q(`UPDATE articles SET placement='auto' WHERE placement='lead' AND id<>?`).run(old?.id || 0);
      let i = old?.id;
      if (i) db.prepare(`UPDATE articles SET ${k.map(x => x + '=?').join()} WHERE id=?`).run(...Object.values(f), i);
      else i = Number(db.prepare(`INSERT INTO articles(${k.join()},created) VALUES(${k.map(() => '?').join()},?)`).run(...Object.values(f), t).lastInsertRowid);
      q('INSERT INTO history(article_id,who,action,note,at) VALUES(?,?,?,?,?)').run(i, c.user.name, { approve: '사실관계 확인 후 승인·발행', submit: '승인 요청', reject: '반려', unpublish: '발행 취소' }[act] || (old ? '수정' : '작성'), act === 'reject' ? clean(b.note) : '', t);
      return i;
    });
    return res.go(`/admin/articles/${id}?ok=${act === 'save' ? 'saved' : act}`);
  }
  throw new Http(404);
}

http.createServer(async (req, res) => {
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const raw = (buf, type, code = 200) => {
    res.statusCode = code; res.setHeader('Content-Type', type);
    if (gz && buf.length > 1200 && /text|json|xml|svg/.test(type)) { buf = gzipSync(buf); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); }
    res.setHeader('Content-Length', buf.length); res.end(req.method === 'HEAD' ? undefined : buf);
  };
  res.send = (body, type, code) => raw(Buffer.from(String(body)), type || 'text/html; charset=utf-8', code);
  res.go = to => { res.statusCode = 303; res.setHeader('Location', to); res.end(); };
  const https = PROXY && req.headers['x-forwarded-proto'] === 'https';
  for (const [k, v] of Object.entries({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" })) res.setHeader(k, v);
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  let c;
  try {
    const url = new URL(req.url, 'http://x'), path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : '/';
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) throw new Http(405, '지원하지 않는 요청입니다.');
    const s = STATIC.get(path) || (path === '/favicon.ico' && STATIC.get('/static/emblem.svg'));
    if (s) { res.setHeader('Cache-Control', url.searchParams.has('v') || path.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'); return raw(s.buf, s.type); }
    if (/^\/uploads\/[\w-]+\.(jpg|png|webp|gif)$/.test(path)) {
      const f = join(DATA, path); if (existsSync(f)) { res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); return raw(readFileSync(f), TYPES[extname(f)]); }
    }
    const set = settings();
    c = { url, path, post: req.method === 'POST', https, set, menu: menu(+set.phase), ver: VER, hasSample: !!q(`SELECT 1 FROM articles WHERE sample=1 AND ${LIVE} LIMIT 1`).get(), hasReal: !!q(`SELECT 1 FROM articles WHERE sample=0 AND ${LIVE} LIMIT 1`).get(),
      ip: (PROXY && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress };
    await route(req, res, c);
  } catch (e) {
    const code = e instanceof URIError || e.code === 'ERR_INVALID_URL' ? 404 : e instanceof Http ? e.code : 500;
    if (code === 500) console.error(now(), req.method, req.url, e);
    if (res.headersSent) return res.end();
    const text = { 404: '주소가 바뀌었거나 삭제된 페이지입니다.', 500: '잠시 뒤 다시 시도해 주세요.' }[code] || e.message;
    if (req.url.startsWith('/admin/upload')) return res.send(JSON.stringify({ error: text }), 'application/json', code);
    try { res.send(V.message({ ...c, ver: VER, set: c?.set || settings(), menu: menu(1) }, code === 404 ? '페이지를 찾을 수 없습니다' : code === 500 ? '문제가 생겼습니다' : '요청을 처리할 수 없습니다', text), 0, code); }
    catch { res.statusCode = 500; res.end('error'); }
  }
}).on('listening', G.start).listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`BI-NEWS.COM 실행 중: http://localhost:${PORT}`));
