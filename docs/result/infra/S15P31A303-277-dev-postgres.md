# S15P31A303-277 — 개발 서버 PostgreSQL 컨테이너 구성

## 1. 머리말

- 티켓: [S15P31A303-277](https://ssafy.atlassian.net/browse/S15P31A303-277)
- 브랜치: `chore/S15P31A303-277-dev-postgres`
- 계획서: [S15P31A303-277-dev-postgres.md](../../plan/infra/S15P31A303-277-dev-postgres.md)
- 한 줄 요약: 개발 서버에 빈 PostgreSQL 18.6을 띄울 compose 파일과 운영 문서를 앱 배포와 분리해서 추가했다. 로컬 Docker에서 실행을 확인했고, 서버 실행은 아직 하지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/db/compose.yaml` | 신규. `postgres` 서비스 1개(`oinkoink-postgres`) |
| `infra/db/README.md` | 신규. 처음 띄우기, 접속 확인, 백엔드 연결 값, 끄기, 초기화, 비밀번호 변경, 백업 |
| `infra/deploy/compose.yaml` | 머리 주석만 수정. DB는 `infra/db`에 있다고 적음 |
| `infra/deploy/README.md` | "앞으로" 항목의 DB 문구 수정 |

서버에서 쓰는 파일(저장소 밖): `/opt/oinkoink/env/postgres.env`(`POSTGRES_DB`·`POSTGRES_USER`·`POSTGRES_PASSWORD`, `ubuntu:ubuntu 600`).

## 3. 코드

- **compose 파일 분리** (사용자 결정, 10/29): `infra/deploy/compose.yaml`은 `BACKEND_IMAGE`가 없으면 실행되지 않고, 백엔드 자동 배포가 `up -d`로 이 파일을 다룬다. DB를 따로 두어 배포가 DB를 건드리지 않게 했다. nginx·모니터링도 각자 파일을 쓰는 방식과 같다. 같은 외부 네트워크 `oinkoink`에 붙어 backend가 `postgres:5432`로 찾는다.
  - 대신 `depends_on`(DB가 뜬 다음 backend)을 쓸 수 없다. 재부팅 직후 backend가 먼저 뜨면 `restart: unless-stopped`로 재시작된다. README에 적었다.
- **설정은 77 로컬 compose를 따랐다**: `postgres:18.6`, `TZ`·`PGTZ=Asia/Seoul`, 볼륨 `/var/lib/postgresql`(18부터 PGDATA가 이 아래 버전별 폴더), `pg_isready` 상태 확인.
- **비밀값**: 로컬 compose는 `.env` 변수 치환을 썼지만, 서버는 157과 같은 `/opt/oinkoink/env/` 폴더의 `env_file`로 넣었다. 파일이 없으면 compose가 바로 실패해 비밀번호 없는 DB가 뜨지 않는다. 사람만 실행하므로 `600`.
- **포트 없음**: `ports:`를 쓰지 않았다. 직접 접속은 `docker exec`.
- **메모리 512MB**: 서버 전체 메모리를 확인하지 못해 계획서의 기본값으로 두었다. 빈 DB의 로컬 사용량은 약 67MB였다.
- **README에 넣은 주의**: `POSTGRES_*`는 볼륨이 비어 있을 때 한 번만 쓰여 나중에 env 파일만 바꾸면 비밀번호가 안 바뀐다는 점, `down -v`는 데이터를 지운다는 점, 자동 백업이 없다는 점.

## 4. 검증 결과

로컬(Windows, Docker Desktop)에서 실행했다. env 파일 경로만 임시 파일로 바꾼 사본으로 띄우고, 끝난 뒤 컨테이너·볼륨·네트워크·임시 파일을 지웠다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker compose -f infra/db/compose.yaml config` (원본) | env 파일 없음으로 실패 — 기대대로(서버 파일이 없으면 뜨지 않음) |
| 같은 명령, 임시 env 파일 사본 | 성공. 네트워크 `oinkoink`(external), 볼륨 `oinkoink-db_pgdata`, 메모리 512MiB |
| `docker compose ... up -d` 후 health 확인 | `healthy` |
| `psql -c '\dt'` | `Did not find any tables.` (빈 DB) |
| `select version(), current_setting('TimeZone')` | PostgreSQL 18.6, `Asia/Seoul` |
| `docker run --rm --network oinkoink postgres:18.6 pg_isready -h postgres -p 5432` | `accepting connections` |
| `docker port oinkoink-postgres` | 빈 출력(포트 미노출) |
| `docker stats --no-stream` | 66.57MiB / 512MiB |
| 테이블 생성 → `down` → `up -d` → `\dt` | 테이블이 남아 있음(볼륨 유지) |
| `down -v` | 볼륨 삭제 확인 |

- 생략·실행 불가 항목과 이유: **개발 서버 실행은 하지 않았다.** 서버 접속은 사람이 한다. 서버의 `ss -tlnp` 포트 확인, 실제 메모리 사용량도 서버에서 확인해야 한다. 애플리케이션 코드 변경이 없어 BE·FE·AI 검사는 생략했다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`보다 뒤처진 커밋 0개.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 개발 서버에서 postgres 컨테이너 실행, 빈 DB 접속 확인 — 서버에서 `infra/db/README.md` "처음 띄우기"·"접속 확인" 실행 필요
  - [ ] 외부 포트 미노출 확인 — 서버에서 `docker port`·`ss -tlnp` 확인 필요
  - [x] 비밀값은 서버 환경 변수로만 주입 — 저장소에는 파일 경로만 있다(서버 파일 생성은 위와 함께)
  - [x] 접속·초기화 방법 문서화
- 남은 작업·위험:
  - 서버는 저장소를 받아 둔 곳에서 실행해야 한다. 머지 전에 띄우려면 이 브랜치를 서버에 받아야 하므로, 머지 후 실행을 권장한다.
  - backend 연결 설정(`backend.env`의 `SPRING_DATASOURCE_*`)은 55에서 한다. `backend.env`·`env_file` 연결은 157(미머지)에 있다.
  - 자동 백업 없음. 지킬 데이터가 생기기 전에 별도 티켓이 필요하다.
- 전달 상태: 미커밋·미push·MR 없음.
