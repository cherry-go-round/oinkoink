# 모니터링 (Prometheus · Grafana)

> AWS EC2 개발 서버는 운영을 종료했다. 아래 Prometheus·Grafana 설정과 SSH 접속 예시는 당시 모니터링 구성 기록이다.

개발 서버와 컨테이너의 CPU·메모리·디스크·네트워크, 백엔드의 API 요청 수·응답 시간·에러·JVM 상태를 15초마다 수집해 15일 동안 보관하고 그래프로 본다.

```
📊 Grafana (127.0.0.1:3000)        ← SSH 터널로 접속
   ↑
🗄 Prometheus (127.0.0.1:9090)     ← 15초마다 수집, 15일·5GB까지 보관
   ↑
   ├─ node-exporter (127.0.0.1:9100)  서버 전체
   ├─ cAdvisor (127.0.0.1:8081)       컨테이너별
   └─ backend (127.0.0.1:8090)        API·JVM (/actuator/prometheus)
```

**전부 서버 안(`127.0.0.1`)에서만 열려 있다.** 인터넷에서는 접속할 수 없고 SSH 터널로만 본다.

## 구성

| 파일 | 역할 |
| --- | --- |
| `compose.yaml` | 컨테이너 4개. host 네트워크·`127.0.0.1` 바인딩, 메모리 제한 |
| `prometheus/prometheus.yml` | 수집 대상 4개 |
| `grafana/provisioning/` | Prometheus 데이터 소스·대시보드 폴더 자동 등록 |
| `grafana/backend/backend.json` | 직접 만든 백엔드 대시보드 (`init.sh`가 `grafana/dashboards/`로 복사) |
| `init.sh` | 처음 설치 (비밀번호 생성, 대시보드 준비, 실행) |

| 대시보드 | 출처 | 볼 수 있는 것 |
| --- | --- | --- |
| Node Exporter Full | grafana.com 1860 | 서버 전체 CPU·메모리·디스크·네트워크 |
| Cadvisor exporter | grafana.com 14282 | 컨테이너(compose 서비스)별 CPU·메모리·네트워크 |
| 백엔드 API·JVM | 저장소 `grafana/backend/backend.json` | API별 초당 요청 수·응답 시간 p95, 5xx 비율, JVM 힙, GC |

공개 대시보드 JSON은 저장소에 넣지 않고 `init.sh`가 설치할 때 내려받는다. 백엔드 대시보드는 직접 만든 것이라 저장소에 둔다.

### 백엔드 지표 수집 경로

백엔드는 `oinkoink` 브리지 네트워크에, Prometheus는 host 네트워크에 있다. 그래서 백엔드가 관리 포트를 서버 안에만 열고 Prometheus가 거기서 가져간다.

- 백엔드의 actuator(`/actuator/health`, `/actuator/prometheus`)는 API 포트 8080이 아니라 **관리 포트 8090**에만 있다 (`backend/src/main/resources/application.yml`의 `management.server.port`).
- `infra/deploy/compose.yaml`이 8090을 `127.0.0.1:8090`에만 연다. 외부에서는 접속할 수 없다.
- Nginx는 `/api/`만 `backend:8080`으로 넘긴다. actuator는 8080에 아예 없어서 Nginx 설정을 바꿔도 지표가 외부로 나가지 않는다.

## 처음 설치 (서버)

```bash
cd /opt/oinkoink/monitoring
bash init.sh
```

- Grafana 관리자 비밀번호를 무작위로 만들어 `.env`(권한 600)에 저장한다. 화면에는 출력하지 않는다.
- 여러 번 실행해도 된다. 비밀번호는 바뀌지 않는다.

## 접속 (내 PC)

### 1. 비밀번호 확인 (서버, 처음 한 번)

```bash
cat /opt/oinkoink/monitoring/.env
```

`GRAFANA_ADMIN_PASSWORD=` 뒤가 비밀번호다. 아이디는 `admin`. 비밀번호를 채팅·Notion·Git에 올리지 않는다.

### 2. SSH 터널 열기

**PowerShell** (창을 열어 둔 동안만 터널이 유지된다)

```powershell
ssh -i "pem파일경로" -N -L 3000:127.0.0.1:3000 ubuntu@k15a303.p.ssafy.io
```

**MobaXterm**: 상단 `Tunneling` → `New SSH tunnel`
- Local port forwarding, `My computer` 포트 `3000`
- `SSH server` `k15a303.p.ssafy.io`, 사용자 `ubuntu`, 포트 `22`, 열쇠 아이콘에서 pem 선택
- `Remote server` `127.0.0.1`, 포트 `3000`
- 저장 후 ▶ 시작

### 3. 브라우저

`http://localhost:3000` → `admin` / 비밀번호 → 왼쪽 메뉴 `Dashboards` → `개발 서버` 폴더

## 무엇을 보나

| 지표 | 대시보드 위치 | 의미 |
| --- | --- | --- |
| CPU 사용률 | Node Exporter Full → Quick CPU / Mem / Disk | 서버 전체 CPU. 부하 시험 때 가장 먼저 본다 |
| **CPU steal** | Node Exporter Full → CPU Basic의 `Steal` | t3(버스트형) 서버의 CPU 크레딧이 바닥나면 올라간다. 크레딧 잔량은 AWS 콘솔에서만 보이므로 이걸로 간접 확인한다 |
| 메모리 | Quick CPU / Mem / Disk → RAM Used | 서버에 스왑이 없어 꽉 차면 프로세스가 강제 종료된다 |
| 디스크 | Root FS Used | 이미지·로그가 쌓이는지 |
| 네트워크 | Network Traffic → `ens5` | 서버의 실제 네트워크 장치. `docker0`·`veth*`는 컨테이너 내부 통신 |
| 컨테이너별 CPU·메모리 | Cadvisor exporter | backend·nginx·grafana 등 어느 컨테이너가 자원을 쓰는지 |
| API별 초당 요청 수 | 백엔드 API·JVM → 초당 요청 수 | 어느 API에 요청이 몰리는지. `uri`는 `/api/notices/{id}`처럼 경로 변수 자리로 묶인다 |
| 응답 시간 p95 | 백엔드 API·JVM → 응답 시간 p95 | 요청 100개 중 95개가 끝난 시간. 부하 시험 때 느린 API를 찾는다 |
| 5xx 비율 | 백엔드 API·JVM → 5xx 에러 비율 | 서버 에러 비율. 요청이 없으면 비어 있다. 원인은 `docker logs oinkoink-backend`로 |
| JVM 힙·GC | 백엔드 API·JVM → JVM 힙 메모리, GC 멈춤 시간 | 힙 사용이 할당량에 붙어 내려오지 않고 GC 시간이 늘면 메모리 부족. 컨테이너 제한 1GB, 힙 상한은 그 75% |

`/actuator/*`(지표 수집 요청 자체)는 대시보드에서 뺐다.

## 운영 명령 (서버)

```bash
cd /opt/oinkoink/monitoring
docker compose ps                                          # 상태
docker compose logs --tail 50 grafana                      # 로그
curl -s 127.0.0.1:9090/api/v1/targets | grep -o '"health":"[a-z]*"'   # 수집 대상 상태 (모두 up)
docker compose restart prometheus                          # prometheus.yml을 바꾼 뒤
curl -s 127.0.0.1:8090/actuator/prometheus | head          # 백엔드 지표가 나오는지
```

### 백엔드 수집 처음 반영 (S15P31A303-289 머지 후 1회)

모니터링 설정은 자동 배포되지 않는다. 백엔드가 8090을 연 버전으로 배포된 뒤 서버에서 한다.

```bash
sudo ss -ltnp | grep ':8090 '                  # 머지 전: 비어 있어야 함 (다른 프로그램이 8090을 쓰지 않음)
```

1. 내 PC(PowerShell, 저장소 루트)에서 바뀐 파일을 서버 `/tmp`로 보낸다. pem 권한 오류가 나면 아래 "문제 해결" 참고

   ```powershell
   scp -i "pem파일경로" infra/monitoring/prometheus/prometheus.yml infra/monitoring/grafana/backend/backend.json infra/monitoring/init.sh ubuntu@k15a303.p.ssafy.io:/tmp/
   ```

2. 서버에서 제자리로 옮기고 반영한다. **`sudo` 없이** 한다. 이 폴더는 `ubuntu` 소유라 sudo가 필요 없고, sudo로 만들면 root 소유가 되어 `init.sh`의 권한 설정(`chmod`)이 실패한다

   ```bash
   cd /opt/oinkoink/monitoring
   mkdir -p grafana/backend
   cp /tmp/prometheus.yml prometheus/prometheus.yml
   cp /tmp/backend.json grafana/backend/backend.json
   cp /tmp/init.sh init.sh
   bash init.sh                                    # 백엔드 대시보드 복사 (비밀번호는 그대로). 끝에 "완료!"가 나와야 한다
   docker compose restart prometheus
   curl -s 127.0.0.1:9090/api/v1/query --data-urlencode 'query=up{job="backend"}'   # 끝의 값이 "1"이면 수집 성공 ("0"이면 실패)
   ```

외부 차단 확인 (내 PC): `https://oinkoink.kr/actuator/prometheus`, `https://oinkoink.kr/api/actuator/prometheus` 모두 지표가 나오지 않아야 한다.

## 문제 해결

| 증상 | 원인·확인 |
| --- | --- |
| `localhost:3000`이 안 열림 | SSH 터널이 열려 있는지. PowerShell 창을 닫으면 터널도 끊긴다 |
| 대시보드가 비어 있음 | `curl 127.0.0.1:9090/api/v1/targets`에서 대상이 `up`인지. 시간 범위를 `Last 15 minutes`로 |
| 대시보드 폴더가 없음 | `docker compose logs grafana`에 `Failed to provision dashboard`가 있으면 `grafana/dashboards` 권한 확인 후 `bash init.sh` 다시 실행 |
| Grafana가 재시작을 반복 | 메모리 제한(512MB) 확인: `docker stats --no-stream oinkoink-grafana` |
| `init.sh`가 `chmod: ... Operation not permitted`로 멈춤 | sudo로 복사해 파일이 root 소유가 됐다. `sudo chown -R $(stat -c '%U:%G' grafana) grafana` 후 `bash init.sh` 다시 실행 |
| `scp`·`ssh`가 `UNPROTECTED PRIVATE KEY FILE` | Windows에서 pem을 다른 사용자도 읽을 수 있다. `icacls "pem파일경로" /inheritance:r` → `icacls "pem파일경로" /grant:r "$($env:USERNAME):(R)"` |
| backend 대상이 `down` | `curl 127.0.0.1:8090/actuator/health`가 응답하는지. 안 되면 `docker port oinkoink-backend`에 `8090/tcp -> 127.0.0.1:8090`이 있는지(백엔드가 이 변경 이후 버전으로 배포됐는지) |
| 백엔드 대시보드에 응답 시간만 비어 있음 | 요청이 5분 넘게 없으면 p95를 계산할 수 없다. API를 몇 번 호출한 뒤 다시 본다 |

## 다음 단계

- 알림: 필요하면 Grafana 알림으로 추가.
- AI(판정 API) 지표 수집.
