# S15P31A303-277 — 개발 서버 PostgreSQL 컨테이너 구성

## 티켓·완료 기준

- 티켓: [S15P31A303-277](https://ssafy.atlassian.net/browse/S15P31A303-277)
- 브랜치: `chore/S15P31A303-277-dev-postgres`
- 완료 기준:
  - [ ] 개발 서버에서 postgres 컨테이너 실행, 빈 DB 접속 확인
  - [ ] 외부 포트 미노출 확인
  - [ ] 비밀값은 서버 환경 변수로만 주입
  - [ ] 접속·초기화 방법 문서화

크기: 보통. 서버에 새 컨테이너 하나를 추가하는 작업이다. 백엔드 코드와 CI는 바꾸지 않는다.

## 왜 필요한가

ERD는 아직 수정 중이지만, DB를 담을 컨테이너는 ERD와 상관없이 먼저 준비할 수 있다. 빈 DB를 띄워 두면 BE가 JPA·Flyway를 붙일 때(S15P31A303-55) 서버에 바로 연결할 수 있다. 테이블은 이 티켓에서 만들지 않는다. 백엔드가 시작할 때 Flyway가 만든다.

## 결정

- **DB는 앱 배포와 다른 compose 파일에 둔다: `infra/db/compose.yaml`** (티켓 본문은 `infra/deploy/compose.yaml`에 추가한다고 적었지만 바꾼다)
  - 이유 1: `infra/deploy/compose.yaml`은 `BACKEND_IMAGE`가 없으면 파일 전체가 실행되지 않는다(`:?`). DB만 따로 켜고 끄기가 번거롭다.
  - 이유 2: 앱 배포(`deploy-backend.sh`)가 돌 때마다 DB가 함께 다뤄지지 않게 한다. DB는 자주 바꾸지 않고, 잘못 건드리면 데이터가 사라진다.
  - nginx(`infra/nginx`)와 모니터링(`infra/monitoring`)도 각자 compose 파일로 따로 띄우고 있어서 같은 방식이다.
  - 서로 다른 compose 파일이어도 같은 `oinkoink` 네트워크에 붙으면 backend가 `postgres:5432`라는 이름으로 접속할 수 있다. nginx가 `backend:8080`을 찾는 것과 같은 원리다.
- **설정은 77의 로컬 compose를 따른다.** 이미지 `postgres:18.6`, DB 이름·계정 `oinkoink`, `TZ`·`PGTZ=Asia/Seoul`, 볼륨 `/var/lib/postgresql`, 상태 확인 `pg_isready`.
- **비밀값은 `/opt/oinkoink/env/postgres.env`에만 둔다.** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`를 넣는다. 157과 같은 폴더·형식을 쓴다.
  - 이 파일은 사람이 서버에서 직접 compose를 실행할 때만 읽는다(자동 배포 대상 아님). 그래서 권한은 `ubuntu:ubuntu 600`으로 둔다.
  - 나중에 backend가 DB 비밀번호를 쓸 때는 `backend.env`(157, `ubuntu:gitlab-runner 640`)에 `SPRING_DATASOURCE_*`를 추가하면 된다. 그 작업은 55에서 한다.
- **포트를 열지 않는다.** `ports:`를 쓰지 않는다. 직접 접속이 필요하면 SSH로 들어가 `docker exec`로 접속한다.
- **메모리 제한 512MB.** 빈 DB와 개발 서버 수준의 사용량에는 충분하다. backend가 1GB, 모니터링이 합계 약 1.3GB를 쓰는 것과 함께 고려한 값이다.

## 할 일 — 파일 단위

- `infra/db/compose.yaml` (신규)
  - `postgres` 서비스 1개, 컨테이너 이름 `oinkoink-postgres`, `restart: unless-stopped`
  - `env_file: /opt/oinkoink/env/postgres.env`, 볼륨 `pgdata`, `healthcheck`, `mem_limit: 512m`
  - 네트워크는 `oinkoink`(external)
- `infra/db/README.md` (신규)
  - 처음 띄우는 법: env 파일 만들기 → `docker compose -f infra/db/compose.yaml up -d`
  - 접속 확인: `pg_isready`, `psql`로 빈 DB 확인, 다른 컨테이너에서 `postgres:5432`로 접속 확인
  - 초기화 방법: `down -v`는 데이터가 모두 지워진다는 주의를 적는다. ERD가 바뀌어 처음부터 다시 만들 때만 쓴다.
  - 백업 주의: 지금은 자동 백업이 없다. 지킬 데이터가 생기기 전에 별도 티켓으로 정한다.
  - backend가 연결할 때 쓸 값(55용 안내): `SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/oinkoink`
- `infra/deploy/compose.yaml`: 머리 주석 "DB·AI는 S15P31A303-55·77 이후 이 파일에 서비스를 추가한다"를 고친다. DB는 `infra/db`에 있다고 적는다.
- `infra/deploy/README.md`: "앞으로" 항목의 DB 문구를 같은 내용으로 고친다.

## 검증 — 단계 → 확인 방법

- 로컬: compose 문법 → 임시 env 파일을 만들고 `docker compose -f infra/db/compose.yaml config`가 성공하는지 확인한다. 실제 서버 경로가 없으므로 env 파일 경로만 바꿔서 확인한다.
- 서버(사람이 MobaXterm에서 실행):
  1. `docker compose -f infra/db/compose.yaml up -d` → `docker ps`에 `oinkoink-postgres`가 `healthy`로 보인다.
  2. `docker exec oinkoink-postgres psql -U oinkoink -d oinkoink -c '\dt'` → 접속되고 테이블이 없다("Did not find any tables.").
  3. `docker port oinkoink-postgres` → 아무것도 나오지 않는다. `sudo ss -tlnp | grep 5432` → 아무것도 나오지 않는다(외부 포트 미노출).
  4. `docker run --rm --network oinkoink postgres:18.6 pg_isready -h postgres -p 5432` → `accepting connections`(backend가 이 이름으로 접속 가능).
  5. `docker compose ... restart` 또는 컨테이너 재생성 후에도 DB가 남아 있는지 확인한다(볼륨).
- 비밀값: `git diff`·`git status`에 `.env`·비밀번호가 없는지 확인한다.

## 하지 않을 것

- 테이블·스키마 생성(ERD 확정 후 55의 Flyway가 한다)
- backend에 DB 연결 설정 추가(55)
- ai 스키마·읽기 전용 뷰 권한(158)
- 자동 배포(CD)에 DB 넣기, 자동 백업, postgres 모니터링 exporter
- AI 컨테이너(ai-api, ai-worker). 팀 상의 중이라 보류한다.

## 열린 질문

- compose 파일 분리(`infra/db`): 사용자 확인 완료(10/29). 티켓 본문의 해야 할 일 1번도 같이 고친다.
- 메모리 512MB: 서버 전체 메모리를 확인하지 못해 기본값으로 둔다. 서버 확인 때 `docker stats`로 실제 사용량을 본다.
