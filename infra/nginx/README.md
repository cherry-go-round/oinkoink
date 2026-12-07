# Nginx · HTTPS

> AWS EC2 개발 서버는 운영을 종료했다. 아래 도메인과 HTTPS 설정은 당시 웹 및 API 구성 기록이다.

개발 서버의 유일한 외부 입구. `https://oinkoink.kr/api/...` 요청을 백엔드로 전달하고, 그 외 주소에는 FE 웹 빌드를 보여 주며, Let's Encrypt 인증서를 자동 갱신한다.

```
📱 앱 ──https──► Nginx (80·443) ──► backend:8080
                  ├─ http → https 이동 (301)
                  ├─ /api/... → 백엔드 (백엔드가 없으면 502)
                  ├─ 요청 제한 초과 → 429
                  └─ 그 외 → FE 웹 빌드 (/opt/oinkoink/web/current, 없는 주소는 index.html)
         Certbot ─ 12시간마다 갱신 확인 (만료 30일 전부터 실제 갱신)
```

## 구성

| 파일 | 역할 |
| --- | --- |
| `compose.yaml` | `nginx`(1.30.6-alpine), `certbot`(v5.8.0) 컨테이너. 서버 전용 |
| `conf.d/oinkoink.conf` | 80·443 서버 설정, `/api` 전달, 요청 제한, FE 웹 제공 |
| `init-cert.sh` | 인증서를 처음 한 번 받는 스크립트 |

- 외부 포트는 `0.0.0.0:80`, `0.0.0.0:443`을 명시한다. 서버 Docker의 기본 바인딩이 `127.0.0.1`이라 명시하지 않으면 외부에 열리지 않는다.
- Docker 네트워크 이름은 `oinkoink`로 고정되어 있다. 백엔드 컨테이너가 이 네트워크에 `backend`라는 이름으로 붙으면 Nginx가 찾는다.
- 인증서는 Docker 볼륨(`certs`)에 있어 컨테이너를 지워도 남는다.

## 처음 설치 (서버에서)

서버 위치는 `/opt/oinkoink/nginx`. 처음 한 번은 이 폴더에 `compose.yaml`·`conf.d/`·`init-cert.sh`를 직접 놓는다. 그 뒤 설정 변경은 [자동 배포](#자동-배포-REDACTED-290)가 반영한다.

```bash
cd /opt/oinkoink/nginx
bash init-cert.sh <이메일> --staging   # 1. 시험 서버로 절차 확인
bash init-cert.sh <이메일> --force     # 2. 실서버 인증서로 교체
```

- **이 스크립트는 Let's Encrypt 가입자 약관에 동의한다**(`--agree-tos`).
- 이메일은 인증서 만료 알림용이다. 저장소에 남기지 않도록 실행할 때만 넘긴다.
- 실서버는 같은 도메인에 주간 발급 횟수 제한이 있다. 처음에는 꼭 `--staging`으로 연습한다.
- 이미 인증서가 있으면 아무것도 하지 않는다. 다시 받으려면 `--force`.

## 자동 배포 (S15P31A303-290)

`compose.yaml`·`conf.d/`를 고쳐 develop에 머지하면 `deploy-nginx` job이 서버에 반영한다. **서버 파일을 직접 고치지 않는다.** 다음 자동 배포가 저장소 내용으로 덮어쓴다.

```
develop에 머지 (push, infra/nginx/compose.yaml·conf.d/·infra/deploy/deploy-nginx.sh·.gitlab-ci.yml이 바뀌었을 때)
  ↓ 앞 단계 검사가 모두 통과하면
deploy-nginx job                         배포용 Runner (resource_group: dev-server)
  1. /opt/oinkoink/nginx에 쓸 수 있는지 확인
  2. 저장소의 새 설정으로 임시 Nginx를 띄워 nginx -t (포트를 열지 않음, 실제 인증서 볼륨 사용)
       실패 → 서버는 건드리지 않고 job 실패
  3. 지금 설정을 /opt/oinkoink/nginx/.previous/에 보관 → 새 설정 복사
  4. docker compose up -d (compose가 바뀐 경우만 컨테이너 재생성) → nginx -t → reload (끊김 없음)
  5. 확인 (최대 20초)
       - 실행 중인 Nginx가 읽는 conf.d가 저장소 파일과 같은지
       - https://oinkoink.kr/ 200
       - https://oinkoink.kr/api/ 가 502·503·504·연결 실패가 아닌지 (백엔드의 404·401은 정상)
       실패 → .previous/로 되돌리고 job 실패
```

- `init-cert.sh`·README만 바뀐 머지에서는 돌지 않는다.
- GitLab **Operate → Environments → dev-nginx**에 배포 기록이 남는다.
- 5단계는 Nginx 컨테이너에 바로 붙어 `https://oinkoink.kr`로 요청하므로 인증서·`server_name`까지 실제와 같이 확인된다.
- 백엔드가 꺼져 있으면 `/api`가 502라 5단계에서 실패하고 되돌린다. 백엔드부터 살린 뒤 job을 Retry한다.

### 서버 준비 (처음 한 번, 머지 전에 사람이 한다)

```bash
cd /opt/oinkoink/nginx

# 1. 서버에서만 고친 내용이 없는지 확인한다. 첫 자동 배포가 저장소 내용으로 덮어쓴다.
#    배포 Runner가 받아 둔 저장소와 비교한다. 아무것도 안 나오면 같다
REPO=$(sudo find /home/gitlab-runner/builds -type d -path "*/s15-final/S15P31A303" -prune 2>/dev/null | head -n 1); echo "$REPO"
sudo diff "$REPO/infra/nginx/compose.yaml" compose.yaml
sudo diff -r "$REPO/infra/nginx/conf.d" conf.d
#    차이가 있으면 서버 쪽이 맞는 내용인지 확인하고, 맞으면 저장소에 먼저 올린다

# 2. 예전 수동 반영 때 만든 백업 파일 정리 (있으면)
sudo rm -f compose.yaml.bak conf.d/oinkoink.conf.bak

# 3. 배포 Runner(gitlab-runner)가 쓸 수 있게 한다 (FE 웹 폴더와 같은 방식)
sudo chown -R gitlab-runner:gitlab-runner /opt/oinkoink/nginx
```

이후 사람이 이 폴더에서 `docker compose ps`·`logs` 등을 실행하는 것은 그대로 된다. 파일을 고치려면 `sudo`가 필요한데, 고치지 않고 저장소에서 바꾸는 것이 원칙이다.

### 실패했을 때

- `[1/5]` "쓸 수 없습니다" → 위 서버 준비 3번이 안 된 것이다.
- `[2/5]` 실패 → 설정 문법 오류. job 로그의 `nginx: [emerg] …` 줄을 보고 고쳐 다시 머지한다. 서버는 그대로다.
- `[4/5]`·`[5/5]` 실패 → 로그 마지막에 "되돌리기 성공"이 있으면 Nginx는 이전 설정으로 동작 중이다. 원인을 고쳐 다시 머지한다.
- "되돌린 설정도 정상이 아닙니다" → 서버에서 직접 확인한다.

  ```bash
  cd /opt/oinkoink/nginx
  docker compose ps
  docker compose logs --tail 50 nginx
  docker exec oinkoink-nginx nginx -t
  ```

### 수동으로 되돌리기 (서버)

원칙은 저장소에서 되돌리는 MR(revert)을 머지하는 것이다. 급할 때만 직전 설정으로 돌린다.

```bash
cd /opt/oinkoink/nginx
sudo -u gitlab-runner cp .previous/compose.yaml compose.yaml
sudo -u gitlab-runner sh -c 'rm -f conf.d/*.conf && cp .previous/conf.d/*.conf conf.d/'
docker compose up -d && docker exec oinkoink-nginx nginx -t && docker exec oinkoink-nginx nginx -s reload
```

서버만 되돌리면 저장소와 다시 어긋난다. 바로 저장소도 되돌리는 MR을 올린다.

FE 웹 볼륨(`/opt/oinkoink/web`)을 처음 추가할 때는 그 폴더를 먼저 만든다(`infra/deploy/README.md` "FE 웹 배포 → 서버 준비"). 없으면 Docker가 root 소유로 빈 폴더를 만들어 배포 job이 쓰지 못한다.

## 운영 명령 (서버에서)

```bash
cd /opt/oinkoink/nginx
docker compose ps                                   # 상태
docker compose logs -f nginx                        # 접속·에러 로그
docker compose exec nginx nginx -t                  # 설정 문법 확인
docker compose exec nginx nginx -s reload           # 설정 바꾼 뒤 반영
docker compose exec certbot certbot certificates    # 인증서 만료일
docker compose exec certbot certbot renew --dry-run # 갱신 시험
```

## 요청 제한

| 대상 | 값 | 초과 시 |
| --- | --- | --- |
| `/api/` | IP당 초당 10회, 순간 20회까지 허용 | 429 |

- 근거: 용량 산정 문서의 서비스 전체 목표 20 RPS, 사용자당 하루 약 50요청. 정상 사용자는 걸리지 않고 한 IP의 폭주만 막는다.
- SSAFY 교육장처럼 여러 명이 공인 IP 하나를 공유해도 시연이 막히지 않도록 넉넉하게 잡았다. 로그인 후 사용자(토큰)별 제한은 인증 방식이 정해지면 추가한다.
- 부하 시험 PC처럼 제한하면 안 되는 IP는 `conf.d/oinkoink.conf`의 `geo` 목록에 `IP 0;`으로 추가하고 reload한다.

## 백엔드 개발자에게

- API 주소는 **`/api`로 시작**한다. Nginx는 `/api/...`를 그대로 전달한다.
- 실제 사용자 IP는 `X-Forwarded-For`, `X-Real-IP` 헤더로 전달된다.
- SSE(AI 대화 스트리밍) 응답에는 헤더 `X-Accel-Buffering: no`를 넣는다. 그래야 Nginx가 모아 두지 않고 바로 흘려보낸다.
- 업로드 최대 크기는 10MB(`client_max_body_size`).
- `/actuator`는 외부에 열리지 않는다(`/api` 외 주소는 FE 웹으로 가므로 백엔드에 닿지 않는다).

## 문제 해결

| 증상 | 원인·확인 |
| --- | --- |
| `/api/...`가 502 | 백엔드 컨테이너가 없거나 `oinkoink` 네트워크에 `backend` 이름으로 붙지 않음 |
| 429 | 요청 제한 초과. 잠시 후 다시 시도 |
| 설정을 바꾸고 재시작했는데 동작이 그대로 | 서버 파일이 예전 버전. `grep`으로 바꾼 줄이 `/opt/oinkoink/nginx`의 파일에 있는지, `nginx -T`에 있는지 확인. 없으면 develop 파이프라인의 `deploy-nginx` job이 돌았는지·성공했는지 확인하고 Retry |
| `https://oinkoink.kr`이 404 | 웹이 아직 한 번도 배포되지 않아 `/opt/oinkoink/web/current`가 없음. develop의 `deploy-frontend-web` job 확인 |
| 웹이 403 | `current`가 가리키는 폴더를 nginx가 읽지 못함. `ls -l /opt/oinkoink/web/releases/<버전>` 권한 확인 |
| 인증서 발급 실패 | 도메인 A 레코드가 서버 IP(`3.34.42.74`)를 가리키는지, 80번이 열려 있는지 확인. 실패 후 Nginx를 재시작하면 인증서 파일이 없어 뜨지 않으므로 `init-cert.sh`를 다시 실행 |
| 브라우저에 "안전하지 않음" | 시험(staging) 인증서 상태. `--force`로 실서버 인증서를 받는다 |

## API 문서 (S15P31A303-178)

개발 서버의 API 문서는 `https://oinkoink.kr/swagger-ui.html`, OpenAPI JSON은 `https://oinkoink.kr/v3/api-docs`다.
Nginx는 `/swagger-ui.html`, `/swagger-ui/` 하위 UI 리소스, `/v3/api-docs`와 하위 설정 경로를 백엔드로 전달한다. 문서 요청을 FE의 `index.html`로 보내지 않는다. 기존 `/api/` 라우팅과 같은 요청 제한을 적용한다.

백엔드의 `API_DOCS_ENABLED`는 기본 `true`다. `/opt/oinkoink/env/backend.env`에서 `API_DOCS_ENABLED=false`로 지정하고 백엔드 컨테이너를 재생성하면 UI와 명세 모두 비활성화된다. 백엔드 배포 환경 파일의 실제 위치는 `infra/deploy/README.md`를 따른다.

이 경로는 개발 서버에서 인증 없이 접근할 수 있다. Swagger UI의 Try it out은 실제 개발 API를 호출하므로 판정 조회 과정에서 판정 기록이 생성될 수 있다. 테스트용 사용자와 공고를 사용한다.
문서 비활성화 시 Nginx가 문서 경로 요청을 계속 백엔드로 전달하더라도 문서는 제공되지 않는다.

설정 변경은 기존 Nginx 배포 job으로 반영한다. 반영 후 UI 페이지뿐 아니라 명세·CSS·JS 로딩과 대표 API 호출도 확인한다.
