#!/usr/bin/env bash
# AI(ai-api·ai-worker)를 개발 서버에 배포한다.
# GitLab CI의 deploy-ai job(배포 Runner, shell executor)이 develop 머지 때 실행한다.
#
# 수동 실행 (서버, 저장소 루트에서): bash infra/deploy/deploy-ai.sh [이미지 태그]
#   태그를 생략하면 커밋 번호를 쓴다.
#
# 순서: 지금 버전 기억 → 새 이미지 빌드 → 두 컨테이너 교체 → 상태 확인
#       → 실패하면 이전 버전으로 되돌리고 실패로 끝남 / 성공하면 옛 이미지 정리
set -euo pipefail
cd "$(dirname "$0")/../.."

TAG="${1:-${CI_COMMIT_SHORT_SHA:-$(git rev-parse --short HEAD)}}"
NEW_IMAGE="oinkoink-ai:$TAG"
COMPOSE=(docker compose -f infra/deploy/ai-compose.yaml)
# AI 이미지에는 curl이 없어 같은 네트워크에 임시 curl 컨테이너를 띄워 밖에서 확인한다
CURL_IMAGE=curlimages/curl:8.23.0
# 되돌릴 수 있게 최근 이미지 몇 개는 남긴다
KEEP_IMAGES=3
# ai-worker가 이 시간 동안 재시작 없이 떠 있으면 정상으로 본다
WORKER_WATCH_SECONDS=15

# ai-api의 health가 UP이 될 때까지 최대 60초 기다린다
api_ok() {
  for _ in $(seq 1 30); do
    if docker run --rm --network oinkoink "$CURL_IMAGE" -sf -m 3 http://ai-api:8000/health 2>/dev/null \
      | grep -q '"status":"UP"'; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# ai-worker는 HTTP 포트가 없어서, 일정 시간 동안 꺼지거나 재시작하지 않았는지로 본다
worker_ok() {
  sleep "$WORKER_WATCH_SECONDS"
  [[ $(docker inspect --format '{{.State.Running}} {{.RestartCount}}' oinkoink-ai-worker 2>/dev/null) == "true 0" ]]
}

show_logs() {
  echo "--- ai-api 최근 로그" >&2
  docker logs --tail 30 oinkoink-ai-api >&2 || true
  echo "--- ai-worker 최근 로그" >&2
  docker logs --tail 30 oinkoink-ai-worker >&2 || true
}

echo "==> [1/5] 지금 버전 확인"
PREV_IMAGE=$(docker inspect --format '{{.Config.Image}}' oinkoink-ai-api 2>/dev/null || true)
echo "    현재: ${PREV_IMAGE:-없음 (첫 배포)}"
echo "    새로: $NEW_IMAGE"

echo "==> [2/5] 이미지 빌드"
docker build -t "$NEW_IMAGE" ai

echo "==> [3/5] 컨테이너 교체 (ai-api, ai-worker)"
AI_IMAGE="$NEW_IMAGE" "${COMPOSE[@]}" up -d

echo "==> [4/5] 상태 확인 (ai-api /health, ai-worker ${WORKER_WATCH_SECONDS}초 유지)"
if ! api_ok || ! worker_ok; then
  echo "❌ 새 버전이 정상적으로 뜨지 않았습니다." >&2
  show_logs
  if [[ -n $PREV_IMAGE && $PREV_IMAGE != "$NEW_IMAGE" ]]; then
    echo "==> 이전 버전으로 되돌립니다: $PREV_IMAGE" >&2
    AI_IMAGE="$PREV_IMAGE" "${COMPOSE[@]}" up -d
    if api_ok && worker_ok; then
      echo "    되돌리기 성공. AI는 이전 버전으로 동작 중입니다." >&2
    else
      echo "    ⚠️ 되돌린 버전도 정상이 아닙니다. 서버에서 직접 확인이 필요합니다." >&2
    fi
  fi
  exit 1
fi
echo "    ✅ ai-api UP, ai-worker 실행 중"
docker logs --tail 3 oinkoink-ai-worker 2>&1 | sed 's/^/    worker: /'

echo "==> [5/5] 옛 이미지 정리 (최근 $KEEP_IMAGES개 유지)·3일 넘은 빌드 캐시 정리"
docker images oinkoink-ai --format '{{.Repository}}:{{.Tag}}' \
  | tail -n +$((KEEP_IMAGES + 1)) \
  | grep -vx "$NEW_IMAGE" \
  | xargs -r docker rmi || true
docker image prune -f >/dev/null
# 배포마다 빌드 캐시가 새로 생기고 상한이 없어 77.6GB까지 쌓였다(S15P31A303-632). 최근 3일 치만 남긴다.
# 빌드 캐시만 지운다. 볼륨은 지우지 않는다(docker volume prune 금지: 예전 DB 데이터 볼륨이 있다)
docker builder prune -f --filter until=72h | tail -n 1 | sed "s/^/    /" || true

echo
echo "배포 완료: $NEW_IMAGE (내부망 http://ai-api:8000)"
