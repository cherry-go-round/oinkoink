# S15P31A303-287 — BE·AI 컨테이너 실행 사용자 uid 고정

## 1. 머리말

- 티켓: [S15P31A303-287](https://ssafy.atlassian.net/browse/S15P31A303-287)
- 브랜치: `chore/S15P31A303-287-container-uid`
- 계획서: [S15P31A303-287-container-uid.md](../../plan/infra/S15P31A303-287-container-uid.md)
- 한 줄 요약: backend·ai 이미지의 실행 사용자 `app`을 uid·gid 10001로 고정했다. 이제 서버의 `gitlab-runner`(uid 999)와 번호가 겹치지 않는다.

## 2. 구조

- `backend/Dockerfile`: 실행 단계의 사용자 생성 줄과 주석 한 줄.
- `ai/Dockerfile`: 같은 변경. ai-api·ai-worker가 이 이미지를 같이 쓰므로 둘 다 적용된다.

## 3. 코드

```dockerfile
# uid·gid는 서버에 없는 10001로 고정한다. 자동 배정(999)은 서버의 gitlab-runner와 겹쳐 탈출 시 같은 사용자로 취급된다
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app
```

- `--system`은 남겼다. 홈 디렉터리·비밀번호 만료 등 시스템 계정 성격은 그대로 두고 번호만 정한다.
- 10001은 일반 사용자(1000~)·시스템 사용자(~999) 범위 밖이다. 두 기반 이미지에 같은 번호의 사용자가 없다.
- 이미지 안 파일은 `COPY --chown=app:app`이 이름으로 소유자를 정하므로 바꾸지 않았다. 배포·로컬 compose 모두 두 컨테이너에 볼륨이 없어 서버 파일 권한에 영향이 없다.

## 4. 검증 결과

로컬 Docker Desktop(Engine 29.7.2)에서 실행했다. compose는 `.env` 없이 셸 환경 변수의 임시 비밀번호와 프로젝트 이름 `uid-check`로 띄우고, 확인 후 컨테이너·볼륨·이미지를 지웠다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker build -t oinkoink-backend:uid-check backend` | 성공 |
| `docker build -t oinkoink-ai:uid-check ai` | 성공 |
| `docker run --rm --entrypoint id <각 이미지>` | 둘 다 `uid=10001(app) gid=10001(app) groups=10001(app)` |
| `docker compose -p uid-check up -d --build --wait` | postgres·backend·ai-api 모두 healthy |
| `curl localhost:8080/actuator/health` | `{"status":"UP"}` (Flyway 마이그레이션 포함 기동) |
| `curl localhost:8000/health` | `{"status":"UP"}` |
| `docker compose -p uid-check exec -T backend id`, `... ai-api id` | 둘 다 `uid=10001(app) gid=10001(app)` |

머지(MR !52, `3e732b0`) 후 개발 서버에서 확인했다(이가은 실행).

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker ps --format '{{.Names}}  {{.Image}}  {{.Status}}'` | backend·ai-api·ai-worker 모두 `:3e732b02` 이미지로 교체, 18~19분째 `Up`(재시작 없음). 배포 job의 health 확인 통과 |
| `docker exec <oinkoink-backend·oinkoink-ai-api·oinkoink-ai-worker> id` | 셋 다 `uid=10001(app) gid=10001(app) groups=10001(app)` |

- 생략·실행 불가 항목과 이유: ai-worker는 로컬 compose에 없어 로컬에서는 실행하지 않았고, 서버에서 확인했다. 애플리케이션 코드 변경이 없어 BE·AI 테스트·lint는 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: origin/develop `c70ce15`에서 브랜치를 만들었다. 이후 원격 develop 변경은 MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 두 기준 모두 로컬·서버에서 확인했다.
- 남은 작업·위험
  - 검증 정리 중 로컬 `oinkoink-backend:local`·`oinkoink-ai:local` 이미지도 지웠다. 다음 `docker compose up -d --build`에서 다시 빌드된다.
  - 이 MR은 `backend/`·`ai/`를 바꿔 머지 때 두 배포 job이 모두 돈다(의도).
- 전달 상태: 사용자 승인 후 커밋함(Dockerfile 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). 별도 승인 후 push하고 `develop` 대상 MR !52를 만들었고, 사람이 머지했다(`3e732b0`). 서버 확인 후 Jira 완료.
