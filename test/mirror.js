// 자동 검사용 가짜 사이트. 2026-12-31에 확인한 실제 화면의 구조를 줄여 옮겼습니다.
import http from 'node:http';
import { today } from '../lib/day.js';
const D = today(), dot = D.replaceAll('-', '.'), far = today(26);
const pdf = t => { const s = `BT /F1 12 Tf 50 700 Td (${t}) Tj ET`, o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${s.length}>>stream\n${s}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; let b = '%PDF-1.4\n'; const at = []; o.forEach((x, i) => { at.push(b.length); b += `${i + 1} 0 obj${x}endobj\n`; }); const x = b.length; return Buffer.from(b + `xref\n0 6\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); };
const KS = `<div class="content_wrap"><h3>2027년 투자연계형 글로벌 액셀러레이팅(GMEP) 주관기관 모집 공고</h3><p>지원분야 글로벌</p><p>접수기간 2026-12-30 ~ 2027-01-26 16:00</p><p>주관기관명 창업진흥원</p><p>연락처 02-2039-1686</p><p>중소벤처기업부 공고 제2026 - 711호</p>
<p>국내 창업기업의 해외 투자유치 및 글로벌 시장 스케일업을 지원할 「투자연계형 글로벌 액셀러레이팅(GMEP)」주관기관을 다음과 같이 모집 공고합니다.</p><p>신청기간 2026.12.30(수) 18:10 ~ 2027.01.26(화) 16:00 까지</p><p>신청방법 온라인 접수</p>
<p>신청대상 창업기업 해외 투자유치, 현지 실증(PoC) 등을 지원할 수 있는 전문성 및 수행역량을 보유한 기관(기업) (자세한 신청자격은 공고문 참조)</p><p>제출서류 사업계획서 및 증빙자료 등</p><p>선정절차 및 평가방법 요건검토, 서류평가, 발표평가</p><p>지원내용 운영비 500백만원 등</p><p>문의처 02-2039-1652 창업진흥원 글로벌확산실</p>
<a class="file_bg">공고.pdf</a><a href="/afile/fileDownload/abc" class="btn_down">다운로드</a></div>`;
const pages = {
  'www.k-startup.go.kr/robots.txt': 'User-agent: *\nAllow: /\nDisallow: /afile\n',
  'www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do': u => u.searchParams.get('schM') ? KS : `<a href="javascript:go_view(1);"><p class="tit">배너</p></a><div class="middle"> <a href='javascript:go_view(180048);'> <div class="tit_wrap"> <p class="tit">2027년 투자연계형 글로벌 액셀러레이팅(GMEP) 주관기관 모집 공고</p> <span class="new">새로운게시글</span></div></a></div><div class="bottom"><span class="list"><i class="x"></i>글로벌 액셀러레이팅 지원사업</span><span class="list"><i></i>창업진흥원</span><span class="list">등록일자 ${D}</span><span class="list">시작일자 ${D}</span><span class="list">마감일자 ${far}</span></div>
    <div class="middle"><a href='javascript:go_view(9);'><p class="tit">옛 공고</p></a></div><span class="list">가</span><span class="list">나</span><span class="list">등록일자 ${today(-20)}</span><span class="list">마감일자 ${far}</span>`,
  'www.mss.go.kr/site/smba/ex/bbs/List.do': `<table><tr class="" onclick="doBbsFView('86','1073904','16010100','1073904');" title="「2025년 기준 중소기업실태조사」 결과 발표"><td>10127</td><td class="subject"><a href="#view" title="x">「2025년 기준 중소기업실태조사」 결과 발표</a></td><td><span>중소기업정책과</span></td><td>${dot}</td><td>609</td></tr></table>`,
  'www.mss.go.kr/site/smba/ex/bbs/View.do': `<div class="view_contents"><div class="txt-area"><div class="boardSubSubject">「2025년 기준 중소기업실태조사」 결과 발표</div><div class="boardSubContent"><p>- 매출액 2,104조원으로 0.9% 증가, 영업이익률은 4.67%로 0.62%p 상승</p><p>- 수급기업의 수‧위탁거래 ‘공정’ 응답 46.0%, 전년 대비 9.2%p 상승</p><p>- 평균 업력 14.2년, 경영자 평균 연령 55.6세, 60세 이상 경영자 비중 35.2%</p><p>중소기업정책과 (044-204-7468)</p></div><a href="/common/board/Download.do?bcIdx=1073904&amp;cbIdx=86&amp;streFileNm=a.pdf" title="내려받기">내려받기</a></div></div>`,
  'www.mss.go.kr/common/board/Download.do': pdf('SURVEY PDF 7788'),
  'www.semas.or.kr/web/board/webBoardList.kmdc': u => u.searchParams.get('bCd') === '241' ? `<tr><td>1273</td><td class="left title"><a href="webBoardView.kmdc?bCd=241&amp;page=1&amp;b_idx=57511&amp;pNm=BOA010501">소진공, 공공기관 체감형 편의제공 개선과제 선정</a></td><td>관리자</td><td>${D}</td><td>113</td></tr>`
    : `<a class="aconbox" target="_blank" href="https://www.sbiz24.kr/#/pbanc/889"><ul><li class="tit"><div class="cut_text1">2027년 『희망리턴패키지 특화취업지원』 심화 교육기관 모집공고</div></li><li class="text cut_text2">폐업(예정) 소상공인 대상 취업 교육을 제공하여 임금근로자로의 재도전을 지원하는 심화교육기관을 다음과 같이 모집합니다. □ 모집대상: 취업 심화교육기관 * 신청 권역 내 교육 가능한 공간 및 운영 인력이 확보된 기관 □ 모집기간: '26.12.24.(목) ~ '27.1.6.(수) 16시 * '27.1.6.(수) 16시까지 최종 제출된 접수 건에 대해 서류 평가 진행 □ 신청방법: 소상공인24 * PC 환경 등의 오류로 인한 신청·접수 누락의 경우 공단에서 책임지지 않음 ※ 문의처 - 사업문의: 042-363-7707, 7708, 7709 - 시스템 문의: 1644-5302<li><div class="date_box"><div class="date">${today(-7)} ~ ${today(6)}</div></div></li></ul></a>`,
  'www.semas.or.kr/web/board/webBoardView.kmdc': '<td class="cont" colspan="4"><P>짧음</P></td>',
  'www.bizinfo.go.kr/biz/biza/selectBIZA200View.do': `<ul><li> <div class="img_area"><a href="/biz/biza/selectBIZA200Detail.do?policyNewsId=NEWS_1276&amp;rows=15"><img></a></div><div class="txt_area"><a href="#" title="x">「2025년 기준 중소기업실태조사」 결과 발표</a></div><div class="btm_info"><span class="date">${D}</span></div></li></ul>`,
  'www.smes.go.kr/binet/board/list.do': u => `<tr><td>2106</td><td>경기도</td><td class="al"><a href="javascript:fncEditView(99982${u.searchParams.get('frefaceCode').length},${D.replaceAll('-', '')}023654, 'view');"><p><strong>[한빛대학교 창업보육센터]</strong></p>${{ ENTERPRISERECRUIT: '신규 입주기업 모집', CENTERRECRUIT: '창업보육 매니저 채용', ANNOUNCE: '인턴십 참여기업 안내' }[u.searchParams.get('frefaceCode')]} 공고 모..</a></td><td>${D} ~ ${today(12)}</td><td>28</td></tr>`,
  'www.smes.go.kr/binet/board/editView.do': '<div class="board-view-wrap01"><p class="subj">공고</p><div class="cont"><p><img src="http://www.smes.go.kr/binet/a.png"></p></div><div class="file-wrap"></div></div>',
  'www.smes.go.kr/binet/a.png': Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20000)]),
};
export const calls = [], log = [];
export const mirror = (port, answer) => new Promise(ok => { const s = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/v1/messages') { let b = ''; for await (const c of req) b += c; const j = JSON.parse(b); calls.push({ h: req.headers, j }); const r = answer(j); res.writeHead(r.status || 200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(r.body)); }
  log.push(u.pathname + u.search);
  const p = pages[u.pathname.slice(1)]; if (!p) return res.writeHead(404).end();
  const v = typeof p === 'function' ? p(u) : p; res.writeHead(200, { 'content-type': Buffer.isBuffer(v) ? 'application/octet-stream' : 'text/html; charset=utf-8' }).end(v);
}).listen(port, '127.0.0.1', () => ok(s)); });
