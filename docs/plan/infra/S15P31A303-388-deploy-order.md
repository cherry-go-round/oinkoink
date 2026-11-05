# S15P31A303-388 — 오래된 배포 job 차단과 deploy-ai 실행 조건 축소

## 티켓·완료 기준

- 티켓: [S15P31A303-388](https://ssafy.atlassian.net/browse/S15P31A303-388)
- 브랜치: `ci/S15P31A303-388-deploy-order`
- 완료 기준:
  - [ ] dev-ai 배포 이력으로 원인 확인·기록
  - [ ] `dev-server` resource_group의 `process_mode`를 `oldest_first`로 변경
  - [ ] Prevent outdated deployment jobs 설정 확인(켜짐)
  - [ ] `deploy-ai` `rules:changes`를 이미지에 들어가는 파일과 배포 파일로 축소
  - [ ] `infra/deploy/README.md`에 동작 반영

## 왜 필요한가

2026-11-03 14:19쯤 개발 서버 AI가 `34d805b`(275 이전)로 잠시 돌아갔다가 238 배포로 복구됐다. 저장소 이력으로 본 추정 원인은 다음과 같다.

| 머지 | 시각 | deploy-ai를 만든 변경 |
| --- | --- | --- |
| `34d805b` (384) | 13:39 | `.gitlab-ci.yml`만 |
| `f80b87d` (275) | 13:49 | `ai/src/` 판정 코드 |
| `918b8d2` (387) | 14:07 | `.gitlab-ci.yml`만 |
| `f9970ca` (238) | 14:40 | `ai/tests/`만 |

- dev-ai 배포 목록에서 `f80b87d`(275) → `34d805b`(384, 14:19쯤) → `f9970ca`(238) 순으로 배포된 것을 확인했다(가은님 확인). 먼저 머지된 384가 275보다 늦게 배포됐다.
- `deploy-ai.sh`는 job이 체크아웃한 커밋의 `ai/`로 이미지를 다시 빌드한다. 그래서 늦게 실행된 job이 옛 코드를 배포했다.
- 확인한 GitLab 설정(2026-11-03):
  - Prevent outdated deployment jobs: **켜져 있음**.
  - `dev-server` resource_group `process_mode`: **`unordered`**(기본값, API 조회).
- 차단 설정이 켜져 있었는데도 옛 job이 실행된 이유는 둘 중 하나로 본다. 384 deploy-ai job 페이지로 확정한다.
  - (가) 대기열 순서: 오래된 job 검사는 job이 대기열에 들어갈 때 한다. 384 job이 들어갈 때는 275 배포가 끝나기 전이라 통과했다. 이후 `unordered`라 275가 먼저 실행되고 384가 뒤에 실행됐다. → `oldest_first`로 해결된다.
  - (나) 재시도: 384 deploy-ai를 재시도했다면 롤백 재시도 허용 옵션으로 차단을 통과한다. → 그 옵션을 어떻게 둘지 정한다.
- 위 네 머지 가운데 275만 이미지 내용이 바뀌었다. 나머지 셋은 내용이 같은 이미지로 `ai-worker`를 교체했고, 그때 배치가 돌고 있었다면 중단된다.

기대 결과: 더 새로운 배포가 끝난 환경에는 오래된 배포 job이 실패 처리되어 실행되지 않는다. 이미지 내용이 바뀐 머지에서만 AI가 재시작된다.

## 할 일 — 파일 단위

- `.gitlab-ci.yml` `deploy-ai.rules.changes`를 아래로 바꾸고, 기준(이미지에 들어가는 파일 = `ai/Dockerfile`의 COPY 대상)을 주석으로 남긴다.

  ```yaml
  changes: [ai/src/**/*, ai/pyproject.toml, ai/uv.lock, ai/.python-version, ai/README.md, ai/Dockerfile, ai/.dockerignore, infra/deploy/deploy-ai.sh, infra/deploy/ai-compose.yaml]
  ```

  - `.gitlab-ci.yml`을 뺀다. CI 설정만 바뀐 머지에서 AI를 재시작하지 않는다.
  - `ai/tests/`, `ai/eval/`, `ai/schema/`, `ai/AGENTS.md` 등은 이미지에 들어가지 않으므로 뺀다.
  - `ai-lint`·`ai-build`·`ai-test`의 `.ai-rules`는 그대로 둔다. 테스트 변경은 계속 검사한다.
- `infra/deploy/README.md`
  - 공통 절("배포는 한 번에 하나씩")에 오래된 배포 job 차단 동작과, 차단 시 job 로그 문구를 적는다. 옛 버전으로 되돌리려면 job 재시도가 아니라 되돌림 커밋이나 수동 실행(`bash infra/deploy/deploy-ai.sh <태그>`)을 쓴다는 점도 함께 적는다.
  - "AI 배포" 절의 job 생성 조건을 새 목록으로 바꾸고, `.gitlab-ci.yml`의 deploy-ai 정의만 바꿨을 때는 자동 배포가 없다는 점을 적는다.
  - GitLab 쪽 설정 두 가지(아래)의 현재 값과 확인 방법을 적는다.
- `docs/result/infra/S15P31A303-388-deploy-order.md`: 결과 문서. dev-ai 배포 이력에서 확인한 실제 시각과 원인을 기록한다.

### GitLab 설정 (가은님이 Maintainer 권한으로 적용)

1. **Prevent outdated deployment jobs**: 이미 켜져 있다. 그대로 둔다. 롤백용 재시도 허용 옵션은 열린 질문 참고.
2. **resource_group process_mode**: 지금 `unordered`다. yml로 바꿀 수 없어 내 PC(Git Bash, PowerShell은 `curl.exe`)에서 API로 바꾼다. 토큰은 `api` 권한·짧은 만료로 만들고, 저장소·채팅에 남기지 않고 쓴 뒤 Revoke 한다.

   ```bash
   curl --request PUT --header "PRIVATE-TOKEN: <토큰>" "https://lab.ssafy.com/api/v4/projects/s15-final%2FS15P31A303/resource_groups/dev-server?process_mode=oldest_first"
   ```

   같이 기다리는 배포 job이 오래된 순서로 실행되어, 마지막에 실행되는 job이 가장 최신 커밋이 된다. 대기열에 들어가기 전에 더 새 배포가 이미 끝난 경우는 1번 설정이 막는다.

## 검증 — 단계 → 확인 방법

- 원인 확인 → dev-ai 배포 순서는 확인 완료. (가)/(나) 구분은 할 일에 영향이 없어 선택 사항으로 둔다. 확인하면 결과 문서에 적는다.
- process_mode → 변경 후 브라우저에서 `https://lab.ssafy.com/api/v4/projects/s15-final%2FS15P31A303/resource_groups/dev-server`를 열어 `"process_mode": "oldest_first"`인지 확인한다.
- yml 문법 → GitLab CI Lint(Build → Pipeline editor → Validate)에 develop push 조건으로 검증한다. 로컬에는 yml 검사 명령이 없다.
- outdated 차단 → 켜져 있음 확인 완료. 실제 차단 동작은 일부러 재현하지 않는다(개발 서버를 옛 버전으로 돌릴 위험).
- rules 축소 → 이 MR이 머지되면 `.gitlab-ci.yml`만 바뀐 develop 파이프라인이 생긴다. 이때 `deploy-ai` job이 생기지 않는지 확인한다. `deploy-backend`·`deploy-nginx`·`deploy-frontend-web`은 기존처럼 생긴다.
- 문서 → 변경한 README 명령과 링크를 다시 읽어 확인한다. 애플리케이션 코드 변경이 없으므로 FE·BE·AI 검사는 실행하지 않는다.

## 하지 않을 것

- `deploy-backend`·`deploy-nginx`·`deploy-frontend-web`의 `rules:changes` 축소. 요청 범위가 AI 배치 중단이므로 다루지 않는다. 오래된 job 차단 설정은 같은 프로젝트 설정이라 이 job들에도 함께 적용된다.
- 배치 실행 중에는 `ai-worker`를 바꾸지 않는 graceful shutdown·배포 대기 처리. worker 코드 변경이라 AI 파트 티켓으로 분리한다.
- `deploy-ai.sh` 변경, 배포 job에 `needs` 추가 등 파이프라인 구조 변경.

## 열린 질문

- 롤백 재시도 허용 옵션은 **현재 값 유지**. 옛 배포 job을 재시도하지 않도록 README에 롤백 방법(되돌림 커밋·수동 실행)만 적는다.
- `deploy-ai` 조건에서 `.gitlab-ci.yml`을 빼면 deploy-ai job 정의만 바꾼 MR은 자동 배포되지 않는다. 계획은 **빼고 README에 수동 실행을 안내하기**로 둔다.
