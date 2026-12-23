import { html, raw, rich } from './html.js';
import { INQUIRY, WRITER_FIELDS, WRITER_MODES } from './config.js';
import { today } from './db.js';

const fmt = (iso, o) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', ...o }).format(new Date(iso));
export const ymd = iso => iso ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(iso)).replaceAll('-', '.') : '';
export const dday = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
const ddayText = d => { const n = dday(d); return n < 0 ? '마감' : n === 0 ? '오늘 마감' : `D-${n}`; };
const due = d => d ? html`<span class="dday ${dday(d) < 0 ? 'over' : dday(d) <= 7 ? 'soon' : ''}">${ddayText(d)}</span>` : '';

export function find(menu, slug) { for (const c of menu) for (const s of c.subs) if (s.slug === slug) return { cat: c, sub: s }; }

// 로고의 세 사람 도형으로 만드는 표지. 사진이 없는 기사에 씁니다.
const SCENES = [
  [['A', -60, -150, 520, 0], ['B', 60, -120, 520, 0], ['C', -20, -170, 520, 0]],
  [['B', -90, -30, 460, 75], ['A', 150, -40, 460, 10], ['C', 60, -300, 520, 0]],
  [['B', -330, -90, 700, 0], ['C', 120, -230, 520, -12]],
  [['A', -40, -30, 760, 0], ['B', -190, -160, 420, 30]],
  [['C', -240, -300, 760, 0], ['A', 170, 20, 380, 20]],
];
function cover(a, tone) {
  const shape = { A: 'orange', B: 'blue', C: 'green' };
  const fill = { orange: ['#fff1dc', '#ffd08a', '#8f4d00'], blue: ['#e4f6fe', '#a5e2f9', '#00567c'], green: ['#e8f8e6', '#bfeabb', '#1f6a1e'] }[tone];
  return html`<svg class="cover bg-${tone}" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[a.id % SCENES.length].map(([k, x, y, w, r], i) =>
    html`<use href="/static/shapes.svg#${shape[k]}" x="${x}" y="${y}" width="${w}" height="${w}" fill="${fill[(i + a.id) % 3]}" transform="rotate(${r} 200 112)"/>`)}</svg>`;
}
const pic = (a, tone, eager) => a.image ? html`<img class="cover" src="${a.image}" alt="" ${eager ? '' : raw('loading="lazy"')}>` : cover(a, tone);
const sample = a => a.sample ? html`<span class="sample">예시</span>` : '';
const url = a => `/a/${a.id}`;
const title = a => html`<a href="${url(a)}">${a.title}</a>`;

export function layout(c, { title: t, desc, body, active, wide, noindex, canonical, image }) {
  const { set, menu } = c;
  return html`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t ? `${t} | BI-NEWS.COM` : 'BI-NEWS.COM | 창업·창업보육 전문 인터넷신문'}</title>
<meta name="description" content="${desc || set.tagline}"><meta property="og:title" content="${t || 'BI-NEWS.COM'}"><meta property="og:description" content="${desc || set.tagline}"><meta property="og:site_name" content="BI-NEWS.COM"><meta property="og:type" content="${image !== undefined ? 'article' : 'website'}">
${image ? html`<meta property="og:image" content="${image[0] === '/' ? set.siteUrl + image : image}">` : ''}
${canonical ? html`<link rel="canonical" href="${set.siteUrl}${canonical}">` : ''}${noindex ? raw('<meta name="robots" content="noindex">') : ''}
<link rel="icon" href="/static/emblem.svg" type="image/svg+xml"><link rel="alternate" type="application/rss+xml" title="BI-NEWS.COM" href="/rss.xml">
<link rel="stylesheet" href="/static/fonts.css"><link rel="stylesheet" href="/static/site.css?v=${c.ver}"><script src="/static/site.js?v=${c.ver}" defer></script></head><body>
<a class="skip" href="#main">본문 바로가기</a>
${c.hasSample ? html`<p class="notice">${c.hasReal ? '‘예시’ 표시가 있는 기사는' : '지금 실린 기사는 모두'} 화면 확인용 예시이며 실제 소식이 아닙니다.</p>` : ''}
<header><div class="wrap util"><time>${fmt(Date.now(), { dateStyle: 'full' })}</time><nav aria-label="참여와 문의"><a href="/contact/tip">기사제보</a><a href="/contact/ad">광고문의</a><a href="/writers">필진 참여</a><a href="/about">신문 소개</a></nav></div>
<div class="wrap mast"><a class="brand" href="/"><img src="/static/emblem.svg" alt="" width="68" height="68"><span><b>BI-NEWS.COM</b><small>${set.tagline}</small></span></a>
<form action="/search" role="search"><input name="q" type="search" aria-label="기사 검색" placeholder="기사 검색" value="${c.q || ''}" maxlength="60"><button aria-label="검색"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button></form>
<a class="btn sub-btn" href="/subscribe">구독하기</a><button class="burger" aria-expanded="false" aria-controls="gnb">전체 메뉴</button></div>
<nav id="gnb" class="gnb" aria-label="주요 메뉴"><ul><li class="ink"><a href="/" ${active === 'home' ? raw('aria-current="page"') : ''}>홈</a></li>${menu.map(m => html`<li class="bg-${m.tone}"><a href="/c/${m.slug}" ${active === m.slug ? raw('aria-current="page"') : ''}>${m.name}</a><ul>${m.subs.map(s => html`<li><a href="/c/${m.slug}/${s.slug}">${s.name}</a></li>`)}</ul></li>`)}</ul></nav></header>
<main id="main" class="${wide ? '' : 'wrap'}">${body}</main>
<footer><div class="wrap foot"><div><b class="fbrand">BI-NEWS.COM</b><p>${set.tagline}</p><img src="/static/council-logo.png" alt="${set.operator}" width="270" height="55" loading="lazy"></div>
<nav aria-label="바로가기"><h2>바로가기</h2><a href="/about">신문 소개</a><a href="/writers">필진 참여</a><a href="/contact/tip">기사제보</a><a href="/contact/ad">광고문의</a><a href="/subscribe">뉴스레터 구독</a><a href="/rss.xml">RSS</a></nav>
<nav aria-label="정책"><h2>정책</h2><a href="/terms">이용약관</a><a href="/privacy"><strong>개인정보처리방침</strong></a><a href="/youth">청소년보호정책</a><a href="/admin" rel="nofollow">관리자</a></nav>
<div><h2>매체 정보</h2><dl>${[['발행처', set.operator], ['등록번호', set.regNo], ['등록일', set.regDate], ['발행인', set.publisher], ['편집인', set.editor], ['청소년보호책임자', set.youthOfficer], ['이메일', set.email], ['전화', set.phone], ['주소', set.address]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v || '등록 준비 중'}</dd></div>`)}</dl></div></div>
<p class="wrap copy">© ${today().slice(0, 4)} BI-NEWS.COM · ${set.operator}. 본지 기사는 저작권법의 보호를 받습니다. 무단 전재, 복사, 배포를 금합니다.</p></footer></body></html>`;
}

const head = (t, tone, href) => html`<div class="head"><h2 class="dot ${tone}">${t}</h2>${href ? html`<a href="${href}" aria-label="${t} 더보기">더보기</a>` : ''}</div>`;
const by = a => a.affil ? `${a.author} · ${a.affil}` : a.author;

function side(c, d) {
  return html`<aside>${d.open.length ? html`<section class="panel">${head('지금 접수 중', 'orange')}<dl class="counts">${d.counts.map(([n, k, h]) => html`<div><dt><a href="${h}">${n}</a></dt><dd>${k}</dd></div>`)}</dl>
<ul class="dues">${d.open.map(a => html`<li>${due(a.deadline)}${title(a)}</li>`)}</ul></section>` : ''}
${d.popular.length ? html`<section class="panel">${head('많이 본 뉴스', 'blue')}<ol class="rank">${d.popular.map(a => html`<li>${title(a)}</li>`)}</ol></section>` : ''}
${d.latest.length ? html`<section class="panel">${head('최신뉴스', 'green')}<ul class="latest">${d.latest.map(a => html`<li><time>${ymd(a.published).slice(5)}</time>${title(a)}</li>`)}</ul></section>` : ''}</aside>`;
}
const meta = (c, a) => { const f = find(c.menu, a.sub); return html`<p class="meta">${f ? html`<span class="t-${f.cat.tone}">${f.sub.name}</span>` : ''}<span>${by(a)}</span><time>${ymd(a.published)}</time></p>`; };
const tone = (c, a) => find(c.menu, a.sub)?.cat.tone || 'blue';
const row = (c, a) => html`<li class="row"><a class="thumb" href="${url(a)}" tabindex="-1" aria-hidden="true">${pic(a, tone(c, a))}</a><div><h3>${sample(a)}${title(a)}${a.deadline ? due(a.deadline) : ''}</h3><p>${a.summary}</p>${meta(c, a)}</div></li>`;
const board = (list) => html`<ul class="board">${list.map(a => html`<li><span class="org">${a.org || a.author}</span><h3>${sample(a)}${title(a)}</h3><span class="region">${a.region}</span>${a.deadline ? html`<time>${a.deadline.slice(5).replace('-', '.')} 마감</time>${due(a.deadline)}` : html`<time>${ymd(a.published).slice(5)}</time><span></span>`}</li>`)}</ul>`;

export function home(c, d) {
  const { set } = c, L = d.lead;
  const digest = m => html`<section>${head(m.name, m.tone, `/c/${m.slug}`)}${m.items.length ? html`<article class="dlead"><a href="${url(m.items[0])}" tabindex="-1" aria-hidden="true">${pic(m.items[0], m.tone)}</a><div><h3>${sample(m.items[0])}${title(m.items[0])}</h3><p>${m.items[0].summary}</p></div></article><ul class="lines">${m.items.slice(1).map(a => html`<li>${title(a)}<time>${ymd(a.published).slice(5)}</time></li>`)}</ul>` : empty()}</section>`;
  const shown = d.blocks.filter(m => m.slug !== 'column'), jobs = shown.find(m => m.slug === 'jobs'), itv = shown.find(m => m.slug === 'interview'), rest = shown.filter(m => m !== jobs && m !== itv);
  const col = c.menu.find(m => m.slug === 'column');
  const videos = set.videos.split('\n').map(l => l.split('|').map(s => s.trim())).map(([t, u]) => ({ t, u, id: u?.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/)?.[1] })).filter(v => v.id).slice(0, 4);
  return layout(c, { active: 'home', wide: true, canonical: '/', body: html`<h1 class="vh">BI-NEWS.COM 창업·창업보육 전문 인터넷신문</h1>
${L ? html`<div class="wrap hero"><article class="lead"><a href="${url(L)}" tabindex="-1" aria-hidden="true">${pic(L, tone(c, L), true)}</a><h2>${title(L)}</h2><p>${L.summary}</p>${meta(c, L)}${sample(L)}</article>
<div class="sides">${d.sides.map(a => html`<article><div><h2>${title(a)}</h2><p>${a.summary}</p>${meta(c, a)}${sample(a)}</div><a href="${url(a)}" tabindex="-1" aria-hidden="true">${pic(a, tone(c, a), true)}</a></article>`)}</div></div>` : html`<div class="wrap">${empty()}</div>`}
<div class="wrap cols"><section>${head('주요뉴스', 'ink')}${d.main.length ? html`<ul class="rows">${d.main.map(a => row(c, a))}</ul>` : empty()}</section>${side(c, d)}</div>
<div class="wrap duo">${rest.slice(0, 2).map(digest)}</div>
${jobs ? html`<section class="wrap block">${head(jobs.name, jobs.tone, '/c/jobs')}${jobs.items.length ? board(jobs.items) : empty()}</section>` : ''}
<section class="letter"><div class="wrap"><div><h2>${set.newsTitle}</h2><p>${set.newsText}</p>${subForm('home')}</div><img src="/static/emblem.svg" alt="" loading="lazy"></div></section>
<section class="wrap block">${head('전문가 칼럼', col?.tone, '/c/column')}${d.columns.length ? html`<ul class="columns">${d.columns.map(a => html`<li><h3>${title(a)}</h3><p>${a.summary}</p><p class="who"><b>${a.author}</b> ${a.affil}</p>${sample(a)}</li>`)}</ul>` : empty()}</section>
${itv ? html`<section class="wrap block">${head(itv.name, itv.tone, '/c/interview')}${itv.items.length ? html`<ul class="faces">${itv.items.slice(0, 3).map(a => html`<li><a href="${url(a)}" tabindex="-1" aria-hidden="true">${pic(a, itv.tone)}</a><h3>${title(a)}</h3><p>${a.summary}</p>${sample(a)}</li>`)}</ul>` : empty()}</section>` : ''}
${rest.slice(2).map(m => html`<section class="wrap block">${head(m.name, m.tone, `/c/${m.slug}`)}${m.items.length ? board(m.items) : empty()}</section>`)}
${videos.length ? html`<section class="wrap block">${head('영상', 'orange')}<ul class="faces">${videos.map(v => html`<li><a href="${v.u}" target="_blank" rel="noopener"><img class="cover" src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy"></a><h3><a href="${v.u}" target="_blank" rel="noopener">${v.t}</a></h3></li>`)}</ul></section>` : ''}
<div class="cards">${[1, 2, 3].map(i => html`<section class="bg-${['orange', 'blue', 'green'][i - 1]}"><h2>${set[`card${i}Title`]}</h2><p>${set[`card${i}Text`]}</p><a class="btn" href="${set[`card${i}Url`]}">${set[`card${i}Cta`]}</a></section>`)}</div>` });
}
const empty = () => html`<p class="empty">아직 등록된 기사가 없습니다.</p>`;
const consent = t => html`<label class="check"><input type="checkbox" name="agree" value="1" required><span>${t} <a href="/privacy" target="_blank">개인정보처리방침</a></span></label>`;
const trap = html`<div class="vh" aria-hidden="true"><label>비워 두세요<input name="website" tabindex="-1" autocomplete="off"></label></div>`;
const subForm = id => html`<form class="subform" method="post" action="/subscribe"><label class="vh" for="em-${id}">이메일</label><input id="em-${id}" name="email" type="email" required maxlength="120" autocomplete="email" placeholder="이메일 주소"><button class="btn">무료로 구독하기</button>${trap}${consent('뉴스레터 수신과 이메일 수집에 동의합니다.')}</form>`;

function pager(d, base) {
  if (d.pages < 2) return '';
  const from = Math.max(1, d.page - 2), to = Math.min(d.pages, from + 4);
  return html`<nav class="pager" aria-label="페이지">${d.page > 1 ? html`<a href="${base}page=${d.page - 1}">이전</a>` : ''}${Array.from({ length: to - from + 1 }, (_, i) => from + i).map(n => html`<a href="${base}page=${n}" ${n === d.page ? raw('aria-current="page"') : ''}>${n}</a>`)}${d.page < d.pages ? html`<a href="${base}page=${d.page + 1}">다음</a>` : ''}</nav>`;
}
export function list(c, d, cat, sub) {
  const base = `/c/${cat.slug}${sub ? '/' + sub.slug : ''}`;
  return layout(c, { title: sub ? `${sub.name} - ${cat.name}` : cat.name, desc: (sub ? [sub] : cat.subs).map(s => s.desc).join(', '), active: cat.slug, canonical: base, wide: true, body: html`
<div class="chead bg-${cat.tone}"><div class="wrap"><h1>${cat.name}</h1><p>${sub ? sub.desc : cat.subs.map(s => s.desc).join(' · ')}</p><nav aria-label="세부 메뉴"><a href="/c/${cat.slug}" ${sub ? '' : raw('aria-current="page"')}>전체</a>${cat.subs.map(s => html`<a href="/c/${cat.slug}/${s.slug}" ${s === sub ? raw('aria-current="page"') : ''}>${s.name}</a>`)}</nav></div></div>
<div class="wrap cols"><section aria-label="기사 목록">${d.items.length ? (sub && ['manager-jobs', 'agency-jobs', 'recruit'].includes(sub.slug)) ? board(d.items) : html`<ul class="rows">${d.items.map(a => row(c, a))}</ul>` : empty()}${pager(d, base + '?')}</section>${side(c, d)}</div>` });
}
export function search(c, d) {
  return layout({ ...c, q: d.q }, { title: '기사 검색', noindex: true, body: html`<div class="phead"><h1>${d.q ? `‘${d.q}’ 검색 결과` : '기사 검색'}</h1><p>${d.q ? `${d.total}건을 찾았습니다.` : '제목, 요약, 본문, 기관명에서 찾습니다. 위 검색창에 단어를 입력하세요.'}</p></div><ul class="rows">${d.items.map(a => row(c, a))}</ul>${pager(d, `/search?q=${encodeURIComponent(d.q)}&`)}` });
}
export function article(c, a, d, preview) {
  const f = find(c.menu, a.sub), T = f?.cat.tone || 'blue';
  const facts = a.facts.split('\n').filter(l => l.trim()).map(l => { const i = l.indexOf(':'); return i < 0 ? ['핵심', l] : [l.slice(0, i), l.slice(i + 1)]; });
  if (a.org) facts.unshift(['기관', a.org]); if (a.region) facts.push(['지역', a.region]);
  if (a.deadline) facts.push(['마감', html`${a.deadline.replaceAll('-', '.')} ${due(a.deadline)}`]);
  return layout(c, { title: a.title, desc: a.summary, active: f?.cat.slug, canonical: url(a), noindex: a.sample || preview, image: a.image, body: html`${preview ? html`<p class="notice">미리보기 화면입니다. 아직 독자에게 공개되지 않았을 수 있습니다.</p>` : ''}
<div class="cols art"><article><nav class="crumb" aria-label="현재 위치"><a href="/">홈</a>${f ? html`<a href="/c/${f.cat.slug}">${f.cat.name}</a><a href="/c/${f.cat.slug}/${f.sub.slug}">${f.sub.name}</a>` : ''}</nav>
<h1>${a.title}</h1><p class="stand">${a.summary}</p><div class="byline"><p>${sample(a)}<b>${a.author}</b> ${a.affil}</p><p><time>${ymd(a.published || a.created)} 발행</time>${a.updated && a.published && ymd(a.updated) !== ymd(a.published) ? html` · <time>${ymd(a.updated)} 수정</time>` : ''}</p></div>
<div class="tools"><button type="button" data-size>글자 크게</button><button type="button" data-copy>링크 복사</button><button type="button" data-print>인쇄</button></div>
<figure class="main">${pic(a, T, true)}${a.caption ? html`<figcaption>${a.caption}</figcaption>` : ''}</figure>
${facts.length ? html`<section class="facts bd-${T}"><h2>핵심 정보</h2><dl>${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>` : ''}
<div class="body">${rich(a.body)}</div>
${a.correction ? html`<section class="note"><h2>바로잡습니다</h2><p>${a.correction}</p></section>` : ''}
<section class="note">${a.source_name || a.source_url ? html`<p><b>출처</b> ${a.source_url ? html`<a href="${a.source_url}" target="_blank" rel="noopener">${a.source_name || a.source_url}</a>` : a.source_name}</p>` : ''}<p>${a.ai ? '이 기사는 AI의 도움을 받아 작성하고, 사람이 검토하고 승인한 뒤 발행합니다.' : '기고문의 의견은 필자 개인의 견해이며 본지의 편집 방향과 다를 수 있습니다.'} 잘못된 내용이 있으면 <a href="/contact/tip">편집국에 알려 주세요.</a></p></section>
${d.related.length ? html`<section class="block">${head('같은 분야 기사', T)}<ul class="lines">${d.related.map(r => html`<li>${title(r)}<time>${ymd(r.published).slice(5)}</time></li>`)}</ul></section>` : ''}</article>${side(c, d)}</div>` });
}

const field = (n, l, o = {}) => html`<label>${l}${o.req ? '' : raw(' <small>선택</small>')}<input name="${n}" type="${o.type || 'text'}" value="${o.v?.[n] || ''}" maxlength="120" ${o.req ? raw('required') : ''} autocomplete="${o.ac || 'off'}"></label>`;
function inquiryForm(kind, v = {}, err) {
  const k = INQUIRY[kind];
  return html`<form class="form" method="post" action="/contact/${kind}">${err ? html`<p class="err" role="alert">${err}</p>` : ''}
<div class="two">${field('name', '이름', { req: 1, v, ac: 'name' })}${field('email', '이메일', { req: 1, type: 'email', v, ac: 'email' })}${field('phone', '연락처', { type: 'tel', v, ac: 'tel' })}${field('org', '소속', { v, ac: 'organization' })}</div>
${kind === 'writer' ? html`<div class="two"><label>전문 분야<select name="field" required><option value="">선택하세요</option>${WRITER_FIELDS.map(x => html`<option ${v.field === x ? raw('selected') : ''}>${x}</option>`)}</select></label><label>참여 방식<select name="mode" required>${WRITER_MODES.map(([x]) => html`<option ${v.mode === x ? raw('selected') : ''}>${x}</option>`)}</select></label></div>` : ''}
<label>${k.msg}<textarea name="message" rows="8" required maxlength="5000">${v.message || ''}</textarea></label>${trap}${consent('문의 확인과 답변을 위한 개인정보 수집에 동의합니다.')}<button class="btn">${kind === 'writer' ? '필진 신청하기' : kind === 'tip' ? '제보 보내기' : '신청 보내기'}</button></form>`;
}
export const contact = (c, kind, v, err) => layout(c, { title: INQUIRY[kind].name, desc: INQUIRY[kind].lead, canonical: '/contact/' + kind, body: html`<div class="narrow"><div class="phead"><h1>${INQUIRY[kind].name}</h1><p>${INQUIRY[kind].lead}</p></div>${inquiryForm(kind, v, err)}</div>` });
export const writers = (c, v, err) => layout(c, { title: '필진 참여', desc: '창업·창업보육 분야 전문 필진을 모십니다.', canonical: '/writers', wide: true, body: html`
<div class="chead bg-orange"><div class="wrap"><h1>한 사람의 경험이<br>창업생태계의 지식이 됩니다</h1><p>BI-NEWS.COM이 창간 전문 필진을 모십니다.</p></div></div>
<div class="wrap cols writers"><section><h2>세 가지 참여 방식</h2><dl class="defs">${WRITER_MODES.map(([k, t]) => html`<div><dt>${k}</dt><dd>${t}</dd></div>`)}</dl>
<h2>모집 분야</h2><p class="plain">${WRITER_FIELDS.join(', ')}</p>
<h2>필진과의 약속</h2><ul class="plain"><li>이름, 소속, 전문 분야를 함께 표시합니다.</li><li>의견과 원고의 취지를 임의로 바꾸지 않습니다.</li><li>AI를 활용한 원고는 발행 전에 필진의 검토와 동의를 받습니다.</li><li>사실과 의견을 분명히 구분합니다.</li></ul>
<h2>발행 과정</h2><ol class="plain"><li>신청과 전문 분야 등록</li><li>편집국과 주제 선정</li><li>원고 작성 또는 핵심 내용 전달</li><li>사실관계와 출처 검증, 교열</li><li>필진의 최종 검토와 동의</li><li>대표자 승인 후 발행</li></ol></section>
<section id="apply" class="apply"><h2>필진 참여 신청</h2>${inquiryForm('writer', v, err)}</section></div>` });
export const subscribe = (c, err) => layout(c, { title: '뉴스레터 구독', canonical: '/subscribe', body: html`<div class="narrow"><div class="phead"><h1>${c.set.newsTitle}</h1><p>${c.set.newsText}</p></div>${err ? html`<p class="err" role="alert">${err}</p>` : ''}${subForm('page')}<p class="plain"><a href="/unsubscribe">구독 해지</a></p></div>` });
export const unsubscribe = (c, v = '') => layout(c, { title: '구독 해지', noindex: true, body: html`<div class="narrow"><div class="phead"><h1>뉴스레터 구독 해지</h1><p>구독한 이메일 주소를 입력하면 바로 삭제합니다.</p></div><form class="subform" method="post" action="/unsubscribe"><label class="vh" for="un">이메일</label><input id="un" name="email" type="email" required value="${v}" placeholder="이메일 주소"><button class="btn">구독 해지</button></form></div>` });
export const message = (c, t, p, code) => layout(c, { title: t, noindex: true, body: html`<div class="narrow"><div class="phead"><h1>${t}</h1><p>${p}</p></div><a class="btn" href="/">홈으로 가기</a></div>` });
export const policy = (c, key, t) => layout(c, { title: t, canonical: '/' + key, body: html`<div class="narrow"><div class="phead"><h1>${t}</h1></div><div class="body">${rich(c.set[key].replaceAll('{운영기관}', c.set.operator).replaceAll('{발행인}', c.set.publisher || '등록 준비 중').replaceAll('{청소년보호책임자}', c.set.youthOfficer || '등록 준비 중'))}</div></div>` });
export const about = c => layout(c, { title: '신문 소개', canonical: '/about', wide: true, body: html`
<div class="chead bg-blue"><div class="wrap"><h1>AI는 정보를 연결하고<br>전문가는 의미를 더합니다</h1><p>BI-NEWS.COM은 창업생태계의 흩어진 정보와 현장 전문가의 경험을 한곳에서 전하는 전문 인터넷신문입니다.</p></div></div>
<div class="wrap about"><section><h2>우리가 하는 일</h2><p>창업지원 정책, 지원사업, 입주기업 모집, 창보매 채용 정보는 여러 기관에 흩어져 있습니다. BI-NEWS.COM은 공식 자료를 모아 핵심을 정리하고, 전문가의 해설과 현장 경험을 더해 전합니다.</p><p>창업보육센터장과 매니저, 예비창업자와 창업기업, 중소기업과 소상공인 모두가 필요한 정보를 빠르게 찾고 활용하도록 돕는 것이 목표입니다.</p></section>
<section><h2>기사를 발행하는 원칙</h2><dl class="defs"><div><dt>공식 정보원 우선</dt><dd>정부기관과 창업지원기관의 공식 원문을 먼저 활용합니다.</dd></div><div><dt>출처 추적</dt><dd>기사마다 원문과 출처를 기록합니다.</dd></div><div><dt>독립 팩트체크</dt><dd>작성과 검증을 분리해 사실관계와 출처를 확인합니다.</dd></div><div><dt>교열과 편집</dt><dd>오탈자, 과장 표현, 개인정보, 저작권을 검토합니다.</dd></div><div><dt>사람의 최종 승인</dt><dd>대표자가 승인하지 않은 기사는 발행하지 않습니다.</dd></div></dl></section>
<section><h2>AI와 사람의 역할</h2><p>AI는 자료 수집, 분류, 요약과 초안 작성을 돕습니다. 전문 필진은 경험과 해석을 더하고, 대표자는 편집 방향과 발행을 책임집니다. AI에게 업무를 맡기되 언론의 책임까지 맡기지 않습니다.</p></section>
<section><h2>발행처</h2><img src="/static/council-logo.png" alt="${c.set.operator}" width="360" height="73"><p>발행인 ${c.set.publisher || '등록 준비 중'}</p><p><a class="btn" href="/writers">필진으로 참여하기</a></p></section></div>` });
