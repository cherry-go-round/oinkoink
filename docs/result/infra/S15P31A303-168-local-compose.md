# S15P31A303-168 — 로컬 개발용 루트 compose.yaml 구성(DB·BE)

## 1. 머리말

- 티켓: [S15P31A303-168](https://ssafy.atlassian.net/browse/S15P31A303-168)
- 브랜치: `chore/S15P31A303-168-local-compose`
- 계획서: [S15P31A303-168-local-compose.md](../../plan/infra/S15P31A303-168-local-compose.md)
- 한 줄 요약: 저장소 루트 `compose.yaml`로 내 PC에 PostgreSQL 18.6과 백엔드를 띄운다. 백엔드가 시작하며 Flyway로 housing 테이블 26개와 계정·권한을 만든다. -77 초안(미머지)을 최신 develop 기준으로 다시 썼다.

## 2. 구조

- `compose.yaml`(루트, 새 파일): 프로젝트 `oinkoink-local`. `postgres`(18.6, 볼륨, 상태 확인, `127.0.0.1` 포트), `backend`(`./backend` 빌드, DB healthy 뒤 시작, `127.0.0.1` 포트, 1GB). AI 자리 주석(-268).
- `.env.example`(루트, 새 파일): DB 이름·계정·비밀번호(빈 값)·포트, 비밀번호 만드는 명령.
- `README.md`(루트): 폴더 구조, "로컬 개발 환경" 절.
- `backend/README.md`: compose로 DB만 띄우고 `bootRun`으로 붙는 방법.
- `infra/db/README.md`: 로컬 compose 티켓 번호 -77 → -168.

## 3. 코드

- **-77 초안에서 가져온 것**: `postgres`·`backend` 서비스 구조, 비밀번호가 비면 실행을 막는 `${POSTGRES_PASSWORD:?...}`, `127.0.0.1` 포트, `.env.example`, README 절.
- **바꾼 것**
  - backend의 `SPRING_DATASOURCE_*` 주석: "-55 전이라 쓰이지 않는다" → 로컬은 계정 하나(소유자)로 앱·Flyway를 모두 돌린다.
  - AI 주석 블록 삭제 → -268에서 추가한다는 한 줄. 판정 API 주소(`JUDGMENT_API_BASE_URL`)도 -268에서 넣는다고 적었다(컨테이너 안의 `localhost:8000`은 자기 자신이라 닿지 않음).
  - README에 "DB만 실행"(`up -d postgres`)과 BE 담당의 `bootRun` 연결값 안내.
  - `.env.example`: 처음 띄운 뒤 비밀번호를 바꿔도 DB에 반영되지 않는다는 안내.
- **로컬 계정 하나(사용자 결정)**: 개인 PC라 계정 분리 이득이 없고 팀원 설정이 복잡해진다. -158 마이그레이션이 `backend`·`ai_worker`·`ai_api`를 비밀번호 없이 만들지만 쓰지 않는다. 로컬에서는 권한 밖 쿼리도 성공하므로 README에 "서버에서 `permission denied`면 권한 표 확인"을 적었다.

## 4. 검증 결과

로컬 Docker Desktop에서 실제 `.env` 대신 셸 환경 변수, 프로젝트 이름 `oinkoink-local-test`, 포트 55433·18081로 실행했다(사용자 PC의 다른 프로그램과 겹치지 않게).

| 명령·확인 방법 | 결과 |
| --- | --- |
| `POSTGRES_PASSWORD` 없이 `docker compose config -q` | `required variable POSTGRES_PASSWORD is missing a value: .env에 POSTGRES_PASSWORD를 채워 주세요` |
| `docker compose config -q` | 성공 |
| `docker compose up -d --build` | postgres healthy → backend 시작, `/actuator/health` UP |
| `docker compose ps` | 포트 `127.0.0.1:55433->5432`, `127.0.0.1:18081->8080`(내 PC에서만) |
| `flyway_schema_history` | `202610301025`(housing)·`202610301100`(계정) 모두 성공 |
| housing 테이블 수, `show server_version` | 26개, 18.6 |
| `down` → `up -d postgres` | 마이그레이션 기록 2건 유지(데이터 남음), DB만 실행됨 |
| `down -v` | 볼륨 삭제(초기화) |
| `git diff --check`, `git status` | 문제 없음, `.env` 없음 |

- 시험 컨테이너·볼륨·이미지는 지웠다.
- 생략·실행 불가 항목과 이유: IntelliJ `bootRun`으로 compose DB에 붙는 경로는 이 PC의 Java가 21이라(앱은 25) 직접 실행하지 않았다. 같은 연결값으로 컨테이너 backend가 붙는 것은 확인했고, 포트가 `127.0.0.1`에 열린 것도 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(30e5611)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: develop 머지, -268 담당에게 전달(머지 후).
- 남은 작업·위험
  - -268: AI 서비스(`ai-api`)와 backend의 `JUDGMENT_API_BASE_URL` 추가.
  - 로컬은 소유자 계정이라 권한 문제는 개발 서버에서야 드러난다(CI의 `DbRolePermissionTest`가 권한 표 자체는 지킴).
  - -77 브랜치(`chore/S15P31A303-77-docker-compose`)는 이 작업으로 대체된다. 머지 후 사람이 정리한다.
- 전달 상태: 사용자 승인 후 커밋함(compose·README 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). 별도 승인 후 push하고 `develop` 대상 MR을 만들었다. 머지는 사람이 한다. 머지 후 -268 담당에게 알리고 Jira 완료.
