#!/usr/bin/env bash
# 배포 전용 GitLab Runner(shell executor) 등록 스크립트
# 검사용 Runner(docker executor)는 일회용 컨테이너 안에서만 일해서 서버의 실제 컨테이너를 바꿀 수 없다.
# 배포 Runner는 서버에서 직접 docker build·compose 명령을 실행한다.
#
# 사전 준비:
#   1. install-gitlab-runner.sh로 gitlab-runner 설치
#   2. GitLab > Settings > CI/CD > Runners > New project runner
#      - Tags: deploy
#      - Run untagged jobs: 체크 해제 (검사 job이 이 Runner로 오지 않게)
#      - Protected: 체크 (보호 브랜치 develop·master의 job만 실행 → 아무 브랜치에서나 서버를 조작하지 못하게)
#      - 생성 후 토큰(glrt-로 시작) 복사
#
# 사용법: sudo bash register-deploy-runner.sh   (토큰은 실행 중에 입력, 화면·기록에 남지 않음)
set -euo pipefail

GITLAB_URL=https://lab.ssafy.com
RUNNER_NAME=oinkoink-deploy

if [[ $EUID -ne 0 ]]; then
  echo "sudo로 실행해 주세요: sudo bash $0" >&2
  exit 1
fi

if ! command -v gitlab-runner >/dev/null 2>&1; then
  echo "gitlab-runner가 없습니다. install-gitlab-runner.sh를 먼저 실행하세요." >&2
  exit 1
fi

echo "==> [1/3] 배포 Runner 등록"
if grep -q "name = \"$RUNNER_NAME\"" /etc/gitlab-runner/config.toml; then
  echo "    이미 등록됨"
else
  read -rsp "    배포 Runner 토큰(glrt-...) 입력: " RUNNER_TOKEN
  echo
  # 숨김 입력이라 붙여넣기가 안 된 채 Enter를 쳐도 알아채기 어렵다 → 빈 토큰으로 등록하지 않게 막는다
  if [[ $RUNNER_TOKEN != glrt-* ]]; then
    echo "토큰이 비어 있거나 glrt-로 시작하지 않습니다. 다시 실행해 주세요." >&2
    exit 1
  fi
  # --limit 1: 배포는 서버의 실제 컨테이너를 바꾸므로 한 번에 하나만 (.gitlab-ci.yml의 resource_group: dev-server와 같은 뜻)
  gitlab-runner register --non-interactive \
    --url "$GITLAB_URL" \
    --token "$RUNNER_TOKEN" \
    --name "$RUNNER_NAME" \
    --executor shell \
    --limit 1
  unset RUNNER_TOKEN
fi

echo "==> [2/3] 배포 권한"
# 배포 명령(docker build·compose)을 실행하려면 docker 권한이 필요하다.
# docker 권한은 서버 관리자 권한과 같으므로, 위의 Protected·태그 설정으로 실행 범위를 좁힌다
usermod -aG docker gitlab-runner
# Ubuntu 기본 .bash_logout이 셸 종료 때 화면을 지우려다 실패해서
# shell executor job이 "prepare environment" 단계에서 실패한다
rm -f /home/gitlab-runner/.bash_logout

echo "==> [3/3] 재시작·확인"
gitlab-runner restart
gitlab-runner verify
echo
echo "완료! GitLab > Settings > CI/CD > Runners 에서 $RUNNER_NAME 이 Online(태그 deploy, Protected)인지 확인하세요."
