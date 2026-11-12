#!/usr/bin/env bash
# 백엔드를 개발 서버에 배포한다.
# GitLab CI의 deploy-backend job(배포 Runner, shell executor)이 develop 머지 때 실행한다.
#
# 수동 실행 (서버, 저장소 루트에서): bash infra/deploy/deploy-backend.sh [이미지 태그]
#   태그를 생략하면 커밋 번호를 쓴다.
#
# 순서: 지금 버전 기억 → 새 이미지 빌드 → 컨테이너 교체 → 상태 확인
#       → 실패하면 이전 버전으로 되돌리고 실패로 끝남 / 성공하면 옛 이미지 정리
set -euo pipefail
cd "$(dirname "$0")/../.."

TAG="${1:-${CI_COMMIT_SHORT_SHA:-$(git rev-parse --short HEAD)}}"
NEW_IMAGE="oinkoink-backend:$TAG"
COMPOSE=(docker compose -f infra/deploy/compose.yaml)
# 백엔드 이미지에는 curl이 없어 같은 네트워크에 임시 curl 컨테이너를 띄워 밖에서 확인한다
CURL_IMAGE=curlimages/curl:8.23.0
# 되돌릴 수 있게 최근 이미지 몇 개는 남긴다. 이미지 하나가 약 475MB라 계속 쌓이면 디스크를 채운다
KEEP_IMAGES=3

# health가 UP이 될 때까지 최대 60초 기다린다.
# actuator는 관리 포트 8090에 있다(S15P31A303-289). 그 전 이미지는 8080에 있어서,
# 이전 버전으로 되돌릴 때도 맞게 확인하도록 8090이 응답하지 않으면 8080을 본다
health_ok() {
  for _ in $(seq 1 30); do
    if docker run --rm --network oinkoink "$CURL_IMAGE" -sf -m 3 http://backend:8090/actuator/health 2>/dev/null \
      | grep -q '"status":"UP"' \
      || docker run --rm --network oinkoink "$CURL_IMAGE" -sf -m 3 http://backend:8080/actuator/health 2>/dev/null \
      | grep -q '"status":"UP"'; then
      return 0
    fi
    sleep 2
  done
  return 1
}

echo "==> [1/5] 지금 버전 확인"
PREV_IMAGE=$(docker inspect --format '{{.Config.Image}}' oinkoink-backend 2>/dev/null || true)
echo "    현재: ${PREV_IMAGE:-없음 (첫 배포)}"
echo "    새로: $NEW_IMAGE"

echo "==> [2/5] 이미지 빌드"
docker build -t "$NEW_IMAGE" backend

echo "==> [3/5] 컨테이너 교체"
BACKEND_IMAGE="$NEW_IMAGE" "${COMPOSE[@]}" up -d

echo "==> [4/5] 상태 확인 (:8090/actuator/health)"
if ! health_ok; then
  echo "❌ 새 버전이 정상적으로 뜨지 않았습니다. 최근 로그:" >&2
  docker logs --tail 50 oinkoink-backend >&2 || true
  if [[ -n $PREV_IMAGE && $PREV_IMAGE != "$NEW_IMAGE" ]]; then
    echo "==> 이전 버전으로 되돌립니다: $PREV_IMAGE" >&2
    BACKEND_IMAGE="$PREV_IMAGE" "${COMPOSE[@]}" up -d
    if health_ok; then
      echo "    되돌리기 성공. 서비스는 이전 버전으로 동작 중입니다." >&2
    else
      echo "    ⚠️ 되돌린 버전도 정상이 아닙니다. 서버에서 직접 확인이 필요합니다." >&2
    fi
  fi
  exit 1
fi
echo "    ✅ UP"

echo "==> [5/5] 옛 이미지 정리 (최근 $KEEP_IMAGES개 유지)·3일 넘은 빌드 캐시 정리"
docker images oinkoink-backend --format '{{.Repository}}:{{.Tag}}' \
  | tail -n +$((KEEP_IMAGES + 1)) \
  | grep -vx "$NEW_IMAGE" \
  | xargs -r docker rmi || true
docker image prune -f >/dev/null
# 배포마다 빌드 캐시가 새로 생기고 상한이 없어 77.6GB까지 쌓였다(S15P31A303-632). 최근 3일 치만 남긴다.
# 빌드 캐시만 지운다. 볼륨은 지우지 않는다(docker volume prune 금지: 예전 DB 데이터 볼륨이 있다)
docker builder prune -f --filter until=72h | tail -n 1 | sed "s/^/    /" || true

echo
echo "배포 완료: $NEW_IMAGE → https://oinkoink.kr/api"
