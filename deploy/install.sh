#!/usr/bin/env bash
# BI-NEWS.COM 설치·업데이트 프로그램 (Ubuntu 24.04 전용)
#   curl -fsSL https://raw.githubusercontent.com/bkrupter/bi-news/main/deploy/install.sh | sudo bash
# 다시 실행하면 최신 버전으로 업데이트합니다. 기사와 사진은 지우지 않습니다.
set -Eeuo pipefail

main() {
REPO=${BINEWS_REPO:-https://github.com/bkrupter/bi-news}
APP=/opt/bi-news DATA=/var/lib/bi-news BACKUP=/var/backups/bi-news NODE=/opt/bi-news-node
say() { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m설치를 멈췄습니다: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'die "예상하지 못한 오류가 났습니다 (${LINENO}번째 줄). 이 화면을 캡처해 문의하세요."' ERR

[ "$(id -u)" = 0 ] || die "명령 앞에 sudo를 붙여 실행하세요."
. /etc/os-release
[ "$ID $VERSION_ID" = "ubuntu 24.04" ] || die "Ubuntu 24.04 서버가 필요합니다. 지금 서버: $PRETTY_NAME"
case $(uname -m) in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) die "지원하지 않는 서버 종류입니다." ;; esac
for s in apache2 nginx; do
  ! systemctl is-active --quiet $s || die "이 서버에서 $s 웹서버가 이미 실행 중입니다. 다른 홈페이지가 있는지 먼저 확인하세요."
done

say "1/6 필요한 프로그램 설치"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt-get update -qq
apt-get install -y -qq caddy git curl xz-utils ca-certificates poppler-utils >/dev/null

say "2/6 Node.js 설치"
URL=https://nodejs.org/dist/latest-v24.x TMP=$(mktemp -d)
curl -fsSL "$URL/SHASUMS256.txt" -o "$TMP/sums"
FILE=$(awk '{print $2}' "$TMP/sums" | grep -E "^node-v[0-9.]+-linux-$ARCH\.tar\.xz$")
VER=${FILE%.tar.xz}
if [ ! -x "$NODE/$VER/bin/node" ]; then
  curl -fsSL "$URL/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" sums | sha256sum -c --quiet -) || die "Node.js 파일이 손상되었습니다. 다시 실행하세요."
  mkdir -p "$NODE"; tar -xJf "$TMP/$FILE" -C "$NODE"
fi
ln -sfn "$NODE/$VER" "$NODE/current"
rm -rf "$TMP"

say "3/6 홈페이지 파일 내려받기"
OLD=
if [ -d "$APP/.git" ]; then
  OLD=$(git -C "$APP" rev-parse HEAD)
  git -C "$APP" fetch -q origin main
  git -C "$APP" reset -q --hard origin/main
elif [ -e "$APP" ]; then die "$APP 폴더가 이미 있습니다. 내용을 확인한 뒤 다른 곳으로 옮기세요."
else git clone -q --branch main "$REPO" "$APP"; fi

say "4/6 자동 실행과 백업 설정"
id binews >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin binews
install -d -o binews -g binews -m 750 "$DATA" "$BACKUP"
if [ -n "$OLD" ] && [ -f "$DATA/binews.db" ]; then
  runuser -u binews -- env DATA_DIR="$DATA" "$NODE/current/bin/node" --disable-warning=ExperimentalWarning "$APP/scripts/backup.js" "$BACKUP"
fi
cp "$APP"/deploy/bi-news.service "$APP"/deploy/bi-news-backup.service "$APP"/deploy/bi-news-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q bi-news bi-news-backup.timer
systemctl restart bi-news
systemctl start bi-news-backup.timer
healthy() { for _ in $(seq 20); do curl -fs http://127.0.0.1:3000/healthz >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }
if ! healthy; then
  if [ -n "$OLD" ]; then
    git -C "$APP" reset -q --hard "$OLD"; systemctl restart bi-news
    healthy && die "새 버전이 실행되지 않아 이전 버전으로 되돌렸습니다. 홈페이지는 정상입니다."
  fi
  journalctl -u bi-news -n 20 --no-pager || true
  die "홈페이지가 실행되지 않습니다. 이 화면을 캡처해 문의하세요."
fi

say "5/6 웹 주소와 보안 연결(HTTPS) 설정"
if ! cmp -s "$APP/deploy/Caddyfile" /etc/caddy/Caddyfile; then
  [ ! -f /etc/caddy/Caddyfile ] || cp /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.$(date +%Y%m%d%H%M%S).bak"
  cp "$APP/deploy/Caddyfile" /etc/caddy/Caddyfile
fi
systemctl enable -q caddy
systemctl restart caddy
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi

say "6/6 도메인 확인"
IP=$(curl -4fs --max-time 8 https://checkip.amazonaws.com || true)
MISS=
for h in www.bi-news.com bi-news.com; do
  got=$(getent ahostsv4 "$h" | awk 'NR==1{print $1}' || true)
  if [ -n "$IP" ] && [ "$got" = "$IP" ]; then echo "  $h → 이 서버로 연결됨"
  else echo "  $h → 아직 이 서버로 연결되지 않음 (현재: ${got:-없음})"; MISS=1; fi
done

printf '\n────────────────────────────────────────\n 설치를 마쳤습니다.\n────────────────────────────────────────\n'
if [ -n "$MISS" ]; then
  printf '서버 IP: %s\n도메인 관리 화면에서 @와 www의 A 레코드를 이 IP로 바꾸세요.\n' "${IP:-서버 관리 화면에서 확인}"
  printf '그 전에는 http://%s 에서 화면만 미리 볼 수 있습니다.\n' "${IP:-서버IP}"
fi
printf '홈페이지: https://www.bi-news.com\n관리자:   https://www.bi-news.com/admin\n'
F=$DATA/최초-관리자-비밀번호.txt
if [ -f "$F" ]; then printf '\n[처음 로그인 정보 - 다른 사람에게 보여주지 마세요]\n'; grep -E '^(이메일|비밀번호)' "$F"; printf '로그인해서 비밀번호를 바꾼 뒤 아래 명령으로 이 정보를 지우세요.\n  sudo rm %s\n' "$F"; fi
}
main "$@"
