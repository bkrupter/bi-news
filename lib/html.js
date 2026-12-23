class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const out = v => v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : esc(v);
export const html = (s, ...v) => raw(s.reduce((r, t, i) => r + out(v[i - 1]) + t));

const safeUrl = u => /^(https?:\/\/|\/(?!\/)|mailto:)/i.test(u) ? u : null;
function inline(t) {
  let r = '', last = 0;
  for (const m of t.matchAll(/\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    r += esc(t.slice(last, m.index)); last = m.index + m[0].length;
    if (m[1]) r += `<strong>${esc(m[1])}</strong>`;
    else { const u = safeUrl(m[3]); r += u ? `<a href="${esc(u)}"${u[0] === '/' ? '' : ' target="_blank" rel="noopener"'}>${esc(m[2])}</a>` : esc(m[0]); }
  }
  return r + esc(t.slice(last));
}
// 본문 서식: ## 소제목, - 목록, 1. 번호 목록, > 인용, ![설명](이미지주소), **굵게**, [글자](링크)
export function rich(text) {
  let r = '', list = '', para = [];
  const flush = () => { if (para.length) r += `<p>${para.map(inline).join('<br>')}</p>`; para = []; };
  const close = () => { if (list) r += `</${list}>`; list = ''; };
  for (const l of text.replace(/\r/g, '').split('\n')) {
    let m;
    const li = (m = l.match(/^[-*]\s+(.+)/)) ? ['ul', m[1]] : (m = l.match(/^\d+\.\s+(.+)/)) ? ['ol', m[1]] : null;
    if (li) { flush(); if (list !== li[0]) { close(); r += `<${list = li[0]}>`; } r += `<li>${inline(li[1])}</li>`; continue; }
    if (!l.trim()) { flush(); continue; }
    close();
    if ((m = l.match(/^(##+)\s+(.+)/))) { flush(); const h = m[1].length > 2 ? 'h3' : 'h2'; r += `<${h}>${inline(m[2])}</${h}>`; }
    else if ((m = l.match(/^>\s?(.+)/))) { flush(); r += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if ((m = l.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)) && safeUrl(m[2])) { flush(); r += `<figure><img src="${esc(m[2])}" alt="${esc(m[1])}" loading="lazy">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ''}</figure>`; }
    else para.push(l);
  }
  flush(); close();
  return raw(r);
}
