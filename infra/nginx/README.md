# Nginx · HTTPS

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

서버 위치는 `/opt/oinkoink/nginx`. 자동 배포 전까지는 이 폴더를 직접 복사한다.

```bash
cd /opt/oinkoink/nginx
bash init-cert.sh <이메일> --staging   # 1. 시험 서버로 절차 확인
bash init-cert.sh <이메일> --force     # 2. 실서버 인증서로 교체
```

- **이 스크립트는 Let's Encrypt 가입자 약관에 동의한다**(`--agree-tos`).
- 이메일은 인증서 만료 알림용이다. 저장소에 남기지 않도록 실행할 때만 넘긴다.
- 실서버는 같은 도메인에 주간 발급 횟수 제한이 있다. 처음에는 꼭 `--staging`으로 연습한다.
- 이미 인증서가 있으면 아무것도 하지 않는다. 다시 받으려면 `--force`.

## 서버 반영 (설정을 바꿨을 때)

Nginx는 CI가 아니라 서버에 직접 반영한다. **머지된 파일은 배포 Runner가 서버에 받아 둔 저장소에서 복사한다.** PC에서 MobaXterm으로 끌어다 놓는 방식은 쓰지 않는다(10/27 -136 배포 때 덮어쓰기가 되지 않았는데 오류가 없어 몰랐고, Nginx가 예전 설정으로 돌아 첫 웹 배포가 실패했다).

순서: 저장소 위치 찾기 → 머지된 커밋인지 확인 → 백업 → 복사 → 새 파일인지 확인 → 반영 → 반영 확인.

```bash
# 1. 배포 Runner가 받아 둔 저장소 찾기 (예: /home/gitlab-runner/builds/YaDY88bkc/0/s15-final/S15P31A303)
REPO=$(sudo find /home/gitlab-runner/builds -type d -path "*/s15-final/S15P31A303" -prune 2>/dev/null | head -n 1)
echo "$REPO"

# 2. 머지된 커밋인지 확인 — develop의 최신 머지 커밋과 같아야 한다.
#    다르면 develop 파이프라인의 배포 job(deploy-backend 또는 deploy-frontend-web)이 아직 안 돈 것이다
sudo -u gitlab-runner git -C "$REPO" log -1 --oneline

# 3. 백업 후 복사
cd /opt/oinkoink/nginx
cp compose.yaml compose.yaml.bak && cp conf.d/oinkoink.conf conf.d/oinkoink.conf.bak
sudo cp "$REPO/infra/nginx/compose.yaml" compose.yaml
sudo cp "$REPO/infra/nginx/conf.d/oinkoink.conf" conf.d/oinkoink.conf

# 4. 새 파일인지 확인 — 차이가 없어야 한다 (아무것도 안 나오면 정상)
diff "$REPO/infra/nginx/compose.yaml" compose.yaml
diff "$REPO/infra/nginx/conf.d/oinkoink.conf" conf.d/oinkoink.conf

# 5. 반영
docker compose config -q                       # compose 문법 확인
docker compose up -d --force-recreate nginx    # 컨테이너를 새로 만든다 (몇 초 끊김). conf.d만 바뀌었으면 아래 reload만 해도 된다
docker compose exec nginx nginx -t             # 설정 문법 확인
docker compose exec nginx nginx -s reload      # conf.d만 바뀌었을 때

# 6. 반영 확인 — 실행 중인 Nginx가 읽은 설정에 이번에 바꾼 줄이 있어야 한다
docker exec oinkoink-nginx nginx -T 2>/dev/null | grep -n "<이번에 바꾼 설정의 일부>"
```

되돌리기:

```bash
cd /opt/oinkoink/nginx
cp compose.yaml.bak compose.yaml && cp conf.d/oinkoink.conf.bak conf.d/oinkoink.conf
docker compose up -d --force-recreate nginx
```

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
| 설정을 바꾸고 재시작했는데 동작이 그대로 | 서버 파일이 예전 버전. `grep`으로 바꾼 줄이 `/opt/oinkoink/nginx`의 파일에 있는지, `nginx -T`에 있는지 확인. 없으면 "서버 반영" 순서대로 Runner 저장소에서 다시 복사 |
| `https://oinkoink.kr`이 404 | 웹이 아직 한 번도 배포되지 않아 `/opt/oinkoink/web/current`가 없음. develop의 `deploy-frontend-web` job 확인 |
| 웹이 403 | `current`가 가리키는 폴더를 nginx가 읽지 못함. `ls -l /opt/oinkoink/web/releases/<버전>` 권한 확인 |
| 인증서 발급 실패 | 도메인 A 레코드가 서버 IP(`3.34.42.74`)를 가리키는지, 80번이 열려 있는지 확인. 실패 후 Nginx를 재시작하면 인증서 파일이 없어 뜨지 않으므로 `init-cert.sh`를 다시 실행 |
| 브라우저에 "안전하지 않음" | 시험(staging) 인증서 상태. `--force`로 실서버 인증서를 받는다 |
