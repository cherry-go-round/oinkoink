# S15P31A303-129 — Nginx 리버스 프록시·HTTPS(Certbot)·요청 제한 설정

## 1. 머리말

- 티켓: [S15P31A303-129](https://ssafy.atlassian.net/browse/S15P31A303-129)
- 브랜치: `chore/S15P31A303-129-nginx-https`
- 계획서: [S15P31A303-129-nginx-https.md](../../plan/infra/S15P31A303-129-nginx-https.md)
- 한 줄 요약: 개발 서버에 Nginx·Certbot 컨테이너를 띄워 `https://oinkoink.kr`에 Let's Encrypt 인증서를 적용했고, HTTP→HTTPS 이동, `/api` 백엔드 전달(현재 502), IP당 요청 제한(429), 자동 갱신을 확인했다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `infra/nginx/compose.yaml` | 신규. `nginx:1.30.6-alpine`, `certbot/certbot:v5.8.0`, 볼륨 `certs`·`acme`, 네트워크 `oinkoink` |
| `infra/nginx/conf.d/oinkoink.conf` | 신규. 80(인증 확인·HTTPS 이동), 443(TLS·`/api` 전달·요청 제한·그 외 404) |
| `infra/nginx/init-cert.sh` | 신규. 처음 인증서 발급 (`--staging`, `--force`) |
| `infra/nginx/README.md` | 신규. 구조·설치·운영 명령·요청 제한·백엔드 안내·문제 해결 |
| 개발 서버 `/opt/oinkoink/nginx` | 위 폴더를 복사해 실행. 컨테이너 `oinkoink-nginx`, `oinkoink-certbot` 실행 중 |

## 3. 코드

### compose

- 외부 포트는 `0.0.0.0:80`·`0.0.0.0:443`을 명시했다. 서버 Docker 기본 바인딩이 `127.0.0.1`(74에서 설정)이라 명시해야 외부에 열린다. 외부 공개 컨테이너는 Nginx 하나다.
- Nginx는 시작할 때 읽은 인증서를 계속 쓰므로 6시간마다 `nginx -s reload`한다. Certbot은 12시간마다 `certbot renew`(실제 갱신은 만료 30일 전부터).
- 네트워크 이름을 `oinkoink`로 고정해 백엔드 컨테이너(77·78)가 붙으면 `backend:8080`으로 찾는다.
- 이미지 버전 고정: Nginx 안정판(짝수 minor) 1.30.6, Certbot v5.8.0.
- 팀원 PC용 compose(77)와 분리해 `infra/nginx/compose.yaml`에 둔다(계획서 결정 2).

### Nginx 설정

- **`/api/` 전달**: `set $backend` + `resolver 127.0.0.11`(Docker 내부 DNS)로 요청 시점에 주소를 찾는다. 백엔드가 없어도 Nginx가 정상 기동하고 해당 요청만 502가 된다. 경로는 `/api/...` 그대로 전달한다(계획서 결정 1).
- **요청 제한**: `limit_req_zone` IP당 10r/s, `burst=20 nodelay`, 초과 429. 부하 시험용 예외 IP를 넣을 `geo` 목록을 비워 두었다. 근거는 용량 산정 문서(전체 목표 20 RPS, 사용자당 하루 약 50요청)와 SSAFY 교육장의 공인 IP 공유.
- **TLS**: 1.2·1.3만 허용, HTTP/2, 세션 캐시. `server_tokens off`로 버전을 숨긴다.
- **SSE**: 백엔드가 `X-Accel-Buffering: no` 헤더를 보내면 해당 응답만 버퍼링하지 않는 Nginx 기본 동작을 쓴다. 경로별 설정을 두지 않았다.
- **업로드 상한**: 10MB.
- `/api` 외 주소는 404. 백엔드 `/actuator`는 외부에 노출되지 않는다.

### init-cert.sh

- 인증서가 없으면 Nginx가 443 설정을 읽지 못해 시작하지 못한다 → 하루짜리 자체 서명 인증서로 Nginx를 띄우고, 임시 인증서를 지운 뒤 webroot 방식으로 발급받고 reload한다. 임시 폴더를 남기면 certbot이 `oinkoink.kr-0001` 같은 새 폴더에 저장해 Nginx 경로와 어긋나므로 발급 전에 지운다.
- 이메일은 실행 인자로만 받는다. 저장소에 남기지 않는다.
- `--staging`(시험 서버), `--force`(재발급). 이미 인증서가 있으면 아무것도 하지 않아 실서버 발급 횟수 제한에 걸리지 않게 했다.
- `--agree-tos`로 Let's Encrypt 가입자 약관에 동의한다. 실행 전 이가은이 동의를 확인했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n init-cert.sh`, CRLF 검사 | 통과, CRLF 없음 |
| 서버 `docker compose config -q` | 통과 |
| 임시 인증서로 Nginx 기동 후 `nginx -t` | 통과 |
| 서버 `ss -ltn` (0.0.0.0) | 22·80·443만 |
| 내 PC `curl http://oinkoink.kr/api/test` | 301 → `https://oinkoink.kr/api/test` |
| `curl http://oinkoink.kr/.well-known/acme-challenge/x` | 404 (이동하지 않고 인증 확인 폴더에서 응답) |
| `curl https://oinkoink.kr/api/test` | 502 (백엔드 없음), Nginx 계속 실행 |
| `curl https://oinkoink.kr/` | 404 |
| 응답 헤더 `Server` | `nginx` (버전 숨김) |
| 서버에서 `/api/test` 40개 동시 요청 | 22개 통과(502), 18개 429. 2초 후 다시 통과 |
| `bash init-cert.sh <이메일> --staging` | 시험 인증서 발급 성공, `live/oinkoink.kr`에 저장 |
| `bash init-cert.sh <이메일> --force` | 실서버 인증서 발급 성공 (만료 2027-01-21) |
| 내 PC 인증서 검증 켠 상태로 `https://oinkoink.kr`, `https://www.oinkoink.kr` | 정상 연결 (502·404 응답) |
| `openssl s_client` 인증서 | 발급자 Let's Encrypt (YE2), SAN `oinkoink.kr`·`www.oinkoink.kr` |
| `openssl s_client -tls1_1` | 거부 |
| `certbot renew --dry-run` | `all simulated renewals succeeded` |
| `docker compose ps` | `oinkoink-nginx`, `oinkoink-certbot` 실행 중 |

- 생략·실행 불가 항목과 이유: 백엔드로 실제 전달되는 응답(200) 확인 — 서버에 백엔드 컨테이너가 아직 없다(77·78).
- 최신 기준 브랜치 반영 여부: `origin/develop`에서 분기.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - "설정 방법 Notion에 기록": README는 작성했고, Notion 게시는 이가은이 한다.
- 남은 작업·위험:
  - 서버 파일은 수동 복사본이다. 저장소와 어긋나지 않도록 78(자동 배포)에서 배포 경로를 정한다.
  - 백엔드 컨테이너는 `oinkoink` 네트워크에 `backend` 이름으로 붙어야 한다(77·78). BE API 주소는 `/api`로 시작해야 한다.
  - 로그인·사용자별 요청 제한은 인증 방식 결정 후 추가한다.
  - HSTS는 운영이 안정된 뒤 검토한다.
  - 인증서 갱신은 Certbot 컨테이너가 계속 실행 중이어야 한다. 서버 재부팅 시 `restart: unless-stopped`로 다시 뜬다.
- 전달 상태: 서버 반영 완료. 저장소는 미커밋·미push·MR 없음.
