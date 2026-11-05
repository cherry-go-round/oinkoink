#!/usr/bin/env bash
# Nginx 설정을 개발 서버에 배포한다.
# GitLab CI의 deploy-nginx job(배포 Runner, shell executor)이 develop 머지 때 실행한다.
#
# 수동 실행 (서버, 저장소 루트에서): bash infra/deploy/deploy-nginx.sh
#
# Nginx·Certbot은 서버 폴더 /opt/oinkoink/nginx에서 돈다(compose 프로젝트 oinkoink-edge).
# 이 스크립트는 저장소의 infra/nginx/compose.yaml·conf.d/*.conf를 그 폴더로 복사해 반영한다.
# Runner 작업 폴더를 직접 마운트하지 않는 이유: job마다 위치가 바뀌고, 인증서 볼륨이 이 프로젝트에 묶여 있다.
#
# 순서: 서버 폴더 확인 → 새 설정 검사 → 지금 설정 보관 후 복사 → 반영(reload) → 확인
#       → 새 설정 검사가 실패하면 서버를 건드리지 않고 실패로 끝남
#       → 반영·확인이 실패하면 보관한 설정으로 되돌리고 실패로 끝남
set -euo pipefail
cd "$(dirname "$0")/../.."

SRC=infra/nginx
NGINX_DIR="${NGINX_DIR:-/opt/oinkoink/nginx}"
PREV_DIR="$NGINX_DIR/.previous"
CONTAINER=oinkoink-nginx
SITE_HOST=oinkoink.kr
# deploy-backend.sh와 같은 curl 이미지. oinkoink 네트워크에서 Nginx 컨테이너에 바로 붙어 확인한다
# (주소는 https://oinkoink.kr 그대로라 인증서·server_name까지 실제와 같이 검사된다)
CURL_IMAGE=curlimages/curl:8.23.0
# 로컬 시험에서 자체 서명 인증서를 쓸 때만 "-k"를 넣는다. 서버에서는 비워 둔다
CURL_EXTRA="${CURL_EXTRA:-}"

edge() { (cd "$NGINX_DIR" && docker compose "$@"); }

# 주소의 HTTP 상태 코드. 연결 실패는 000
status_of() {
  # shellcheck disable=SC2086 # CURL_EXTRA는 옵션 여러 개를 나눠 넘긴다
  docker run --rm --network oinkoink "$CURL_IMAGE" -s -o /dev/null -w '%{http_code}' -m 5 $CURL_EXTRA \
    --connect-to "$SITE_HOST:443:$CONTAINER:443" "https://$SITE_HOST$1" 2>/dev/null || true
}

# 실행 중인 Nginx가 읽는 설정이 $1(반영한 설정 폴더)과 같고, 웹은 200, /api는 Nginx 오류(502·503·504·연결 실패)가 아닌지 최대 20초 확인한다.
# /api의 404·401 등은 백엔드가 답한 것이라 정상으로 본다
site_ok() {
  local f web api
  for f in "$1"/conf.d/*.conf; do
    if ! docker exec "$CONTAINER" cat "/etc/nginx/conf.d/$(basename "$f")" | cmp -s - "$f"; then
      echo "    실행 중인 Nginx의 $(basename "$f")가 반영한 파일과 다릅니다" >&2
      return 1
    fi
  done
  for _ in $(seq 1 10); do
    web=$(status_of /)
    api=$(status_of /api/)
    if [[ $web == 200 && ! $api =~ ^(000|502|503|504)$ ]]; then
      echo "    웹 $web, /api $api"
      return 0
    fi
    sleep 2
  done
  echo "    웹 $web, /api $api (웹 200, /api 502·503·504·000 아님이어야 함)" >&2
  return 1
}

# 서버 폴더에 설정을 놓고 반영한다. compose가 바뀌었으면 up -d가 컨테이너를 다시 만들고, conf.d만 바뀌었으면 reload만 일어난다.
# if 조건 안에서 부르면 set -e가 꺼지므로 &&로 이어 한 단계라도 실패하면 바로 실패를 돌려준다
apply_from() {
  install -m 644 "$1/compose.yaml" "$NGINX_DIR/compose.yaml" \
    && rm -f "$NGINX_DIR"/conf.d/*.conf \
    && install -m 644 "$1"/conf.d/*.conf "$NGINX_DIR/conf.d/" \
    && edge up -d \
    && docker exec "$CONTAINER" nginx -t \
    && docker exec "$CONTAINER" nginx -s reload
}

rollback() {
  echo "==> 이전 설정으로 되돌립니다" >&2
  if apply_from "$PREV_DIR" && site_ok "$PREV_DIR"; then
    echo "    되돌리기 성공. Nginx는 이전 설정으로 동작 중입니다." >&2
  else
    echo "    ⚠️ 되돌린 설정도 정상이 아닙니다. 서버에서 직접 확인이 필요합니다 (infra/nginx/README.md)." >&2
  fi
}

echo "==> [1/5] 서버 폴더 확인: $NGINX_DIR"
if [[ ! -w $NGINX_DIR || ! -w $NGINX_DIR/conf.d ]]; then
  echo "❌ $NGINX_DIR에 쓸 수 없습니다. 서버에서 gitlab-runner에게 권한을 주세요 (infra/nginx/README.md \"자동 배포 → 서버 준비\")." >&2
  exit 1
fi

echo "==> [2/5] 새 설정 검사 (서버는 아직 그대로)"
# 저장소의 새 compose·conf.d로 임시 Nginx를 띄워 문법을 본다. 같은 프로젝트(oinkoink-edge)라 실제 인증서 볼륨을 읽고,
# run은 포트를 열지 않아 운영 중인 Nginx와 부딪히지 않는다
docker compose -f "$SRC/compose.yaml" config -q
if ! docker compose -f "$SRC/compose.yaml" run --rm --no-deps -T nginx nginx -t; then
  echo "❌ 새 설정에 오류가 있습니다. 서버는 그대로입니다." >&2
  exit 1
fi

echo "==> [3/5] 지금 설정 보관 후 새 설정 복사"
rm -rf "$PREV_DIR"
mkdir -p "$PREV_DIR/conf.d"
cp "$NGINX_DIR/compose.yaml" "$PREV_DIR/"
cp "$NGINX_DIR"/conf.d/*.conf "$PREV_DIR/conf.d/"

echo "==> [4/5] 반영"
if ! apply_from "$SRC"; then
  echo "❌ 반영에 실패했습니다." >&2
  rollback
  exit 1
fi

echo "==> [5/5] 확인 (https://$SITE_HOST)"
if ! site_ok "$SRC"; then
  echo "❌ 반영 후 확인에 실패했습니다." >&2
  rollback
  exit 1
fi
echo "    ✅ 반영 확인"

echo
echo "배포 완료: Nginx 설정 → https://$SITE_HOST"
