# S15P31A303-388 — 오래된 배포 job 차단과 deploy-ai 실행 조건 축소

## 1. 머리말

- 티켓: [S15P31A303-388](https://ssafy.atlassian.net/browse/S15P31A303-388)
- 브랜치: `ci/S15P31A303-388-deploy-order`
- 계획서: [S15P31A303-388-deploy-order.md](../../plan/infra/S15P31A303-388-deploy-order.md)
- 한 줄 요약: 2026-11-03 dev-ai가 옛 커밋으로 돌아간 원인을 확인했다. `deploy-ai`는 이미지에 들어가는 파일이 바뀔 때만 실행되게 줄였다. 배포 순서 설정(`oldest_first`)은 GitLab API로 바꾸도록 문서화했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `.gitlab-ci.yml` | `deploy-ai.rules.changes`를 `ai/**/*`·`.gitlab-ci.yml`에서 이미지 COPY 대상과 배포 파일 목록으로 바꿈 |
| `infra/deploy/README.md` | "배포 순서와 오래된 배포 차단" 절 추가, "AI 배포" 절의 job 생성 조건 갱신 |
| GitLab 프로젝트 설정 | 저장소 밖. `dev-server` `process_mode`를 `oldest_first`로 변경(가은님이 API로 적용) |

## 3. 코드

### 원인

| 머지 | 시각 | deploy-ai를 만든 변경 |
| --- | --- | --- |
| `34d805b` (384) | 13:39 | `.gitlab-ci.yml`만 |
| `f80b87d` (275) | 13:49 | `ai/src/` 판정 코드 |
| `918b8d2` (387) | 14:07 | `.gitlab-ci.yml`만 |
| `f9970ca` (238) | 14:40 | `ai/tests/`만 |

- dev-ai 배포 목록이 `f80b87d` → `34d805b`(14:19쯤) → `f9970ca` 순이다(가은님이 GitLab 화면에서 확인). 먼저 머지된 384가 275보다 늦게 배포됐다.
- `deploy-ai.sh`는 job이 체크아웃한 커밋으로 이미지를 빌드하므로, 늦게 실행된 384 job이 275 이전 코드를 배포했다.
- 확인한 설정은 두 가지다.
  - Prevent outdated deployment jobs: 켜져 있음.
  - `dev-server` `process_mode`: `unordered`(API 조회).
- 차단 설정이 켜져 있었는데도 옛 job이 실행된 이유는 두 가지 중 하나로 본다. 384 job 페이지(재시도 여부, 대기 시간)는 확인하지 않았다. 어느 쪽이든 조치가 같아 선택 사항으로 두었다.
  - 대기열에 들어갈 때 검사를 통과한 뒤, 순서가 정해지지 않은 대기열에서 275보다 늦게 실행됐다.
  - job을 재시도했다.

### 조치

- **deploy-ai 실행 조건:** `ai/Dockerfile`이 COPY하는 파일(`pyproject.toml`, `uv.lock`, `.python-version`, `README.md`, `src`)과 `Dockerfile`·`.dockerignore`, 배포 스크립트·compose만 남겼다.
  - 이미지 내용이 같은 머지(`ai/tests/`, `ai/eval/`, `.gitlab-ci.yml`)에서는 ai-worker를 교체하지 않으므로 배치가 끊기지 않는다. 위 네 머지 가운데 275만 deploy-ai를 만들게 된다.
  - AI 검사 job(`.ai-rules`)은 바꾸지 않아 테스트 변경은 계속 검사한다.
  - `.gitlab-ci.yml`을 빼서 deploy-ai 정의만 바꾼 머지는 자동 배포되지 않는다. README에 수동 실행을 적었다.
- **배포 순서:** `process_mode`는 yml로 바꿀 수 없어, README에 확인 주소·변경 API·토큰 취급을 적었다. `oldest_first`면 같이 기다리는 job은 오래된 것부터 실행되어 마지막 배포가 최신 커밋이 된다.
- **롤백 안내:** 옛 배포 job을 재시도하면 차단을 통과할 수 있어, 되돌림 커밋이나 각 절의 "특정 버전으로 되돌리기"를 쓰라고 적었다. 배포 스크립트에 옛 태그만 넘기면 현재 checkout 코드로 다시 빌드한다는 점도 함께 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run --no-project --with pyyaml python -c "yaml.safe_load(...)"` | 성공. `deploy-ai.rules`가 의도한 `changes` 9개 경로로 파싱됨, 최상위 키 26개 유지 |
| `git diff origin/develop --stat -- .gitlab-ci.yml infra/deploy/` | 이번 변경 2개 파일만 차이 |
| README 링크 앵커(`#배포-순서와-오래된-배포-차단`, `#수동-배포되돌리기-서버`, `#ai-배포`) | 제목과 대조해 확인 |
| GitLab 설정 조회 | Prevent outdated deployment jobs 켜짐, `process_mode: unordered` (가은님 확인) |

- 생략·실행 불가 항목과 이유:
  - FE·BE·AI 애플리케이션 검사: 코드 변경이 없어 실행하지 않았다.
  - GitLab CI Lint: 로그인이 필요해 실행하지 못했다. MR 파이프라인의 `ci-check`로 확인한다.
  - `rules:changes` 실제 동작: 머지 후 develop 파이프라인에서만 확인할 수 있다(5절).
- 최신 기준 브랜치 반영 여부: `git rebase origin/develop`으로 `af228be`(381 머지) 위에 충돌 없이 반영했다. 381은 이번 변경 파일과 겹치지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - `dev-server` `process_mode`를 `oldest_first`로 변경: 가은님이 API로 적용하고, 브라우저 조회로 확인해야 한다.
- 머지 후 확인할 것:
  - 이 MR 머지 파이프라인(`.gitlab-ci.yml`·문서만 변경)에 `deploy-ai`가 **없고**, `docker inspect` 기준 AI 컨테이너 시작 시각이 그대로인지
  - 이후 `ai/src/`가 바뀐 머지에서 `deploy-ai`가 생기는지
- 위험:
  - `ai/Dockerfile`의 COPY 대상이 바뀌는데 `changes` 목록을 함께 고치지 않으면 배포가 빠진다. yml 주석과 README에 적었다.
  - 테스트만 바뀐 머지 사이에는 dev-ai 배포 기록이 최신 develop 커밋과 다를 수 있다. 이미지 내용은 같다.
- 전달 상태: 커밋·push·develop 대상 MR 생성. CI 설정 변경이라 인프라 담당 승인 후 사람이 머지한다.
