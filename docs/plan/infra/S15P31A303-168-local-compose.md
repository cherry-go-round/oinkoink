# S15P31A303-168 — 로컬 개발용 루트 compose.yaml 구성(DB·BE)

## 티켓·완료 기준

- 티켓: [S15P31A303-168](https://ssafy.atlassian.net/browse/S15P31A303-168)
- 브랜치: `chore/S15P31A303-168-local-compose`(origin/develop 30e5611에서 새로 만듦)
- 완료 기준:
  - [ ] 루트 `compose.yaml`이 develop에 머지됨
  - [ ] 로컬에서 `docker compose up` → PostgreSQL 18.6 healthy, backend가 붙어 health UP(Flyway 적용)
  - [ ] README에 로컬 실행 방법 정리, 비밀값은 `.env`(커밋 제외)
  - [ ] -268 담당에게 전달

크기: 보통. 새 파일 2개(`compose.yaml`, `.env.example`)와 README 몇 곳이다. 대부분 -77 초안을 다시 쓴다.

## 왜 필요한가

- 팀원이 자기 PC에서 `docker compose up` 한 번으로 **개발 서버와 같은 버전의 DB**(+ backend)를 띄우게 한다.
- -77(10/23)에서 초안을 만들었지만 "AI Dockerfile이 생긴 뒤 MR"로 미뤄 두고 머지하지 않았다. 그사이 Jira만 완료가 되어 develop에 루트 compose가 없다.
- `infra/db/README.md`는 "로컬 DB는 루트 compose.yaml에서 띄운다"고 가리키고, -268(루트 compose에 AI 추가, AI 담당)이 이 파일을 기다린다.
- 지금은 -55가 임시로 `./gradlew bootTestRun`(Testcontainers DB)을 안내한다. 이 방법은 앱을 끄면 DB 데이터가 사라지고, FE·AI 담당이 backend를 띄우기 어렵다.

## -77 초안에서 그대로 가져올 것

`git checkout origin/chore/S15P31A303-77-docker-compose -- compose.yaml .env.example`으로 가져와 고친다. README 절도 초안을 바탕으로 다시 쓴다.

- `postgres`: `postgres:18.6`, 비밀번호가 비면 실행을 막음(`${POSTGRES_PASSWORD:?...}`), 볼륨 유지, `pg_isready` 상태 확인, 포트 `127.0.0.1:5432`(내 PC에서만)
- `backend`: `./backend` Dockerfile로 빌드, `depends_on: service_healthy`, 포트 `127.0.0.1:8080`, `mem_limit: 1g`
- `.env.example`: `POSTGRES_DB`·`POSTGRES_USER`·`POSTGRES_PASSWORD`(빈 값)·포트, 무작위 비밀번호 만드는 명령
- 루트 `.gitignore`는 이미 `.env`를 막고 `.env.example`만 허용한다.

## 10/23 이후 바뀐 것 반영

| 바뀐 것 | 반영 |
| --- | --- |
| -55 Flyway: backend가 DB 없이는 안 뜸 | 초안의 "지금은 DB 의존성이 없어 쓰이지 않는다" 주석 정리. `SPRING_DATASOURCE_*`가 이제 필수 |
| -228 housing 스키마, -158 계정 3개·GRANT | 로컬 `oinkoink`는 PostgreSQL 이미지가 만든 최고 관리자라 마이그레이션(계정 생성 포함)이 그대로 돈다. **로컬은 계정 하나**(앱·Flyway 모두 `oinkoink`)로 둔다(결정 1) |
| -55가 안내한 `bootTestRun` | 그대로 둔다. README에 "DB를 유지하며 개발하려면 compose" 안내 추가 |
| `oinkoink.judgment.base-url`(-274, 기본 `http://localhost:8000`) | compose 안 backend 컨테이너에서는 `localhost`가 자기 자신이라 판정 API에 못 닿는다. `JUDGMENT_API_BASE_URL`을 compose에서 넣는 일은 AI 서비스와 함께 -268에서 한다(주석으로 안내) |
| AI Dockerfile(-50) 생김 | 초안의 `ai` 주석 블록은 지우고 "-268에서 `ai-api` 서비스 추가" 주석 한 줄만 둔다(-268 범위) |

## 결정(제안)

1. **로컬 DB 계정은 하나(`oinkoink`)**: 로컬은 개인 PC라 계정 분리의 이득이 없고, 비밀번호를 4개 관리하게 하면 팀원이 따라 하기 어렵다. 권한 동작은 `DbRolePermissionTest`(CI)와 개발 서버에서 확인된다. -158이 만든 `backend`·`ai_worker`·`ai_api` 계정은 로컬 DB에도 비밀번호 없이 생기지만(로그인 불가) 쓰지 않는다.
2. **두 가지 쓰는 법을 안내**:
   - FE·AI 담당 → `docker compose up -d --build`(DB + backend 전부)
   - BE 담당 → `docker compose up -d postgres`(DB만) + IDE/`bootRun`에서 `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/oinkoink` 등으로 연결
3. **이름**: compose 프로젝트 `oinkoink-local`(개발 서버 `oinkoink-app`·`oinkoink-db`·`oinkoink-ai`와 겹치지 않게).

## 할 일 — 파일 단위

- `compose.yaml`(루트, 신규): 위 내용. -268을 위한 자리 주석.
- `.env.example`(루트, 신규): -77 초안 + BE 담당용 `bootRun` 접속값 안내 주석.
- `README.md`(루트): 폴더 구조에 `compose.yaml`·`.env.example`, "로컬 개발 환경" 절(준비·`.env`·실행·중지·초기화·접속 주소·두 가지 쓰는 법).
- `backend/README.md` "로컬 실행": compose로 DB를 띄워 `bootRun`하는 방법 한 줄 추가(기존 `bootTestRun` 안내는 유지).
- `infra/db/README.md`: "루트 `compose.yaml`(S15P31A303-77)" → `-168`로 정정.

## 검증 — 단계 → 확인 방법

- 문법 → `docker compose config -q`(`.env` 있음), `.env` 없이 → `POSTGRES_PASSWORD` 오류로 멈춤.
- 한 줄 실행 → `docker compose up -d --build` → `postgres` healthy, `backend` health `UP`(`curl localhost:8080/actuator/health`).
- Flyway → `docker compose exec postgres psql -U oinkoink -d oinkoink -c "select version, success from flyway_schema_history"` → `202610301025`·`202610301100` 성공, `\dt housing.*`에 26개 테이블.
- DB만 실행 → `docker compose up -d postgres` 후 내 PC에서 `127.0.0.1:5432` 접속.
- 데이터 유지·초기화 → `down` 후 `up` 해도 마이그레이션 기록 유지, `down -v`로 비워짐.
- 포트가 `127.0.0.1`에만 열림(`docker compose ps`).
- 비밀값 → `git status`에 `.env` 없음.

## 하지 않을 것

- AI 서비스(`ai-api`) 추가와 backend의 `JUDGMENT_API_BASE_URL` 설정 → -268(AI 담당)
- FE(앱은 Expo로 따로 실행), Nginx
- 로컬 계정 분리, 개발 서버 설정 변경
- -77 브랜치 삭제(머지 후 사람이 정리), -77 Jira 상태 변경

## 결정된 질문 (10/30)

1. 로컬 DB 계정은 하나(`oinkoink`)로 둔다(사용자 결정). 단점: 로컬에서는 권한 밖 쿼리도 성공하고 개발 서버에서야 드러난다. 권한 표는 `DbRolePermissionTest`(CI)가 지킨다.
2. compose에 backend까지 넣고, DB만 띄우는 명령도 README에 안내한다(추천안).
