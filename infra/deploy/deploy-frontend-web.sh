#!/usr/bin/env bash
# FE 웹 빌드를 개발 서버에 배포한다.
# GitLab CI의 deploy-frontend-web job(배포 Runner, shell executor)이 develop 머지 때 실행한다.
# 웹 파일은 앞 단계 fe-web-export가 만든 artifact(frontend/dist)를 받는다.
#
# 수동 실행 (서버, 저장소 루트에서): bash infra/deploy/deploy-frontend-web.sh <웹 파일 폴더> [버전 이름]
#   버전 이름을 생략하면 커밋 번호를 쓴다.
#
# 서버 폴더 (Nginx가 /usr/share/nginx/web으로 읽기 전용 마운트):
#   /opt/oinkoink/web/releases/<커밋 번호>/   버전별 웹 파일
#   /opt/oinkoink/web/current → releases/<커밋 번호>   Nginx가 보여 주는 버전
#
# 순서: 받은 파일 확인 → 새 버전 폴더에 복사 → current를 새 버전으로 전환 → 화면 확인
#       → 실패하면 이전 버전으로 되돌리고 실패로 끝남 / 성공하면 옛 버전 정리
set -euo pipefail
cd "$(dirname "$0")/../.."

SRC="${1:?웹 파일 폴더를 지정하세요 (예: frontend/dist)}"
TAG="${2:-${CI_COMMIT_SHORT_SHA:-$(git rev-parse --short HEAD)}}"
WEB_ROOT="${WEB_ROOT:-/opt/oinkoink/web}"
SITE_URL="${SITE_URL:-https://oinkoink.kr/}"
# 서버에 curl이 없어도 되도록 deploy-backend.sh와 같은 curl 이미지를 쓴다
CURL_IMAGE=curlimages/curl:8.23.0
# 되돌릴 수 있게 최근 버전 몇 개는 남긴다. 한 버전이 약 1~2MB라 부담은 작다
KEEP_RELEASES=3

RELEASES="$WEB_ROOT/releases"
NEW_DIR="$RELEASES/$TAG"

# current를 releases/<버전>으로 바꾼다. 컨테이너 안에서도 같은 위치를 가리키도록 상대 경로로 만들고,
# 새 링크를 만든 뒤 이름만 바꿔(mv -T) 바뀌는 순간에도 링크가 없는 시점이 생기지 않게 한다
switch_to() {
  ln -sfn "releases/$1" "$WEB_ROOT/current.tmp"
  mv -Tf "$WEB_ROOT/current.tmp" "$WEB_ROOT/current"
}

# 사이트가 새 index.html을 주는지 최대 20초 확인한다.
# index.html이 불러오는 JS 파일 이름(빌드마다 해시가 바뀜)이 응답에 있으면 새 버전이다
site_ok() {
  local bundle
  bundle=$(grep -o '_expo/static/js/web/[^"]*\.js' "$NEW_DIR/index.html" | head -n 1 || true)
  # 이름을 못 찾으면 아무 응답이나 통과하게 되므로 실패로 본다
  [[ -n $bundle ]] || return 1
  for _ in $(seq 1 10); do
    if docker run --rm "$CURL_IMAGE" -sf -m 5 -H 'Cache-Control: no-cache' "$SITE_URL" 2>/dev/null \
      | grep -qF "$bundle"; then
      return 0
    fi
    sleep 2
  done
  return 1
}

echo "==> [1/5] 받은 웹 파일 확인: $SRC"
if [[ ! -f $SRC/index.html ]]; then
  echo "❌ $SRC/index.html이 없습니다. fe-web-export job 결과를 확인하세요. 서버는 그대로입니다." >&2
  exit 1
fi
if [[ ! -w $RELEASES ]]; then
  echo "❌ $RELEASES에 쓸 수 없습니다. 서버에서 폴더를 만들고 gitlab-runner에게 권한을 주세요 (infra/deploy/README.md)." >&2
  exit 1
fi
PREV=$(readlink "$WEB_ROOT/current" 2>/dev/null | sed 's#^releases/##' || true)
echo "    현재: ${PREV:-없음 (첫 배포)}"
echo "    새로: $TAG"

echo "==> [2/5] 새 버전 폴더에 복사"
rm -rf "$NEW_DIR"
cp -R "$SRC" "$NEW_DIR"
# Nginx 작업 프로세스(nginx 사용자)가 읽을 수 있게 한다
chmod -R a+rX "$NEW_DIR"

echo "==> [3/5] current 전환"
switch_to "$TAG"

echo "==> [4/5] 화면 확인 ($SITE_URL)"
if ! site_ok; then
  echo "❌ $SITE_URL에서 새 버전이 보이지 않습니다. Nginx 설정(infra/nginx)이 서버에 반영됐는지 확인하세요." >&2
  if [[ -n $PREV && $PREV != "$TAG" && -d $RELEASES/$PREV ]]; then
    echo "==> 이전 버전으로 되돌립니다: $PREV" >&2
    switch_to "$PREV"
    # 실패한 버전은 남겨 두지 않는다. 남기면 다음 정리 때 정상 버전 대신 자리를 차지한다
    rm -rf "$NEW_DIR"
  fi
  exit 1
fi
echo "    ✅ 새 버전 확인"

echo "==> [5/5] 옛 버전 정리 (최근 $KEEP_RELEASES개 유지)"
# 최근에 만든 순서로 정렬해 앞의 몇 개를 남긴다. 지금 보여 주는 버전은 지우지 않는다
ls -1t "$RELEASES" \
  | tail -n +$((KEEP_RELEASES + 1)) \
  | { grep -vx "$TAG" || true; } \
  | while read -r old; do rm -rf "${RELEASES:?}/$old"; done

echo
echo "배포 완료: 웹 $TAG → $SITE_URL"
