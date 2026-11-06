#!/usr/bin/env bash
# GitLab Runner 설치·등록 스크립트 (개발 서버에서 setup-server.sh 실행 후 사용)
# SSAFY GitLab에는 공용(instance) Runner가 없어서 프로젝트 전용 Runner를 직접 둔다.
#
# 사전 준비: GitLab > Settings > CI/CD > Runners > New project runner
#   - "Run untagged jobs" 체크 (.gitlab-ci.yml의 job에 tag를 쓰지 않음)
#   - 생성 후 나오는 토큰(glrt-로 시작)을 복사
#
# 사용법: sudo bash install-gitlab-runner.sh   (토큰은 실행 중에 입력, 화면·기록에 남지 않음)
set -euo pipefail

GITLAB_URL=https://lab.ssafy.com
# config.toml의 Runner 전체(검사용 + 배포용) 동시 실행 상한 = 검사 2 + 배포 1
# 1이면 서로 다른 MR·파트의 job이 모두 한 줄로 서서 파이프라인 시간의 절반 이상을 대기로 쓴다
CONCURRENT=3
# 검사 job 동시 실행 수. 개발 서버와 같은 EC2라 많이 돌리면 서비스가 느려지고, 스왑이 없어 메모리가 바닥나면 서비스 컨테이너가 죽는다 → 2개까지만
CHECK_LIMIT=2
# 검사 job 캐시(Gradle·npm·uv)를 두는 서버 폴더. 이름 없는 볼륨(/cache)은 동시 실행 칸마다 따로 생겨
# 앞 job과 같은 칸에서 돌 때만 캐시가 맞았다 → 칸끼리 같은 폴더를 쓴다(S15P31A303-474, infra/deploy/README.md "검사 Runner 캐시 공유")
CACHE_DIR=/srv/gitlab-runner/cache

if [[ $EUID -ne 0 ]]; then
  echo "sudo로 실행해 주세요: sudo bash $0" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker가 없습니다. setup-server.sh를 먼저 실행하세요." >&2
  exit 1
fi

echo "==> [1/3] GitLab Runner 설치"
if command -v gitlab-runner >/dev/null 2>&1; then
  echo "    이미 설치됨: $(gitlab-runner --version | head -1)"
else
  # GitLab 공식 apt 저장소
  curl -fsSL https://packages.gitlab.com/install/repositories/runner/gitlab-runner/script.deb.sh | bash
  apt-get install -y gitlab-runner
fi

echo "==> [2/3] Runner 등록"
if gitlab-runner list 2>&1 | grep -q "$GITLAB_URL"; then
  echo "    이미 등록됨 (다시 등록하려면 'sudo gitlab-runner unregister --all-runners' 후 실행)"
else
  read -rsp "    Runner 토큰(glrt-...) 입력: " RUNNER_TOKEN
  echo
  # 숨김 입력이라 붙여넣기가 안 된 채 Enter를 쳐도 알아채기 어렵다 → 빈 토큰으로 등록을 시도하지 않게 막는다
  if [[ $RUNNER_TOKEN != glrt-* ]]; then
    echo "토큰이 비어 있거나 glrt-로 시작하지 않습니다. 다시 실행해 주세요." >&2
    exit 1
  fi
  # docker executor: job마다 깨끗한 컨테이너에서 실행해 이전 job의 찌꺼기가 결과에 영향을 주지 않게 한다
  # privileged: BE 테스트(Testcontainers)가 job 안에서 별도 Docker(docker:dind)를 띄우기 위해 필요
  #   서버의 docker.sock을 공유하는 방식은 쓰지 않는다:
  #   - setup-server.sh가 Docker 포트 기본 바인딩을 127.0.0.1로 바꿔서, 테스트 DB 포트에 job이 접속하지 못함
  #   - 테스트 컨테이너가 개발 서버의 실제 서비스(DB 등)와 같은 Docker에 섞임
  # pull policy if-not-present: 기본값 always는 job마다 이미지가 바뀌었는지 Docker Hub에 확인해 준비가 느리고(be-test 22초),
  #   Docker Hub가 느리거나 요청 제한에 걸리면 job이 실패한다. 서버에 있는 이미지를 쓰고, 새 버전은 사람이 받는다
  #   (infra/deploy/README.md "검사 Runner 이미지 pull 정책")
  mkdir -p "$CACHE_DIR"
  gitlab-runner register --non-interactive \
    --url "$GITLAB_URL" \
    --token "$RUNNER_TOKEN" \
    --name oinkoink-dev-server \
    --executor docker \
    --limit "$CHECK_LIMIT" \
    --docker-image alpine:latest \
    --docker-privileged \
    --docker-pull-policy if-not-present \
    --docker-volumes "$CACHE_DIR:/cache"
  unset RUNNER_TOKEN
fi

echo "==> [3/3] 동시 실행 개수 제한 (concurrent = $CONCURRENT)"
sed -i "s/^concurrent = .*/concurrent = $CONCURRENT/" /etc/gitlab-runner/config.toml
gitlab-runner restart

echo
gitlab-runner verify
echo
echo "완료! GitLab > Settings > CI/CD > Runners 에서 초록불(online)인지 확인하세요."
