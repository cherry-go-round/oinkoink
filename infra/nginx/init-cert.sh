#!/usr/bin/env bash
# Let's Encrypt 인증서를 처음 한 번 받는다. 이후 갱신은 certbot 컨테이너가 자동으로 한다.
#
# 사용법: bash init-cert.sh <이메일> [--staging] [--force]
#   <이메일>   인증서 만료 알림을 받을 주소. 저장소에 남기지 않도록 실행할 때만 넘긴다
#   --staging  Let's Encrypt 시험 서버에서 발급한다. 실서버는 같은 도메인의 주간 발급 횟수 제한이 있어
#              처음에는 시험 서버로 절차가 맞는지 확인한 뒤 실서버로 다시 실행한다
#   --force    이미 받은 인증서가 있어도 지우고 다시 받는다 (시험 인증서 → 실서버 인증서로 바꿀 때)
#
# 주의: 이 스크립트는 certbot --agree-tos로 Let's Encrypt 가입자 약관에 동의한다.
set -euo pipefail
cd "$(dirname "$0")"

EMAIL=""
STAGING_ARG=""
FORCE=false
for arg in "$@"; do
  case "$arg" in
    --staging) STAGING_ARG="--staging" ;;
    --force) FORCE=true ;;
    *) EMAIL="$arg" ;;
  esac
done
if [[ -z $EMAIL ]]; then
  echo "사용법: bash $0 <이메일> [--staging] [--force]" >&2
  exit 1
fi

DOMAINS=(oinkoink.kr www.oinkoink.kr)
MAIN=${DOMAINS[0]}
LIVE=/etc/letsencrypt/live/$MAIN

# certbot 컨테이너 안에서 명령을 한 번 실행하고 지운다 (갱신 반복 entrypoint 대신 sh 사용)
in_certbot() {
  docker compose run --rm --entrypoint sh certbot -c "$1"
}

if in_certbot "test -f /etc/letsencrypt/renewal/$MAIN.conf" && ! $FORCE; then
  echo "이미 발급된 인증서가 있습니다. 다시 받으려면 --force를 붙이세요."
  exit 0
fi

echo "==> [1/5] 임시 인증서 생성"
# Nginx는 443 설정의 인증서 파일이 없으면 시작하지 못한다.
# 진짜 인증서를 받으려면 Nginx가 80번에서 응답해야 하므로, 하루짜리 자체 서명 인증서로 먼저 띄운다
in_certbot "rm -rf /etc/letsencrypt/live/$MAIN /etc/letsencrypt/archive/$MAIN /etc/letsencrypt/renewal/$MAIN.conf \
  && mkdir -p $LIVE \
  && openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
       -keyout $LIVE/privkey.pem -out $LIVE/fullchain.pem -subj /CN=localhost"

echo "==> [2/5] Nginx 시작"
docker compose up -d nginx
docker compose exec nginx nginx -t

echo "==> [3/5] 임시 인증서 삭제"
# 남겨 두면 certbot이 같은 이름 폴더를 보고 oinkoink.kr-0001 같은 새 폴더에 저장해 Nginx 경로와 어긋난다
in_certbot "rm -rf $LIVE"

echo "==> [4/5] Let's Encrypt 인증서 발급 ${STAGING_ARG:+(시험 서버)}"
DOMAIN_ARGS=()
for d in "${DOMAINS[@]}"; do DOMAIN_ARGS+=(-d "$d"); done
docker compose run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot \
  "${DOMAIN_ARGS[@]}" \
  --email "$EMAIL" --agree-tos --no-eff-email \
  --non-interactive $STAGING_ARG

echo "==> [5/5] Nginx에 새 인증서 반영, 자동 갱신 시작"
docker compose exec nginx nginx -s reload
docker compose up -d certbot

echo
echo "완료! https://$MAIN 에서 확인하세요."
if [[ -n $STAGING_ARG ]]; then
  echo "시험 인증서라 브라우저에서 '안전하지 않음'이 정상입니다. 확인되면 실서버로 다시 받으세요:"
  echo "  bash $0 <이메일> --force"
fi
