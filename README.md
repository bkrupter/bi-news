# BI-NEWS.COM 홈페이지

창업·창업보육 전문 인터넷신문 홈페이지와 편집국(관리자) 프로그램입니다. Node.js 22.13 이상만 있으면 되고, 추가로 설치할 패키지는 없습니다.

## 내 컴퓨터에서 보기

1. https://nodejs.org 에서 Node.js LTS를 설치합니다.
2. 이 폴더에서 터미널을 열고 실행합니다.

```bash
npm start
```

3. 홈페이지는 http://localhost:3000, 관리자는 http://localhost:3000/admin 입니다.
4. 처음 실행하면 관리자 이메일과 비밀번호가 터미널에 표시됩니다. `data/최초-관리자-비밀번호.txt`에도 저장되므로, 로그인해 비밀번호를 바꾼 뒤 파일을 삭제하세요.

## 기사 발행 순서

1. 편집자가 기사를 쓰고 **저장하고 승인 요청**을 누릅니다.
2. 대표자가 기사를 열어 내용을 확인합니다.
3. **사실관계와 출처를 확인했습니다**에 표시하고 **승인하고 발행**을 누릅니다. 고칠 내용이 있으면 사유를 적어 반려합니다.
4. 발행 뒤 오류를 고칠 때 정정 내용을 적으면 기사 아래에 ‘바로잡습니다’로 표시됩니다.

## 정식 개통 전 확인할 일

- [ ] 관리자 비밀번호 변경
- [ ] 관리자 > 현황에서 예시 기사 모두 삭제
- [ ] 관리자 > 사이트 설정에서 등록번호, 등록일, 편집인, 청소년보호책임자, 이메일, 전화, 주소 입력
- [ ] 이용약관, 개인정보처리방침, 청소년보호정책 검토 (현재 문안은 초안)
- [ ] ‘자료 신청’ 카드로 보낼 PDF 준비
- [ ] 뉴스레터를 보낼 메일 발송 서비스 결정 (구독자 명단은 CSV로 내려받음)
- [ ] 백업 일정 설정

## 메뉴 단계

지금은 엑셀의 **1단계 초기** 메뉴(대메뉴 6개, 소메뉴 14개)만 열려 있습니다. 관리자 > 사이트 설정의 **공개할 메뉴 단계**를 바꾸면 2단계, 3단계 메뉴가 열립니다.

## 서버에 올리기 (Ubuntu + Caddy)

Node.js 22.13 이상과 Caddy를 설치한 서버를 기준으로 합니다. 도메인 관리 화면에서 `bi-news.com`과 `www.bi-news.com`의 A 레코드를 서버 IP로 지정하세요.

```bash
sudo useradd --system binews
sudo cp -r bi-news /opt/bi-news
sudo cp /opt/bi-news/deploy/bi-news.service /etc/systemd/system/
sudo cp /opt/bi-news/deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable --now bi-news
sudo systemctl reload caddy
sudo journalctl -u bi-news | grep -A3 "최초 관리자"
```

Caddy가 HTTPS 인증서를 자동으로 발급합니다. `/etc/caddy/Caddyfile`을 이미 쓰고 있다면 덮어쓰지 말고 내용을 합치세요. 기사와 사진은 `/var/lib/bi-news`에 저장됩니다.

백업:

```bash
sudo -u binews DATA_DIR=/var/lib/bi-news node /opt/bi-news/scripts/backup.js
```

백업 폴더는 서버 밖에도 보관하세요.

## 설정값

| 환경 변수 | 뜻 | 기본값 |
|---|---|---|
| `PORT`, `HOST` | 접속 포트와 주소 | `3000`, `0.0.0.0` |
| `DATA_DIR` | 기사 DB와 사진 저장 위치 | `./data` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | 처음 만들 관리자 계정 | `admin@bi-news.com`, 임의 생성 |
| `TRUST_PROXY` | Caddy 같은 프록시 뒤에서 `1` | 없음 |

글꼴은 Pretendard(SIL Open Font License 1.1)입니다. 자동 검사는 `npm test`로 실행합니다.
