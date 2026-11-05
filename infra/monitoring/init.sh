#!/usr/bin/env bash
# 모니터링을 처음 설치한다 (개발 서버, 이 폴더에서 실행). 여러 번 실행해도 안전하다.
#   1. Grafana 관리자 비밀번호를 무작위로 만들어 .env에 저장 (이미 있으면 그대로)
#   2. 공개 대시보드를 grafana.com에서 내려받아 데이터 소스를 연결 + 저장소의 백엔드 대시보드 복사
#   3. 컨테이너 실행
# 사용법: bash init.sh
set -euo pipefail
cd "$(dirname "$0")"

# 내려받을 공개 대시보드 (grafana.com ID). 외부에서 만든 JSON이라 저장소에 넣지 않고 설치할 때 받는다
DASHBOARDS=(
  "1860:node-exporter-full"   # 서버 전체 (가장 많이 쓰는 node-exporter 대시보드)
  "14282:cadvisor"            # 컨테이너별 (compose 서비스 이름별로 표시)
)

echo "==> [1/3] Grafana 관리자 비밀번호"
if [[ -f .env ]] && grep -q '^GRAFANA_ADMIN_PASSWORD=.' .env; then
  echo "    이미 있음 (.env)"
else
  # 사람이 정한 비밀번호 대신 무작위로 길게 만든다. 화면·로그에는 출력하지 않는다.
  # umask는 괄호 안에서만 적용한다. 밖에 두면 뒤에서 만드는 대시보드 폴더까지 "나만 읽기"가 되어
  # Grafana(다른 사용자로 실행)가 대시보드를 읽지 못한다
  (umask 077 && echo "GRAFANA_ADMIN_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=' | cut -c1-32)" > .env)
  echo "    새로 만듦 → 확인: cat $(pwd)/.env"
fi
chmod 600 .env

echo "==> [2/3] 대시보드 내려받기"
mkdir -p grafana/dashboards
for item in "${DASHBOARDS[@]}"; do
  id=${item%%:*}
  name=${item#*:}
  curl -fsSL "https://grafana.com/api/dashboards/$id/revisions/latest/download" -o "grafana/dashboards/$name.json"
  # 공개 대시보드는 가져올 때 데이터 소스를 고르는 자리(${DS_...})가 비어 있다.
  # 자동 등록한 Prometheus 데이터 소스(uid: prometheus)로 채운다
  sed -i -E 's/\$\{DS_[A-Z0-9_]+\}/prometheus/g' "grafana/dashboards/$name.json"
  echo "    $name ($id)"
done
# 직접 만든 대시보드(저장소에 있음, S15P31A303-289)도 Grafana가 읽는 폴더로 복사한다
cp grafana/backend/backend.json grafana/dashboards/backend.json
echo "    backend (저장소)"
# Grafana 컨테이너는 다른 사용자(uid 472)로 실행되므로 누구나 읽을 수 있게 둔다 (비밀 정보 없음)
chmod -R a+rX grafana

echo "==> [3/3] 컨테이너 실행"
docker compose up -d
echo
echo "완료! 접속은 SSH 터널로: README.md의 '접속' 참고"
