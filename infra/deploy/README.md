# 개발 서버 자동 배포 (CD)

> AWS EC2 개발 서버는 운영을 종료했다. 아래 내용은 프로젝트 당시 GitLab CI와 Runner를 사용한 배포 기록이다. 포트폴리오용 GitHub 저장소에 이 자동 배포는 연결되어 있지 않다.

develop에 머지되면 CI 검사 통과 후 백엔드가 개발 서버에 자동으로 새 버전으로 바뀐다. AI([AI 배포](#ai-배포)), FE 웹 빌드([FE 웹 배포](#fe-웹-배포)), Nginx 설정([Nginx 배포](#nginx-배포))도 같은 방식으로 올라간다.

## 흐름

```
develop에 머지 (push)
  ↓
CI: be-check (lint → build → test)      검사용 Runner (docker executor)
  ↓ 모두 통과하면
deploy-backend job                      배포용 Runner (shell executor, 서버에서 직접 실행)
  1. 지금 돌고 있는 이미지 기억 (되돌리기용)
  2. 이미지 빌드: oinkoink-backend:<커밋 번호>
  3. 컨테이너 교체 (infra/deploy/compose.yaml)
  4. 상태 확인: http://backend:8090/actuator/health 가 UP인지 최대 60초 (actuator는 관리 포트 8090. 응답이 없으면 이전 이미지처럼 8080도 확인)
       실패 → 이전 이미지로 되돌리고 job 실패 (파이프라인 빨간불, 서비스는 이전 버전으로 계속 동작)
  5. 최근 3개를 제외한 옛 이미지 삭제, 3일보다 오래된 빌드 캐시 삭제
  ↓
https://oinkoink.kr/api 에 새 버전 반영
```

- 배포 job은 **develop에 push됐고** `backend/`·`infra/deploy/deploy-backend.sh`·`infra/deploy/compose.yaml`·`.gitlab-ci.yml`이 바뀌었을 때만 생긴다. MR·작업 브랜치에서는 생기지 않는다.
- 배포는 한 번에 하나씩, 먼저 머지된 것부터 실행된다(`resource_group: dev-server`). 배포 도중에는 취소되지 않는다. 자세한 동작은 [배포 순서와 오래된 배포 차단](#배포-순서와-오래된-배포-차단).
- GitLab **Operate → Environments → dev**에 배포 기록이 남는다.
- 5단계의 빌드 캐시 정리(`docker builder prune -f --filter until=72h`)는 배포마다 생기는 캐시가 상한 없이 쌓여 77.6GB까지 찬 일 때문에 넣었다(S15P31A303-632). 정리에 실패해도 배포는 성공으로 끝난다. 서버에서 손으로 정리할 때도 `docker volume prune`·`docker system prune --volumes`는 쓰지 않는다. 예전 DB 데이터가 든 볼륨이 지워질 수 있다.

## 배포 순서와 오래된 배포 차단

머지가 연달아 일어나면 먼저 머지된 파이프라인의 배포 job이 검사 때문에 늦게 도착할 수 있다. 배포 스크립트는 job이 체크아웃한 커밋으로 이미지를 빌드하므로, 늦게 실행된 옛 job이 최신 버전을 덮어쓸 수 있다(2026-11-03 dev-ai가 275 이전 버전으로 돌아간 일, S15P31A303-388). 아래 두 GitLab 설정이 이를 막는다. 둘 다 yml이 아니라 프로젝트 설정이다.

| 설정 | 값 | 하는 일 | 확인·변경 |
| --- | --- | --- | --- |
| `dev-server` resource_group의 `process_mode` | `oldest_first` | 같이 기다리는 배포 job을 오래된 파이프라인부터 실행한다. 마지막에 실행되는 job이 가장 최신 커밋이 된다 | 아래 API |
| Prevent outdated deployment jobs | 켜짐 | job이 대기열에 들어갈 때 같은 환경에 더 새 배포가 이미 끝났으면 job을 실패 처리한다 | Settings → CI/CD → General pipelines |

```bash
# 확인: 로그인된 브라우저에서 열면 된다
https://lab.ssafy.com/api/v4/projects/s15-final%2FS15P31A303/resource_groups/dev-server

# 변경 (Maintainer, 내 PC의 Git Bash. PowerShell은 curl.exe)
# 토큰은 api 권한·짧은 만료로 만들고, 저장소·채팅에 남기지 않고 쓴 뒤 Revoke 한다
curl --request PUT --header "PRIVATE-TOKEN: <토큰>" "https://lab.ssafy.com/api/v4/projects/s15-final%2FS15P31A303/resource_groups/dev-server?process_mode=oldest_first"
```

- 기본값 `unordered`에서는 대기 중인 job의 실행 순서가 정해지지 않는다. 오래된 job이 대기열에 먼저 들어가 차단 검사를 통과한 뒤, 더 새 job보다 늦게 실행될 수 있다.
- 차단된 job은 빨간불로 끝나고 서비스는 최신 버전 그대로다. 다시 실행하지 않는다.
- **옛 버전으로 되돌릴 때 옛 배포 job을 재시도하지 않는다.** 재시도는 차단을 통과할 수 있어, 이후 다른 배포와 순서가 꼬인다. develop에 되돌림 커밋을 머지하거나, 각 절의 되돌리기 방법으로 서버에 남은 이전 이미지를 띄운다([수동 배포·되돌리기](#수동-배포되돌리기-서버), [AI 배포](#ai-배포)의 "특정 버전으로 되돌리기"). 배포 스크립트에 태그만 넘기면 지금 checkout한 코드로 다시 빌드하므로 되돌리기가 되지 않는다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `compose.yaml` | 서버의 `backend` 컨테이너. API(8080)는 포트를 열지 않고 `oinkoink` 네트워크에서 Nginx만 접근. 관리 포트(8090, 상태·지표)만 `127.0.0.1`에 열어 Prometheus가 수집. 메모리 1GB |
| `deploy-backend.sh` | 위 흐름 1~5단계 |
| `ai-compose.yaml` | 서버의 `ai-api`·`ai-worker` 컨테이너 ([AI 배포](#ai-배포)) |
| `deploy-ai.sh` | AI 배포 |
| `deploy-frontend-web.sh` | FE 웹 빌드 배포 ([FE 웹 배포](#fe-웹-배포)) |
| `deploy-nginx.sh` | Nginx 설정 배포 ([Nginx 배포](#nginx-배포)) |
| `../scripts/register-deploy-runner.sh` | 배포 Runner 등록 |

### 배포 Runner

| 항목 | 값 | 이유 |
| --- | --- | --- |
| 이름 | `oinkoink-deploy` | |
| executor | shell | 서버의 실제 컨테이너를 바꾸려면 서버에서 직접 실행해야 한다 |
| 태그 | `deploy`, Run untagged jobs 끔 | 검사 job이 이 Runner로 오지 않게 |
| Protected | 켬 | develop·master 파이프라인만 실행. 아무 브랜치에서나 서버를 조작하지 못하게 |
| Lock to current projects | 켬 | 이 프로젝트 전용 |
| 권한 | `gitlab-runner` 사용자가 `docker` 그룹 | docker 권한은 서버 관리자 권한과 같아서 위 잠금이 필요하다 |

### Runner 동시 실행

검사용 Runner(`oinkoink-dev-server`)와 배포용 Runner(`oinkoink-deploy`)는 같은 서비스(`gitlab-runner`)와 같은 설정 파일(`/etc/gitlab-runner/config.toml`)을 쓴다.

| 설정 | 값 | 이유 |
| --- | --- | --- |
| `concurrent` (파일 맨 위) | 3 | 두 Runner를 합친 전체 상한. 검사 2 + 배포 1 |
| 검사용 Runner `limit` | 2 | 서로 다른 MR·파트의 검사가 줄 서지 않게. 개발 서비스와 같은 서버이고 스왑이 없어 2개까지만 |
| 배포용 Runner `limit` | 1 | 배포는 한 번에 하나만(`resource_group: dev-server`와 같은 뜻). 검사가 돌아도 배포는 기다리지 않는다 |

`concurrent = 1`일 때는 검사와 배포가 모두 한 줄로 서서, 느린 파이프라인은 시간의 절반 이상을 대기로 썼다(S15P31A303-369).

새로 설치할 때는 `install-gitlab-runner.sh`·`register-deploy-runner.sh`가 위 값을 넣는다. 이미 등록된 서버에서 값을 바꿀 때는 스크립트가 다시 등록하지 않으므로 직접 고친다.

```bash
# 1. 백업
sudo cp /etc/gitlab-runner/config.toml /etc/gitlab-runner/config.toml.bak
# 2. 고치기: 맨 위 concurrent = 3,
#    name = "oinkoink-dev-server" 블록에 limit = 2, name = "oinkoink-deploy" 블록에 limit = 1
sudo nano /etc/gitlab-runner/config.toml
# 3. 확인 (토큰 줄은 출력하지 않는다)
sudo grep -nE "^concurrent|name =|limit|executor" /etc/gitlab-runner/config.toml
# 4. 재시작·연결 확인
sudo gitlab-runner restart
sudo gitlab-runner verify
```

문제가 생기면 `sudo cp /etc/gitlab-runner/config.toml.bak /etc/gitlab-runner/config.toml` 후 다시 재시작한다. 바꾼 뒤 검사 job 2개가 동시에 도는 동안 `free -h`나 Grafana 메모리 그래프로 서버 여유를 확인한다.

### 검사 Runner 캐시 공유

검사용 Runner(`oinkoink-dev-server`)의 job 캐시(Gradle·npm·uv)는 서버 폴더 `/srv/gitlab-runner/cache`에 둔다(S15P31A303-474). 예전처럼 `volumes = ["/cache"]`(이름 없는 볼륨)이면 Runner가 동시 실행 칸마다 캐시 볼륨을 따로 만들어, 앞 job과 같은 칸에서 돌 때만 캐시가 맞았다(S15P31A303-457). 같은 폴더를 쓰면 어느 칸에서 돌아도 같은 캐시를 읽는다.

| | 이름 없는 볼륨 `/cache` | 호스트 폴더 `/srv/gitlab-runner/cache:/cache` |
| --- | --- | --- |
| 칸끼리 | 칸마다 따로 | 같은 캐시 |
| 서버에서 보기·지우기 | `docker volume`으로 찾아야 함 | 폴더로 바로 보임. GitLab의 Clear runner caches도 그대로 된다(키가 바뀜) |
| 남는 분리 | develop·master(보호 브랜치) 캐시와 MR 캐시는 여전히 나뉜다(GitLab 기본값). MR이 develop 캐시를 바꾸지 못하게 하는 것이라 합치지 않는다 | 같음 |

- 파트마다 캐시 키가 달라(`package-lock.json`·`gradle-wrapper.properties`·`uv.lock`), 같은 파일을 두 job이 동시에 쓰는 경우는 같은 파트의 job 두 개가 동시에 끝날 때뿐이다. 바꾼 뒤 job 로그의 `Restoring cache`·`Saving cache`에 오류가 없는지 본다.
- 바꾼 직후 첫 job은 새 폴더에 캐시가 없어 한 번 느리다.

새로 설치할 때는 `install-gitlab-runner.sh`가 이 폴더로 등록한다. 이미 등록된 서버에서는 직접 고친다(작업 중인 검사 job이 없을 때).

```bash
# 1. 폴더 만들기와 백업
sudo mkdir -p /srv/gitlab-runner/cache
sudo cp /etc/gitlab-runner/config.toml /etc/gitlab-runner/config.toml.bak
# 2. name = "oinkoink-dev-server" 블록의 [runners.docker] 아래 volumes를
#    volumes = ["/srv/gitlab-runner/cache:/cache"] 로 바꾼다 (배포용 Runner 블록은 건드리지 않는다)
sudo nano /etc/gitlab-runner/config.toml
# 3. 확인: 검사 Runner 블록에만 바뀐 volumes가 있어야 한다
sudo grep -nE "name =|volumes" /etc/gitlab-runner/config.toml
# 4. 재시작·연결 확인
sudo gitlab-runner restart
sudo gitlab-runner verify
```

문제가 생기면 `sudo cp /etc/gitlab-runner/config.toml.bak /etc/gitlab-runner/config.toml` 후 다시 재시작한다. 옛 이름 없는 캐시 볼륨(`runner-...-cache-...`)은 되돌릴 일이 없다고 확인한 뒤 `sudo docker volume ls`로 찾아 지운다.

### 검사 Runner 이미지 pull 정책

검사용 Runner(`oinkoink-dev-server`)는 `pull_policy = ["if-not-present"]`다. 서버에 같은 이름의 이미지가 있으면 Docker Hub에 확인하지 않고 그대로 쓰고, 없을 때만 받는다(S15P31A303-370).

| | `always` (기본값) | `if-not-present` |
| --- | --- | --- |
| job 시작 | 이미지마다 Docker Hub에 바뀌었는지 확인. `be-test` 준비 단계 22초 | 서버의 이미지를 바로 사용 |
| Docker Hub가 느리거나 요청 제한 | job 지연·실패 | 서버에 이미지가 있으면 영향 없음 |
| 같은 태그의 새 버전 | 자동으로 받음 | **받지 않음 → 사람이 받는다** |

이 Runner는 이 프로젝트 전용이라 다른 프로젝트가 서버에 받아 둔 이미지를 쓰는 문제는 없다. 배포용 Runner(shell)는 이미지를 쓰지 않으므로 해당 없다.

새로 설치할 때는 `install-gitlab-runner.sh`가 이 값을 넣는다. 이미 등록된 서버에서는 직접 고친다.

```bash
# 1. 백업
sudo cp /etc/gitlab-runner/config.toml /etc/gitlab-runner/config.toml.bak
# 2. name = "oinkoink-dev-server" 블록의 [runners.docker] 아래에 pull_policy = ["if-not-present"] 추가
sudo nano /etc/gitlab-runner/config.toml
# 3. 확인: 검사 Runner 블록에만 pull_policy가 있어야 한다
sudo grep -nE "name =|pull_policy" /etc/gitlab-runner/config.toml
# 4. 재시작·연결 확인
sudo gitlab-runner restart
sudo gitlab-runner verify
```

적용되면 job 로그에 `Using effective pull policy of [if-not-present]`가 찍힌다.

#### 이미지 갱신

CI가 쓰는 이미지는 모두 버전 일부만 고정한 태그라 같은 태그로 패치 버전(보안 수정 포함)이 나온다. **`.gitlab-ci.yml`의 이미지 버전을 올렸을 때와 한 달에 한 번** 서버에서 받는다. 새 태그는 job이 처음 쓸 때 자동으로 받으므로, 이 명령은 이미 받은 태그를 최신으로 바꾸는 용도다.

```bash
for image in eclipse-temurin:25-jdk node:24 python:3.12-slim docker:27-dind alpine:3.22; do
  sudo docker pull "$image"
done
```

목록은 `.gitlab-ci.yml`의 `image:`·`services:` 값과 같아야 한다. 그 파일의 이미지가 바뀌면 이 목록도 고친다.

### 백엔드 비밀값 (`/opt/oinkoink/env/backend.env`)

백엔드가 쓰는 환경 변수는 서버의 이 파일에만 있다(권한 `ubuntu:gitlab-runner 640`). **새 필수 값이 생기는 MR은 머지 전에 이 파일에 값을 먼저 넣는다.** 빠뜨리면 4단계 상태 확인이 실패해 이전 버전으로 되돌아간다. 값은 저장소·채팅에 남기지 않는다.

| 변수 | 필수 | 내용 |
| --- | --- | --- |
| `SPRING_DATASOURCE_*`, `SPRING_FLYWAY_*` | 예 | DB 계정 (`infra/db/README.md` "계정") |
| S3 접근 키 | 예 | `infra/s3/README.md` "접근 키 보관" |
| `JWT_SECRET` | 예 | JWT 서명 비밀값. `openssl rand -base64 48`의 **출력값**을 붙여 넣는다(S15P31A303-166) |
| `KAKAO_CLIENT_ID` | 예 | 카카오 콘솔 → 앱 키 → REST API 키 |
| `KAKAO_APP_ID` | 예 | 카카오 콘솔 → 내 애플리케이션 → 앱의 **앱 ID**(숫자만). 앱 SDK 로그인 토큰이 우리 앱의 것인지 확인한다. REST API 키와 다른 값이다(S15P31A303-575) |
| `KAKAO_CLIENT_SECRET` | 아니오 | 카카오 콘솔 → 보안 → Client Secret을 켰을 때만 |
| `KAKAO_REDIRECT_URI` | 아니오 | 카카오 콘솔에 등록한 Redirect URI. 없으면 `https://oinkoink.kr/auth/kakao/callback`(S15P31A303-335) |
| `TMAP_APP_KEY` | 아니오 | SK open API 콘솔의 TMAP 대중교통 상품 앱 키. 없으면 출퇴근 경로(A29)가 모두 `UNAVAILABLE`이다(S15P31A303-508) |
| `TRANSIT_DAILY_CALL_LIMIT` | 아니오 | TMAP 하루(KST) 호출 상한. 없으면 200. `0`이면 부르지 않는다(비상 정지, S15P31A303-508) |
| `KAKAO_LOCAL_REST_API_KEY` | 아니오 | 장소 찾기(U10)에 쓰는 카카오 REST API 키. 없으면 `KAKAO_CLIENT_ID`를 쓴다. 그 키에서 로컬 API가 막혀 있으면 카카오 콘솔에서 「카카오맵」 사용을 켠다(S15P31A303-627) |
| `JUDGMENT_SEND_FACT_HISTORY` | 아니오 | 판정 요청에 프로필 시점별 값(`person.fact_history`)을 실을지. 없으면 `false`. 판정 엔진 0.7.0(S15P31A303-624)이 배포된 뒤 `true`로 켜고 백엔드 컨테이너를 새로 만든다. 엔진보다 먼저 켜면 값이 바뀐 회원의 판정이 422로 실패한다(S15P31A303-578) |

비밀값이 아닌 판정 API 주소(`JUDGMENT_API_BASE_URL`)는 이 파일이 아니라 `compose.yaml`의 `environment`에 있다(S15P31A303-397).

값이 들어 있는지는 값을 출력하지 않고 확인한다:

```bash
sudo awk -F= '{ printf "%s 길이=%d\n", $1, length($2) }' /opt/oinkoink/env/backend.env
```

- 백엔드 로그의 `Illegal base64 character 24`는 `JWT_SECRET`이 없거나 값에 `$`가 들어간 경우다(`24`는 `$`). 변수가 없으면 Spring이 `${JWT_SECRET}` 글자를 그대로 쓰기 때문이다. env 파일은 `$(...)`를 실행하지 않으니 명령이 아니라 출력값을 넣는다.
- 값을 넣은 뒤에는 실패한 `deploy-backend` job을 Retry한다. 오래된 파이프라인의 job은 그 시점 커밋을 배포하므로 가장 최근 파이프라인에서 Retry한다.

## 배포가 실패했을 때

1. **GitLab 파이프라인**: develop 파이프라인에서 빨간 job을 연다.
   - `be-check`(또는 `fe-check`·`ai-check`)가 빨갛다 → 코드 문제. 배포는 시작되지 않았고 서버는 그대로다. job 로그의 접는 구역(lint·build·test) 중 어디서 멈췄는지 본다.
   - `deploy-backend`가 빨갛다 → 로그에서 어느 단계(`[1/5]`~`[5/5]`)에서 멈췄는지 본다.
2. **상태 확인 실패(4단계)**: job 로그에 백엔드의 최근 로그 50줄이 찍히고, 이전 버전으로 자동으로 되돌린다. 되돌리기 성공 메시지가 있으면 서비스는 정상이다. 원인을 고쳐서 다시 머지한다.
3. **서버에서 직접 확인** (MobaXterm):

   ```bash
   docker ps --filter name=oinkoink                               # 컨테이너 상태
   docker inspect --format '{{.Config.Image}}' oinkoink-backend    # 지금 버전
   docker logs --tail 100 oinkoink-backend                        # 백엔드 로그
   docker images oinkoink-backend                                 # 남아 있는 버전들
   ```

4. **job이 계속 pending**: Runners 화면에서 `oinkoink-deploy`가 Online인지, 파이프라인이 develop(보호 브랜치)인지 확인한다. 작업 브랜치에서는 배포 Runner가 job을 받지 않는다.

## 수동 배포·되돌리기 (서버)

자동 배포가 안 될 때만 쓴다. 저장소를 서버에 받아 둔 위치(예: 배포 Runner의 작업 폴더)의 루트에서:

```bash
bash infra/deploy/deploy-backend.sh                  # 지금 커밋으로 배포
BACKEND_IMAGE=oinkoink-backend:<이전 태그> docker compose -f infra/deploy/compose.yaml up -d   # 특정 버전으로 되돌리기
```

## AI 배포

AI 이미지 하나(`ai/Dockerfile`)로 컨테이너 두 개를 띄운다. 둘 다 포트를 열지 않는다.

| 컨테이너 | 하는 일 | 접근 | 메모리 | 비밀값 파일 |
| --- | --- | --- | --- | --- |
| `oinkoink-ai-api` | 판정 API, 배치 트리거 받기 | 내부망 `http://ai-api:8000` (backend가 부름) | 512MB | `/opt/oinkoink/env/ai-api.env` (`POSTGRES_*`, 지금은 없어도 뜬다) |
| `oinkoink-ai-worker` | 계속 떠 있으면서 DB 작업 테이블을 보고 배치(수집→파싱→추출→저장)를 돌림. 1개만 | 없음 | 3GB | `/opt/oinkoink/env/ai-worker.env` (필수) |

**배치 시각은 서버가 아니라 backend(Spring 스케줄러)가 정한다.** 정해진 시각에 backend가 ai-api에 트리거를 보내면 ai-api가 작업 행을 남기고, ai-worker가 그 작업을 가져가 처리한다. 서버에 cron은 없다.

스케줄러는 기본으로 꺼져 있다(S15P31A303-390). **켜는 순간 매일 GMS·Upstage 크레딧을 쓴다.** 켤 때는 차례대로 한다.

1. `ai-worker.env`의 배치 상한을 운영 값으로 맞춘다(`BATCH_MAX_NOTICES`, `BATCH_CREDIT_LIMIT`. Claude API 직접 호출이면 공고를 모을 때 미리 세는 `BATCH_NOTICE_CREDIT_ESTIMATE`, 기본 2,500, -529). 첫 실행용 `GMS_NOTICE_CREDIT_*`는 지운다. env 값은 컨테이너를 새로 만들어야 읽힌다.
2. `backend.env`에 `NOTICE_BATCH_SCHEDULER_ENABLED=true`를 넣고 backend를 새로 만든다. 시각은 기본 매일 05:00(서울)이고 `NOTICE_BATCH_SCHEDULER_CRON`으로 바꾼다.
3. 다음 날 `batch_job` 결과와 실제 차감액을 본다. 끄려면 값을 지우고 backend를 새로 만든다.

```
develop에 머지 (push, ai/ 등이 바뀌었을 때)
  ↓
CI: ai-check (lint → build → test)      검사용 Runner
  ↓ 모두 통과하면
deploy-ai job                           배포용 Runner (resource_group: dev-server)
  1. 지금 돌고 있는 이미지 기억 (되돌리기용)
  2. 이미지 빌드: oinkoink-ai:<커밋 번호>
  3. 두 컨테이너 교체 (infra/deploy/ai-compose.yaml)
  4. 상태 확인: ai-api /health 가 UP인지 최대 60초 + ai-worker가 15초 동안 재시작 없이 실행 중인지
       실패 → 둘 다 이전 이미지로 되돌리고 job 실패
  5. 최근 3개를 제외한 옛 이미지 삭제, 3일보다 오래된 빌드 캐시 삭제
```

- job은 **develop에 push됐고** 이미지에 들어가는 파일(`ai/src/`·`ai/pyproject.toml`·`ai/uv.lock`·`ai/.python-version`·`ai/README.md`·`ai/Dockerfile`·`ai/.dockerignore`)이나 `infra/deploy/deploy-ai.sh`·`infra/deploy/ai-compose.yaml`이 바뀌었을 때만 생긴다.
  - `ai/tests/`·`ai/eval/`·`.gitlab-ci.yml`만 바뀐 머지에서는 생기지 않는다. ai-worker를 교체하면 돌고 있던 배치가 끊기기 때문이다(S15P31A303-388). 검사(`ai-check`)는 그대로 돈다.
  - `ai/Dockerfile`의 COPY 대상을 바꾸면 `.gitlab-ci.yml` `deploy-ai`의 `changes` 목록도 함께 바꾼다.
  - `.gitlab-ci.yml`의 `deploy-ai` 정의만 바꾼 머지는 자동 배포되지 않는다. 바로 반영해야 하면 서버에서 `bash infra/deploy/deploy-ai.sh`를 수동 실행한다.
- GitLab **Operate → Environments → dev-ai**에 배포 기록이 남는다.
- **ai-worker 진입점이 아직 없다**(`python -m oinkoink_ai.worker`, S15P31A303-229에서 생김). 그 전에는 "진입점이 아직 없어 대기합니다" 로그 한 줄을 남기고 대기 상태로 떠 있다. -229가 머지되면 다시 배포되면서 진입점이 실행된다. 이때 `ai-worker.env`에 값이 빠져 있으면 worker가 시작하자마자 꺼져 4단계에서 실패하고 대기 버전으로 되돌아간다.

### 서버 준비 (처음 한 번, 사람이 한다)

```bash
# ai-worker.env: S3 키(-157)와 POSTGRES_*(-158, infra/db/README.md "계정")는 이미 들어 있다.
# -229 전까지 아래를 더 넣는다. 하나라도 비면 -229의 worker가 바로 꺼진다. 값은 저장소·채팅에 남기지 않는다
sudo nano /opt/oinkoink/env/ai-worker.env
#   GMS_API_KEY, UPSTAGE_API_KEY
#   DATA_GO_KR_KEY (LH 공고 API, 수집기 -279. 포털이 준 키 그대로)
#   JUSO_API_KEY, VWORLD_API_KEY, KAKAO_REST_API_KEY (선택, 단지 위치 -505. 비면 위치를 구하지 않고 worker는 그대로 뜬다)
#   LOG_LEVEL (선택, 기본 INFO), AWS_REGION (기본 ap-northeast-2)
#   LLM_PROVIDER=anthropic, ANTHROPIC_API_KEY (선택, -515. 넣으면 추출을 Claude API Message Batch·프롬프트 캐시로 한다. 비면 GMS)

# ai-api.env: POSTGRES_*(ai_api 계정)만. -158 서버 작업에서 만든다. 배치 트리거(-229)부터 쓴다

# 배포 Runner가 읽을 수 있게 한다 (infra/s3/README.md "접근 키 보관"). postgres.env는 600 그대로 둔다
sudo chown ubuntu:gitlab-runner /opt/oinkoink/env/ai-worker.env && sudo chmod 640 /opt/oinkoink/env/ai-worker.env
```

변수 목록은 `ai/.env.example`과 같다. DB 계정 `ai_worker`·`ai_api`와 권한은 S15P31A303-158에서 만든다.

### 확인·실패했을 때 (서버)

```bash
docker ps --filter name=oinkoink-ai                          # 두 컨테이너가 Up인지
docker run --rm --network oinkoink curlimages/curl:8.23.0 -s http://ai-api:8000/health   # {"status":"UP"}
docker port oinkoink-ai-api; docker port oinkoink-ai-worker   # 빈 출력 = 외부 포트 없음
docker logs --tail 100 oinkoink-ai-worker                     # 배치 로그 (지금은 대기 로그)
docker images oinkoink-ai                                     # 남아 있는 버전들
```

- `deploy-ai`가 4단계에서 실패하면 job 로그에 두 컨테이너의 최근 로그 30줄씩이 찍힌다. ai-worker가 `KeyError`·DB 연결 오류로 꺼졌다면 `ai-worker.env` 값을 먼저 본다.
- 특정 버전으로 되돌리기 (저장소 루트에서):

  ```bash
  AI_IMAGE=oinkoink-ai:<이전 태그> docker compose -f infra/deploy/ai-compose.yaml up -d
  ```

## FE 웹 배포

develop에 머지되면 앱 화면을 웹으로 만들어 `https://oinkoink.kr`에 올린다. **팀 내부 확인용**이다. 유저 테스트·시연은 APK로 한다. 접근 제한 없이 공개되어 있다(데이터는 API 인증으로 보호).

```
develop에 머지 (push, frontend/ 등이 바뀌었을 때)
  ↓
fe-web-export job                        검사용 Runner (Node 24 컨테이너)
  npx expo export --platform web → frontend/dist (artifact, 1일 보관)
  ↓ 앞 단계가 모두 통과하면
deploy-frontend-web job                  배포용 Runner (resource_group: dev-server)
  1. 받은 파일에 index.html이 있는지 확인
  2. /opt/oinkoink/web/releases/<커밋 번호>/ 에 복사
  3. current 링크를 새 버전으로 전환 (Nginx가 current를 보여 줌)
  4. https://oinkoink.kr/ 이 새 버전을 주는지 최대 20초 확인
       실패 → 이전 버전으로 링크를 되돌리고 job 실패
  5. 최근 3개를 제외한 옛 버전 삭제
```

- job은 **develop에 push됐고** `frontend/`·`infra/deploy/deploy-frontend-web.sh`·`.gitlab-ci.yml`이 바뀌었을 때만 생긴다.
- 앱이 부를 주소(`EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`)는 `fe-web-export` job 변수로 넣는다.
- GitLab **Operate → Environments → dev-web**에 배포 기록이 남는다.
- 설치된 preview APK용 업데이트(OTA)는 develop이 아니라 **master 머지 때** `fe-ota-update` job이 올린다. 서버와 무관하게 Expo에 올리는 job이라 검사용 Runner에서 돈다(`frontend/README.md` "앱 업데이트(OTA)").

### 서버 준비 (처음 한 번)

```bash
# 1. 웹 파일 폴더를 만들고 배포 Runner(gitlab-runner)가 쓸 수 있게 한다
sudo mkdir -p /opt/oinkoink/web/releases
sudo chown -R gitlab-runner:gitlab-runner /opt/oinkoink/web

# 2. Nginx 설정 반영 (infra/nginx/README.md "자동 배포")
```

1·2번을 끝낸 뒤 머지해야 첫 배포의 4단계 확인이 통과한다. 2번만 먼저 하면 첫 배포 전까지 `https://oinkoink.kr`은 404다.

### 웹에서 안 되는 것

웹 화면은 레이아웃·흐름 확인용이다. 다음은 웹에서 안 되거나 다르게 동작하므로 APK로 확인한다.

- 지도(WebView·카카오맵 등 네이티브 지도)
- 위치 권한·카메라·파일 선택 같은 기기 기능
- 푸시 알림
- 화면 크기·글꼴·스크롤 동작 차이 (PC 브라우저는 휴대폰보다 넓다. 개발자 도구의 모바일 보기로 확인)

### 실패했을 때·되돌리기 (서버)

- `deploy-frontend-web`이 1단계에서 실패 → `fe-web-export` job 로그를 본다.
- 2단계에서 "쓸 수 없습니다" → 위 서버 준비 1번이 안 된 것이다.
- 4단계에서 실패 → Nginx에 웹 설정이 반영됐는지(`/usr/share/nginx/web` 마운트) 확인한다. 서비스는 이전 버전으로 되돌아가 있다.

```bash
ls -l /opt/oinkoink/web                                    # current가 가리키는 버전
ls -1t /opt/oinkoink/web/releases                          # 남아 있는 버전들 (최근 순)
cd /opt/oinkoink/web && ln -sfn releases/<이전 커밋 번호> current   # 특정 버전으로 되돌리기
```

## FE 앱 빌드(APK)

휴대폰에 설치할 preview APK는 필요할 때 GitLab 버튼으로 만든다. Expo 무료 플랜은 빌드 횟수가 적어서 자동으로 만들지 않는다. 화면만 바뀐 경우는 웹(`https://oinkoink.kr`)과 OTA(master 머지 때)로 충분하다.

**언제 누르나**

- 네이티브가 바뀌었을 때: 네이티브 패키지 추가·업그레이드, `app.json`의 권한·플러그인·아이콘·스플래시, Expo SDK 업그레이드 (`frontend/README.md` "앱 업데이트(OTA)" 표). 이때는 옛 APK가 OTA를 받지 못한다.
- 새 테스터에게 줄 설치 파일이 필요하거나, 유저 테스트 전에 최신 APK를 다시 배포할 때.

**누르는 법**

1. GitLab **Build → Pipelines**에서 develop(또는 master) 브랜치의 최신 파이프라인을 연다.
   - 마침 파이프라인이 없으면 **Run pipeline** → 브랜치 `develop` → **Run pipeline**으로 새로 만든다.
2. 앞 단계 검사가 끝나면 deploy 단계의 `fe-apk-build` 옆 **▶(Run)** 을 누른다.
3. job은 1~2분 안에 끝난다. Expo에 빌드를 요청만 하고(`--no-wait`) 실제 빌드는 Expo 서버에서 15~20분 걸린다.

**결과 보는 법**

- job 로그 마지막의 `See logs: https://expo.dev/.../builds/<빌드 ID>` 링크를 연다.
- 또는 [Expo 빌드 목록](https://expo.dev/accounts/a303/projects/eodisalka/builds)에서 맨 위 빌드. 상태가 Finished가 되면 **Install** 버튼·APK 링크가 생긴다.
- 무료 빌드 횟수를 1회 쓴다. 남은 횟수는 Expo 조직 `a303` → Settings → Billing(Usage)에서 본다.
- MR 파이프라인에는 버튼이 없다. `EXPO_TOKEN`이 Protected라 develop·master에서만 받기 때문이다.

**푸시 알림 준비물 (S15P31A303-666)**

안드로이드 앱이 Expo 푸시 토큰을 받으려면 APK에 Firebase 설정이 들어가야 한다. 없으면 알림을 허용해도 기기가 서버에 등록되지 않고 화면에도 오류가 보이지 않는다.

- Firebase 프로젝트 `REDACTED`에 안드로이드 앱 `kr.oinkoink.app`이 등록되어 있다.
- 앱 설정 `frontend/google-services.json`은 커밋되어 있고 `app.json`의 `android.googleServicesFile`이 가리킨다. 비밀값이 아니며, 앱 fingerprint에 내용이 들어가므로 EAS 빌드와 CI OTA가 같은 파일을 봐야 한다. 파일을 바꾸면 새 APK가 필요하다.
- 서버 발송용 FCM V1 서비스 계정 키는 Expo 프로젝트 → Credentials → Android에 올린다. 이 키는 비밀이라 저장소에 두지 않는다(`.gitignore`의 `*firebase-adminsdk*.json`).

## Nginx 배포

`infra/nginx/compose.yaml`·`conf.d/`가 바뀌어 develop에 머지되면 `deploy-nginx` job이 서버의 `/opt/oinkoink/nginx`에 복사하고 reload한다(S15P31A303-290). 새 설정을 먼저 임시 컨테이너로 검사하고, 반영 후 웹·`/api` 확인에 실패하면 이전 설정으로 되돌린다. 흐름·서버 준비·실패했을 때는 `infra/nginx/README.md` "자동 배포"를 본다.

- GitLab **Operate → Environments → dev-nginx**에 배포 기록이 남는다.
- 인증서 발급(`init-cert.sh`)은 자동 배포 대상이 아니다. 처음 한 번 사람이 한다.

## 앞으로

- DB는 배포와 분리해 `infra/db`에서 사람이 직접 띄운다(S15P31A303-277, `infra/db/README.md`). 자동 배포는 DB를 건드리지 않는다.
- AI 컨테이너는 `ai-compose.yaml`로 따로 배포한다(S15P31A303-177). ai-worker의 진입점 확인 장치는 -229가 안정되면 진입점 한 줄로 줄인다.

## Expo 푸시 발송 설정 (-600)

백엔드 발송 작업은 기본 활성화되며 `PUSH_DELIVERY_ENABLED=false`로 중지할 수 있다. Expo 프로젝트에서 enhanced push security를 켠 경우 서버의 `/opt/oinkoink/env/backend.env`에 `EXPO_ACCESS_TOKEN`을 설정하고 컨테이너를 재생성한다. 토큰 값은 저장소나 로그에 넣지 않는다. Expo의 Android FCM·iOS APNs 자격 증명과 실기기 설정은 Expo 프로젝트에서 별도로 준비한다. ticket 접수와 receipt 성공은 기기 표시 성공이 아니다.
