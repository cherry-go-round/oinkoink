# 개발 서버 DB (PostgreSQL)

개발 서버에서 PostgreSQL 18.6을 컨테이너 하나로 띄운다. **빈 DB**로 띄우고, 테이블은 백엔드가 시작할 때 Flyway가 만든다(S15P31A303-55).

- 앱 배포(`infra/deploy`)와 compose 파일을 나눴다. 백엔드 자동 배포는 DB를 건드리지 않는다. DB는 사람이 서버에서 직접 켜고 끈다.
- 포트를 열지 않는다. 같은 `oinkoink` 네트워크의 컨테이너만 `postgres:5432`로 접속한다.
- 팀원 PC의 로컬 DB는 저장소 루트 `compose.yaml`(S15P31A303-168)에서 따로 띄운다.

| 항목 | 값 |
| --- | --- |
| 컨테이너 | `oinkoink-postgres` |
| 접속 주소 (같은 네트워크) | `postgres:5432` |
| DB 이름·계정 | `oinkoink` / `oinkoink` |
| 비밀번호 | 서버 `/opt/oinkoink/env/postgres.env`에만 있다 |
| 서버 폴더 | `/opt/oinkoink/db` (compose 파일 사본) |
| 데이터 | Docker 볼륨 `oinkoink-db_pgdata` |
| 메모리 제한 | 512MB |

## 처음 띄우기 (서버, 사람이 한다)

`oinkoink` 네트워크는 Nginx(`infra/nginx`)가 만든다. Nginx가 떠 있어야 한다.

1. 비밀값 파일을 만든다.

   ```bash
   sudo mkdir -p /opt/oinkoink/env
   sudo nano /opt/oinkoink/env/postgres.env
   ```

   ```bash
   POSTGRES_DB=oinkoink
   POSTGRES_USER=oinkoink
   POSTGRES_PASSWORD=비밀번호
   ```

   - 비밀번호는 `openssl rand -hex 24`처럼 만든 값을 쓴다. 따옴표·띄어쓰기·`<` `>`를 넣지 않는다.
   - 비밀번호는 저장소·Jira·MR에 남기지 않는다.

   ```bash
   sudo chown ubuntu:ubuntu /opt/oinkoink/env/postgres.env && sudo chmod 600 /opt/oinkoink/env/postgres.env
   ```

   - 이 파일은 사람이 `docker compose`를 실행할 때만 읽는다. 자동 배포(`gitlab-runner`)는 읽지 않으므로 `600`이면 된다.

2. compose 파일을 서버 폴더 `/opt/oinkoink/db`로 가져온다. 머지된 파일은 배포 Runner가 서버에 받아 둔 저장소에서 복사한다(`infra/nginx/README.md` "서버 반영"과 같은 방식).

   ```bash
   # 배포 Runner가 받아 둔 저장소 찾기
   REPO=$(sudo find /home/gitlab-runner/builds -type d -path "*/s15-final/S15P31A303" -prune 2>/dev/null | head -n 1); echo "$REPO"
   # develop의 최신 머지 커밋과 같아야 한다. 다르면 develop의 배포 job이 아직 안 돈 것이다
   sudo -u gitlab-runner git -C "$REPO" log -1 --oneline
   sudo mkdir -p /opt/oinkoink/db && sudo cp "$REPO/infra/db/compose.yaml" /opt/oinkoink/db/compose.yaml && sudo chown -R ubuntu:ubuntu /opt/oinkoink/db
   ```

3. 띄운다. 이후 명령은 모두 이 폴더에서 실행한다.

   ```bash
   cd /opt/oinkoink/db && docker compose config -q && docker compose up -d
   ```

`compose.yaml`이 바뀌어 머지되면 2번처럼 다시 복사하고 `docker compose up -d`를 실행한다. 설정이 바뀐 경우에만 컨테이너가 다시 만들어지고, 데이터는 볼륨에 남는다.

> **주의**: `POSTGRES_*` 값은 **볼륨이 비어 있을 때 처음 한 번만** 쓰인다. 처음 띄운 뒤 env 파일의 비밀번호를 바꿔도 DB 비밀번호는 바뀌지 않는다. 바꾸려면 아래 "비밀번호 바꾸기"를 따른다.

## 접속 확인

```bash
docker ps --filter name=oinkoink-postgres                                   # STATUS에 (healthy)
docker exec oinkoink-postgres psql -U oinkoink -d oinkoink -c '\dt'         # 빈 DB면 "Did not find any tables."
docker run --rm --network oinkoink postgres:18.6 pg_isready -h postgres     # 다른 컨테이너에서 접속: "accepting connections"
docker port oinkoink-postgres                                               # 아무것도 안 나오면 포트 미노출
sudo ss -tlnp | grep 5432                                                   # 아무것도 안 나오면 서버 밖에서 접속 불가
docker stats --no-stream oinkoink-postgres                                  # 메모리 사용량
```

직접 SQL을 쳐 보려면:

```bash
docker exec -it oinkoink-postgres psql -U oinkoink -d oinkoink
```

## 백엔드가 연결할 때 (S15P31A303-55)

55부터 백엔드는 DB에 붙지 못하면 시작하지 않는다. **55 MR을 develop에 머지하기 전에** 이 DB가 `healthy`인지 확인하고 `/opt/oinkoink/env/backend.env`(S15P31A303-157)에 다음을 추가한다. 빠뜨리면 자동 배포의 상태 확인이 실패해 이전 버전으로 되돌아가고 job이 실패한다. 비밀번호는 `postgres.env`와 같은 값이다.

```bash
SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/oinkoink
SPRING_DATASOURCE_USERNAME=oinkoink
SPRING_DATASOURCE_PASSWORD=비밀번호
```

- `backend.env`는 자동 배포가 읽으므로 권한이 `ubuntu:gitlab-runner 640`이다(`infra/s3/README.md`).
- compose 파일이 달라 "DB가 뜬 다음 backend"를 지정할 수 없다. 서버 재부팅 직후 backend가 DB보다 먼저 뜨면 몇 번 실패했다가 `restart: unless-stopped`로 다시 켜진다.
- S15P31A303-158부터 앱은 `backend` 계정으로, Flyway만 `oinkoink`로 붙는다. 아래 "계정"을 따른다.

## 계정 (S15P31A303-158)

마이그레이션 `V202610301100__create_db_roles.sql`이 계정 3개를 **비밀번호 없이** 만들고 권한을 건다. 권한 표는 `backend/src/main/resources/db/migration/README.md` "계정과 권한"에 있다.

| 계정 | 쓰는 곳 | 비밀번호가 있는 파일 |
| --- | --- | --- |
| `oinkoink` | Flyway(마이그레이션), 사람의 관리 작업 | `postgres.env`, `backend.env`의 `SPRING_FLYWAY_*` |
| `backend` | backend 앱 | `backend.env`의 `SPRING_DATASOURCE_*` |
| `ai_worker` | ai-worker | `ai-worker.env`의 `POSTGRES_*` |
| `ai_api` | ai-api | `ai-api.env`의 `POSTGRES_*` |

### 처음 한 번: 158 머지 뒤 서버에서 (사람이 한다)

**순서가 중요하다.** 158 머지 → `deploy-backend`가 아직 `oinkoink`로 돌며 계정을 만든다 → 그다음 아래를 실행한다. 먼저 바꾸면 아직 없는 `backend` 계정으로 붙으려다 배포가 실패한다.

```bash
E=/opt/oinkoink/env
pg() { docker exec oinkoink-postgres psql -U oinkoink -d oinkoink -qc "$1"; }

# 0. 계정이 만들어졌는지 (backend, ai_worker, ai_api 세 줄)
docker exec oinkoink-postgres psql -U oinkoink -d oinkoink -Atc "select rolname from pg_roles where rolname in ('backend','ai_worker','ai_api')"

# 1. 비밀번호를 만들어 DB에 넣는다. 화면에 나오지 않는다
BE_PW=$(openssl rand -hex 24); AW_PW=$(openssl rand -hex 24); AA_PW=$(openssl rand -hex 24)
pg "ALTER ROLE backend PASSWORD '$BE_PW'"; pg "ALTER ROLE ai_worker PASSWORD '$AW_PW'"; pg "ALTER ROLE ai_api PASSWORD '$AA_PW'"

# 2. backend.env: 앱은 backend, Flyway는 oinkoink(postgres.env에서 복사)
sudo sed -i -e '/^SPRING_DATASOURCE_USERNAME=/d' -e '/^SPRING_DATASOURCE_PASSWORD=/d' -e '/^SPRING_FLYWAY_/d' $E/backend.env
{ echo "SPRING_DATASOURCE_USERNAME=backend"; echo "SPRING_DATASOURCE_PASSWORD=$BE_PW"
  sudo sed -n 's/^POSTGRES_USER=/SPRING_FLYWAY_USER=/p; s/^POSTGRES_PASSWORD=/SPRING_FLYWAY_PASSWORD=/p' $E/postgres.env; } | sudo tee -a $E/backend.env >/dev/null

# 3. ai-worker.env·ai-api.env: POSTGRES_* 다섯 줄
db_env() { printf 'POSTGRES_HOST=postgres\nPOSTGRES_PORT=5432\nPOSTGRES_DB=oinkoink\nPOSTGRES_USER=%s\nPOSTGRES_PASSWORD=%s\n' "$1" "$2"; }
sudo touch $E/ai-api.env && sudo sed -i '/^POSTGRES_/d' $E/ai-worker.env $E/ai-api.env
db_env ai_worker "$AW_PW" | sudo tee -a $E/ai-worker.env >/dev/null
db_env ai_api "$AA_PW" | sudo tee -a $E/ai-api.env >/dev/null

# 4. 배포 Runner가 읽을 수 있게 하고, 변수를 지운다
sudo chown ubuntu:gitlab-runner $E/backend.env $E/ai-worker.env $E/ai-api.env && sudo chmod 640 $E/backend.env $E/ai-worker.env $E/ai-api.env
unset BE_PW AW_PW AA_PW

# 5. 이름·길이만 확인 (값은 출력하지 않는다. 비밀번호 길이 48)
sudo awk -F= '{ printf "%s 길이=%d\n", $1, length($2) }' $E/backend.env $E/ai-worker.env $E/ai-api.env
```

그다음 GitLab develop의 최신 파이프라인에서 `deploy-backend`·`deploy-ai` job을 **Retry**한다. 컨테이너가 새 env 파일로 다시 만들어진다.

### 확인

```bash
# backend가 backend 계정으로 붙었는지 (backend 한 줄 이상)
docker exec oinkoink-postgres psql -U oinkoink -d oinkoink -Atc "select usename, count(*) from pg_stat_activity where datname='oinkoink' and usename <> 'oinkoink' group by 1"

# ai_worker: 공고 테이블은 읽히고(0), 회원 테이블은 permission denied
docker run --rm --network oinkoink --env-file /opt/oinkoink/env/ai-worker.env postgres:18.6 sh -c \
  'PGPASSWORD=$POSTGRES_PASSWORD psql -h $POSTGRES_HOST -U $POSTGRES_USER -d $POSTGRES_DB -Atc "select count(*) from housing.notice" -c "select count(*) from housing.member"'
```

- 비밀번호를 바꿀 때도 1~4번을 그 계정만 골라 실행하고 해당 job을 Retry한다.
- 컨테이너 안에서 `psql -U <계정>`으로 붙으면 비밀번호를 묻지 않는다(로컬 접속은 trust). 비밀번호 확인은 위처럼 네트워크로 붙어서 한다.

## 끄기·다시 켜기

```bash
cd /opt/oinkoink/db
docker compose stop       # 끄기 (데이터 유지)
docker compose up -d      # 다시 켜기
docker compose down       # 컨테이너 삭제 (데이터는 볼륨에 유지)
```

## 초기화 (데이터 전부 삭제)

ERD가 크게 바뀌어 처음부터 다시 만들 때만 쓴다. **되돌릴 수 없다.** 팀에 먼저 알린다.

```bash
cd /opt/oinkoink/db
docker compose down -v    # 컨테이너와 볼륨(데이터)을 함께 삭제
docker compose up -d      # 빈 DB로 다시 만든다
```

다시 만든 뒤 백엔드를 재시작하면 Flyway가 테이블을 처음부터 만든다.

## 비밀번호 바꾸기

```bash
docker exec -it oinkoink-postgres psql -U oinkoink -d oinkoink -c "ALTER USER oinkoink PASSWORD '새 비밀번호';"
```

그다음 `postgres.env`와 `backend.env`의 비밀번호를 같은 값으로 고치고 백엔드를 재시작한다.

## 백업

지금은 자동 백업이 없다. 개발 서버 DB에 지킬 데이터가 생기기 전에 백업 방법을 별도 티켓으로 정한다. 그 전에 필요하면 수동으로 받는다.

```bash
docker exec oinkoink-postgres pg_dump -U oinkoink -d oinkoink > oinkoink-$(date +%Y%m%d).sql
```
