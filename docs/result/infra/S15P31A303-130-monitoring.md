# S15P31A303-130 — 모니터링 구성 (Prometheus·Grafana) — 서버·컨테이너 지표

## 1. 머리말

- 티켓: [S15P31A303-130](https://ssafy.atlassian.net/browse/S15P31A303-130)
- 브랜치: `chore/S15P31A303-130-monitoring`
- 계획서: [S15P31A303-130-monitoring.md](../../plan/infra/S15P31A303-130-monitoring.md)
- 한 줄 요약: 개발 서버에 node-exporter·cAdvisor·Prometheus·Grafana를 띄워 서버·컨테이너 지표를 15초마다 수집(15일 보관)하고, 외부 공개 없이 SSH 터널로 Grafana 대시보드 2개를 볼 수 있게 했다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `infra/monitoring/compose.yaml` | 신규. 컨테이너 4개 |
| `infra/monitoring/prometheus/prometheus.yml` | 신규. 수집 대상 3개 |
| `infra/monitoring/grafana/provisioning/datasources/prometheus.yml` | 신규. 데이터 소스 자동 등록 (uid `prometheus`) |
| `infra/monitoring/grafana/provisioning/dashboards/dashboards.yml` | 신규. 대시보드 폴더 "개발 서버" 자동 등록 |
| `infra/monitoring/init.sh` | 신규. 비밀번호 생성 → 대시보드 내려받기 → 실행 |
| `infra/monitoring/.gitignore` | 신규. 내려받은 대시보드 제외 |
| `infra/monitoring/README.md` | 신규. 구성, 설치, SSH 터널 접속(PowerShell·MobaXterm), 볼 지표, 문제 해결 |
| 개발 서버 `/opt/oinkoink/monitoring` | 위 폴더를 복사해 `init.sh` 실행. 컨테이너 4개 실행 중 |

| 컨테이너 | 이미지 | 주소 | 메모리 제한 |
| --- | --- | --- | --- |
| node-exporter | `prom/node-exporter:v1.12.1` | 127.0.0.1:9100 (host 네트워크) | 64MB |
| cAdvisor | `ghcr.io/google/cadvisor:v0.60.6` | 127.0.0.1:8081 | 256MB |
| Prometheus | `prom/prometheus:v3.15.1` | 127.0.0.1:9090 (host 네트워크) | 512MB |
| Grafana | `grafana/grafana:13.2.4` | 127.0.0.1:3000 (host 네트워크) | 512MB |

## 3. 코드

- **외부 비공개**: 4개 모두 `127.0.0.1`에만 연다. UFW·Docker 설정을 바꾸지 않았고 외부 공개 포트는 여전히 22·80·443뿐이다. Grafana는 SSH 터널로만 접속한다.
- **host 네트워크**: node-exporter를 컨테이너 네트워크에 두면 서버가 아니라 컨테이너 자신의 네트워크만 보인다. Prometheus·Grafana도 host 네트워크로 두어 `127.0.0.1`끼리 연결했다(컨테이너→서버 통신을 위한 UFW 예외를 만들지 않으려고).
- **cAdvisor**: 이미지가 `gcr.io`에서 `ghcr.io/google/cadvisor`로 옮겨졌다(`gcr.io/cadvisor/cadvisor:v0.60.6`은 없음). Docker 컨테이너만, 15초 주기로 수집해 cAdvisor 자체의 CPU 사용을 줄였다. compose 서비스 이름 라벨만 남긴다.
- **보관**: 15일 또는 5GB(먼저 닿는 쪽). 디스크 보호.
- **Grafana 비밀번호**: `init.sh`가 무작위 32자를 만들어 `.env`(600)에 저장하고 화면에 출력하지 않는다. `.env`가 없으면 Grafana가 기본 비밀번호(`admin`)로 뜨지 않도록 compose가 실행을 멈춘다. 회원 가입·사용 통계 전송을 껐다.
- **대시보드**: grafana.com 공개 대시보드 **1860 Node Exporter Full**, **14282 Cadvisor exporter**(cAdvisor 후보 중 내려받기가 가장 많고 compose 서비스 이름별로 표시). 외부 JSON이라 저장소에 넣지 않고 `init.sh`가 받아 `${DS_...}` 자리를 데이터 소스 uid로 채운다.
- **설치 중 고친 문제 2개**
  1. `init.sh`의 `umask 077`이 뒤에서 만든 대시보드 폴더까지 적용되어 Grafana(uid 472)가 읽지 못하고 한 번 재시작했다 → `umask`를 괄호 안으로 한정하고 `chmod -R a+rX grafana`.
  2. Grafana 13이 시작 직후 256MB 제한 중 230MB를 썼다 → 512MB로 올림.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n init.sh`, CRLF 검사 | 통과, CRLF 없음 |
| 서버 `bash init.sh` (2회) | 2회째 "이미 있음 (.env)", 비밀번호 유지 |
| `docker compose ps` | 4개 실행, cAdvisor healthy, Grafana 재시작 0·OOM 없음 |
| `curl 127.0.0.1:9090/api/v1/targets` | prometheus·node·cadvisor 모두 `up` |
| Prometheus 질의 | CPU 사용률, 메모리 1.4GB 사용, 디스크 4%, CPU steal 0.5% |
| 네트워크 장치 | `ens5`(서버 실제 장치) 포함 — 서버 기준 수집 확인 |
| `container_memory_working_set_bytes` | backend·nginx·certbot·모니터링 4개 등 컨테이너별 값 |
| Grafana `/api/search` | "개발 서버" 폴더에 Node Exporter Full, Cadvisor exporter |
| 데이터 소스 health | `Successfully queried the Prometheus API` |
| 서버 `ss -ltn` | 3000·9090·9100·8081 모두 `127.0.0.1` |
| `.env` 권한 | `-rw-------` |
| 모니터링 4개 메모리 | 약 330MB (Grafana 231MB, cAdvisor 49MB, Prometheus 41MB, node-exporter 8MB) |
| 컨테이너별 CPU (안정 후) | 모두 2% 미만. 설치 직후 서버 CPU 43%는 Grafana 시작 순간이었다 |
| 이가은 PC에서 SSH 터널 → `http://localhost:3000` 로그인 | Cadvisor exporter·Node Exporter Full 모두 그래프 표시 (이가은 확인) |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `origin/develop`에서 분기.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - "접속·사용 방법 README·Notion에 기록": README 작성 완료, **Notion 게시는 이가은**.
- 남은 작업·위험:
  - 이가은 PC의 PowerShell `ssh`는 pem 파일 권한 때문에 터널을 열지 못했다. 이번에는 Git Bash로 터널을 열었다. README에 Git Bash·`icacls`·MobaXterm 방법을 적었다.
  - **백엔드 컨테이너 사용자 uid 999가 서버의 `gitlab-runner`(docker 그룹) uid와 겹친다.** 컨테이너가 뚫리면 서버에서 같은 사용자로 취급된다. Dockerfile의 `app` 사용자 uid를 쓰지 않는 큰 값(예: 10001)으로 고정하는 후속 작업을 권한다.
  - 서비스 지표(API 응답 시간·에러율)는 백엔드에 `micrometer-registry-prometheus`가 들어간 뒤 수집한다. 백엔드는 `oinkoink` 브리지 네트워크에 있고 Prometheus는 host 네트워크라, 그때 수집 방법(백엔드 지표 포트를 `127.0.0.1`에 열기 등)을 정한다.
  - 서버 파일은 수동 복사본이다(자동 배포 대상 아님).
- 전달 상태: 서버 반영 완료. 저장소는 미커밋·미push·MR 없음.
