const f = document.querySelector('#edit'), body = document.querySelector('#body');
document.addEventListener('submit', e => { const m = e.submitter?.dataset.ask || e.target.dataset.confirm; if (m && !confirm(m)) e.preventDefault(); else dirty = false; });
let dirty = false;
f?.addEventListener('input', () => dirty = true);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
function put(a, b = '') { const s = body.selectionStart, t = body.value.slice(s, body.selectionEnd); body.focus(); body.setRangeText(a + t + b, s, body.selectionEnd, 'end'); dirty = true; }
for (const b of document.querySelectorAll('[data-ins]')) b.onclick = () => { const s = body.value.lastIndexOf('\n', body.selectionStart - 1) + 1; body.setRangeText(b.dataset.ins, s, s, 'end'); body.focus(); dirty = true; };
for (const b of document.querySelectorAll('[data-wrap]')) b.onclick = () => put(b.dataset.wrap, b.dataset.wrap);
const link = document.querySelector('[data-link]'); if (link) link.onclick = () => { const u = prompt('연결할 주소를 입력하세요', 'https://'); if (u) { if (body.selectionStart === body.selectionEnd) put(`[${u}](${u})`); else put('[', `](${u})`); } };
for (const i of document.querySelectorAll('[data-upload]')) i.onchange = async () => {
  const file = i.files[0]; if (!file) return;
  if (file.size > 8e6) { alert('사진은 8MB 이하만 올릴 수 있습니다.'); i.value = ''; return; }
  const l = i.parentElement; l.classList.add('busy');
  try {
    const r = await fetch('/admin/upload', { method: 'POST', headers: { 'x-csrf': f.dataset.csrf }, body: file }), d = await r.json();
    if (!r.ok) throw Error(d.error);
    if (i.dataset.upload === 'body') put(`\n![사진 설명](${d.url})\n`); else { f.elements.image.value = d.url; const t = document.querySelector('#thumb'); t.src = d.url; t.hidden = false; dirty = true; }
  } catch (e) { alert(e.message || '사진을 올리지 못했습니다. 다시 시도하세요.'); }
  l.classList.remove('busy'); i.value = '';
};

const again = document.querySelector('[data-reload]'); if (again) setTimeout(() => location.replace('/admin/agent'), +again.dataset.reload);
