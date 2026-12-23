const $ = s => document.querySelector(s);
$('.burger')?.addEventListener('click', e => { const o = document.body.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); e.currentTarget.textContent = o ? '메뉴 닫기' : '전체 메뉴'; });
$('.gnb [aria-current]')?.parentElement.scrollIntoView({ inline: 'center', block: 'nearest' });
$('[data-size]')?.addEventListener('click', e => { e.target.textContent = $('.art').classList.toggle('big') ? '글자 작게' : '글자 크게'; });
$('[data-print]')?.addEventListener('click', () => print());
$('[data-copy]')?.addEventListener('click', async e => { const b = e.target; try { await navigator.clipboard.writeText(location.href); b.textContent = '복사했습니다'; } catch { b.textContent = '주소창에서 복사하세요'; } setTimeout(() => b.textContent = '링크 복사', 2000); });
