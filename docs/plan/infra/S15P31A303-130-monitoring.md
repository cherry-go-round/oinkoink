# S15P31A303-130 — 모니터링 구성 (Prometheus·Grafana) — 서버·컨테이너 지표

## 티켓·완료 기준

- 티켓: [S15P31A303-130](https://ssafy.atlassian.net/browse/S15P31A303-130)
- 브랜치: `chore/S15P31A303-130-monitoring`
- 완료 기준:
  - [ ] Prometheus·Grafana·node-exporter·cAdvisor 컨테이너 실행
  - [ ] 서버 지표(CPU·메모리·디스크·네트워크)와 컨테이너별 지표 수집
  - [ ] Grafana 대시보드 구성
  - [ ] Grafana 접속은 외부에 공개하지 않음 (SSH 터널)
  - [ ] 접속·사용 방법 README·Notion에 기록

크기: 보통. 개발 서버에 컨테이너 4개를 추가하지만 서비스 경로(Nginx·백엔드)는 건드리지 않는다.

## 왜 필요한가

용량 산정 문서 6장은 부하 시험 때 CPU·메모리·디스크·네트워크와 프로세스별 사용량을 기록하라고 한다. 지금은 서버 상태를 보려면 SSH로 들어가 명령을 쳐야 하고 과거 기록도 없다. 서버(t3, 버스트형 CPU) 하나에 Nginx·백엔드·CI Runner가 같이 돌아서, 어느 컨테이너가 자원을 쓰는지 시간대별로 봐야 병목을 찾을 수 있다.

범위: 1단계(서버·컨테이너 지표)만. API 응답 시간·에러율 같은 서비스 지표는 백엔드에 Prometheus용 의존성(`micrometer-registry-prometheus`)이 들어간 뒤 별도로 한다.

## 할 일 — 파일 단위

모두 `infra/monitoring/` 아래. 서버 위치는 `/opt/oinkoink/monitoring`.

- `compose.yaml`
  - `node-exporter`(`prom/node-exporter:v1.12.1`): 서버 전체 지표. **host 네트워크**로 띄운다 — 컨테이너 네트워크에서는 서버가 아니라 컨테이너 자신의 네트워크 사용량만 보이기 때문이다. `127.0.0.1:9100`에서만 응답.
  - `cadvisor`(`gcr.io/cadvisor/cadvisor:v0.60.6`): 컨테이너별 지표. `127.0.0.1:8081`. Docker 컨테이너만 수집하고 수집 주기를 15초로 늦춰 cAdvisor 자체의 CPU 사용을 줄인다.
  - `prometheus`(`prom/prometheus:v3.15.1`): 15초마다 수집, **보관 15일·최대 5GB**(디스크 보호). host 네트워크, `127.0.0.1:9090`.
  - `grafana`(`grafana/grafana:13.2.4`): host 네트워크, `127.0.0.1:3000`. 관리자 비밀번호는 서버 `.env`에서 읽는다.
  - 전부 `127.0.0.1`에만 열어 **외부 공개 포트가 늘지 않는다**(UFW·Docker 설정 변경 없음). 접속은 SSH 터널.
  - 메모리 제한: Prometheus 512MB, Grafana 256MB, cAdvisor 256MB, node-exporter 64MB. `TZ=Asia/Seoul`.
- `prometheus/prometheus.yml`: 수집 대상 3개(prometheus 자신, node-exporter, cAdvisor).
- `grafana/provisioning/datasources/prometheus.yml`: Prometheus 데이터 소스를 자동 등록(UI에서 손으로 연결하지 않게).
- `grafana/provisioning/dashboards/dashboards.yml`: 대시보드 폴더를 자동으로 읽게 한다.
- `init.sh`: 서버에서 처음 한 번 실행.
  - `.env`가 없으면 Grafana 관리자 비밀번호를 **무작위로 길게 생성**해 저장(권한 600). 화면·로그에 출력하지 않는다.
  - 공개 대시보드 2개를 grafana.com에서 내려받아 데이터 소스를 연결해 둔다: **Node Exporter Full**(ID 1860), cAdvisor용 대시보드. 외부 대시보드 JSON은 저장소에 넣지 않고 설치할 때 받는다.
- `.gitignore`: 내려받은 대시보드 폴더 제외.
- `README.md`: 구성, 설치, **SSH 터널로 접속하는 방법(MobaXterm·PowerShell)**, 볼 지표와 의미(CPU steal 포함), 비밀번호 확인 방법, 문제 해결.

## 검증 — 단계 → 확인 방법

- 실행 → 서버 `docker compose ps`에서 4개 모두 실행 중.
- 수집 → `curl 127.0.0.1:9090/api/v1/targets`에서 대상 3개 모두 `up`.
- 서버 지표 → Prometheus 질의로 CPU·메모리·디스크·네트워크 값이 나온다(`node_cpu_seconds_total` 등). 네트워크가 컨테이너가 아니라 서버 인터페이스(`ens5`) 기준인지.
- 컨테이너 지표 → `container_memory_usage_bytes`에 `oinkoink-backend`·`oinkoink-nginx` 등이 보인다.
- 비공개 → 서버 `ss -ltn`에서 9090·9100·8081·3000이 `127.0.0.1`에만 열려 있음. 내 PC에서 `oinkoink.kr:3000` 직접 접속 불가.
- 접속 → 이가은 PC에서 SSH 터널로 `http://localhost:3000` 접속, 로그인, 대시보드 2개에 그래프가 나옴.
- 비밀번호 → `.env` 권한 600, 저장소·로그에 비밀번호 없음.
- 부담 → 4개 컨테이너 합계 메모리 사용량 확인.

## 하지 않을 것

- 서비스 지표(API 응답 시간·에러율·초당 요청): 백엔드 의존성 추가 후 별도 티켓.
- 알림(메신저·메일): 이후 필요하면 Grafana 알림으로 추가.
- Nginx 지표·PostgreSQL 지표: Nginx는 상태 모듈 설정, DB는 서버 DB가 생긴 뒤.
- Grafana 외부 공개(도메인·HTTPS): 내부 정보라 SSH 터널만 쓴다.
- CPU 크레딧 잔량 직접 수집: AWS 콘솔(SSAFY 계정) 지표라 서버 안에서 볼 수 없다. CPU steal 시간으로 간접 확인한다.
- 자동 배포: 모니터링 설정은 자주 바뀌지 않아 Nginx처럼 서버에 직접 반영한다.

## 열린 질문

1. **cAdvisor 대시보드 선택**: 공개 대시보드 중 cAdvisor 지표에 맞는 것을 설치 때 확인해 고른다. 마음에 안 들면 바꿀 수 있다.
2. **보관 기간 15일**: 부하 시험 기록을 오래 남기려면 늘릴 수 있다(디스크 여유 300GB). 괜찮은지?
