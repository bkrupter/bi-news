// AI 에이전트가 자료를 가져오는 곳. 사이트 화면이 바뀌면 이 파일의 표시(marker)만 고치면 됩니다.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', ndash: '–', mdash: '—', bull: '•' };
export const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
export const plain = h => decode(h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td|\/th)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ''))
  .replace(/[ \t\u00a0\r]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const line = h => plain(h).replace(/\s+/g, ' ');
const date = s => { const m = /(20\d\d)[-.](\d\d)[-.](\d\d)/.exec(s || ''); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const range = s => { const m = /(20\d\d-\d\d-\d\d)[^~]{0,20}~\s*(20\d\d-\d\d-\d\d)/.exec(s); return m ? [m[1], m[2]] : ['', '']; };
const rows = h => h.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
function cut(h, start, ...ends) {
  const i = h.search(start); if (i < 0) throw new Error('본문을 찾지 못했습니다. 사이트 화면이 바뀐 것 같습니다.');
  const s = h.slice(h.indexOf('>', i) + 1), e = ends.map(x => s.search(x)).filter(x => x >= 0);
  return s.slice(0, Math.min(60000, ...e)).replace(/<[^>]*$/, '');
}
const pdfs = (h, base) => [...new Set([...h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].filter(m => /\.pdf/i.test(m[1] + m[2])).map(m => /href="([^"]*(?:download|getImageFile)[^"]*)"/i.exec(m[1])?.[1]).filter(Boolean).map(u => new URL(decode(u), base).href))];
const imgs = (h, base) => [...h.matchAll(/<img\b[^>]*src="([^"]+)"/gi)].map(m => new URL(decode(m[1]), base)).filter(u => u.hostname === new URL(base).hostname).map(u => (u.protocol = 'https:', u.href));

const binet = (id, name, code, sub) => {
  const q = 'boardID=RECRUIT&frefaceCode=' + code;
  return {
    id, name, hint: sub, url: 'https://www.smes.go.kr/binet/board/list.do?' + q,
    list: h => rows(h).flatMap(r => {
      const m = /fncEditView\('?(\d+)'?,\s*'?(\d+)'?/.exec(r); if (!m) return [];
      const [, deadline] = range(plain(r)), org = /<strong>\s*\[?([^<\]]+)\]?\s*<\/strong>/.exec(r)?.[1].trim() || '';
      return [{ key: m[1], title: line(/<a\b[\s\S]*?<\/a>/i.exec(r)[0].replace(/<p>[\s\S]*?<\/p>/i, '')).replace(/\.\.$/, '…'), org, date: m[2].replace(/^(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3'), deadline,
        url: `https://www.smes.go.kr/binet/board/editView.do?${q}&boardVO.postSeq=${m[1]}&boardVO.registDate=${m[2]}&boardVO.viewFlag=view` }];
    }),
    detail(h, u) { const w = cut(h, /class="board-view-wrap01"/, /class="file-wrap"/); return { text: plain(w), pdfs: pdfs(h, u), images: imgs(w, u) }; },
  };
};
const semas = 'https://www.semas.or.kr/web/board/';

export const SOURCES = [
  { id: 'kstartup', name: 'K-Startup 사업공고', hint: '창업지원', url: 'https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do',
    // 위쪽 추천 배너는 등록일자가 없으므로 아래 목록만 읽힙니다.
    list: h => h.split(/<div class="middle">/).slice(1).flatMap(b => {
      const k = /go_view\((\d+)\)/.exec(b)?.[1], t = /<p class="tit">([\s\S]*?)<\/p>/.exec(b)?.[1]; if (!k || !t || !/등록일자/.test(b)) return [];
      const f = [...b.matchAll(/<span class="list">([\s\S]*?)<\/span>/g)].map(m => line(m[1])), g = n => date(f.find(x => x.startsWith(n)));
      return [{ key: k, title: line(t), org: f[1] || '', date: g('등록일자'), deadline: g('마감일자'), url: `https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do?schM=view&pbancSn=${k}` }];
    }),
    detail: (h, u) => ({ text: plain(cut(h, /class="content_wrap"/, /class="btn_down"/, /본 저작물은/)), pdfs: pdfs(h, u), images: [] }) },
  binet('binet-recruit', 'BI-Net 입주기업모집', 'ENTERPRISERECRUIT', '창업보육센터 입주기업 모집'),
  binet('binet-jobs', 'BI-Net 센터인력모집', 'CENTERRECRUIT', '창업보육센터 채용'),
  binet('binet-support', 'BI-Net 지원사업공고', 'ANNOUNCE', '창업보육센터 지원사업'),
  { id: 'mss', name: '중소벤처기업부 보도자료', hint: '정부 정책 보도자료', url: 'https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=86',
    list: h => rows(h).flatMap(r => {
      const k = /doBbsFView\('86',\s*'(\d+)'/.exec(r)?.[1], t = /<a href="#view"[^>]*>([\s\S]*?)<\/a>/.exec(r)?.[1];
      return k && t ? [{ key: k, title: line(t), org: '중소벤처기업부', date: date(plain(r.replace(t, '').replace(/title="[^"]*"/g, ''))), deadline: '', url: `https://www.mss.go.kr/site/smba/ex/bbs/View.do?cbIdx=86&bcIdx=${k}&parentSeq=${k}` }] : [];
    }),
    detail: (h, u) => ({ text: plain(cut(h, /class="txt-area"/, /<a\b[^>]*Download\.do/)), pdfs: pdfs(h, u), images: [] }) },
  { id: 'semas-news', name: '소상공인시장진흥공단 보도자료', hint: '소상공인 정책 보도자료', url: semas + 'webBoardList.kmdc?bCd=241&pNm=BOA010501',
    list: h => rows(h).flatMap(r => {
      const m = /<a href="webBoardView\.kmdc[^"]*b_idx=(\d+)[^"]*">([\s\S]*?)<\/a>/.exec(r);
      return m ? [{ key: m[1], title: line(m[2]), org: '소상공인시장진흥공단', date: date(plain(r).split('\n').findLast(x => /^20\d\d-\d\d-\d\d$/.test(x.trim()))), deadline: '', url: `${semas}webBoardView.kmdc?bCd=241&b_idx=${m[1]}&pNm=BOA010501` }] : [];
    }),
    detail: (h, u) => ({ text: plain(cut(h, /class="cont"/, /<\/td>/)), pdfs: pdfs(h, u), images: imgs(cut(h, /class="cont"/, /<\/td>/), u) }) },
  { id: 'bizinfo', name: '기업마당 정책뉴스', hint: '정부 부처 정책 소식', url: 'https://www.bizinfo.go.kr/biz/biza/selectBIZA200View.do',
    list: h => (h.match(/<li>\s*<div class="img_area">[\s\S]*?<\/li>/g) || []).flatMap(r => {
      const k = /policyNewsId=(NEWS_\d+)/.exec(r)?.[1], t = /<div class="txt_area">\s*<a[^>]*>([\s\S]*?)<\/a>/.exec(r)?.[1];
      return k && t ? [{ key: k, title: line(t), org: '', date: date(/class="date">([^<]*)/.exec(r)?.[1]), deadline: '', url: 'https://www.bizinfo.go.kr/biz/biza/selectBIZA200Detail.do?policyNewsId=' + k }] : [];
    }),
    detail: (h, u) => ({ text: plain((/class="view_top_info"[\s\S]*?<\/ul>/.exec(h)?.[0] || '').replace(/^[^>]*>/, '')) + '\n' + plain(cut(h, /class="view_cont"/, /<a\b[^>]*getImageFile\.do/)), pdfs: pdfs(h, u), images: [] }) },
  // 소상공인24의 소진공 공고는 공단 홈페이지 '사업공고'에 본문까지 함께 올라옵니다.
  { id: 'sbiz24', name: '소상공인24 지원정책', hint: '소상공인 지원사업', url: semas + 'webBoardList.kmdc?bCd=2001&pNm=BOA0101',
    list: h => (h.match(/<a class="aconbox"[\s\S]*?<\/a>/g) || []).flatMap(r => {
      const u = decode(/href="([^"]+)"/.exec(r)?.[1] || ''), t = /class="cut_text1">([\s\S]*?)<\/div>/.exec(r)?.[1], [start, deadline] = range(plain(r));
      return /^https:\/\/www\.sbiz24\.kr\/#\/pbanc\/\d+$/.test(u) && t ? [{ key: u.split('/').pop(), title: line(t), org: '소상공인시장진흥공단', date: start, deadline, url: u, text: plain(/cut_text2">([\s\S]*?)<li>/.exec(r)?.[1] || '') + `\n신청기간: ${start} ~ ${deadline}` }] : [];
    }) },
];
