# S15P31A303-289 — 백엔드 서비스 지표 Prometheus 수집·Grafana 대시보드

## 티켓·완료 기준

- 티켓: [S15P31A303-289](https://ssafy.atlassian.net/browse/S15P31A303-289)
- 브랜치: `feat/S15P31A303-289-backend-metrics`(origin/develop에서 새로 만듦)
- 완료 기준:
  - [ ] 백엔드 `/actuator/prometheus`가 서버 안에서만 열리고 외부(https://oinkoink.kr)에서는 막힘
  - [ ] Prometheus Targets에서 backend 수집 상태 UP
  - [ ] Grafana에서 API 요청 수·응답 시간·에러(5xx)율·JVM 메모리 확인
  - [ ] infra/monitoring/README.md에 수집 구성·대시보드 사용법 기록
  - [ ] 백엔드 의존성·설정 변경에 BE 담당 승인

크기: 보통. 백엔드 의존성·설정, 배포 compose·헬스체크, 모니터링 설정을 함께 바꾼다. 배포 동작과 백엔드 공용 설정에 영향이 있어 작은 작업이 아니다.

## 왜 필요한가

- 지금 Grafana는 서버·컨테이너 자원(-130)만 보여 준다. API가 느린지, 5xx가 나는지, JVM 힙이 차는지는 로그를 뒤져야 안다.
- 부하 시험·시연 전에 "어느 API가 느린지"를 그래프로 확인할 수 있어야 한다.

## 결정(제안)

1. **수집 경로: 관리 포트 분리 + 서버 로컬에만 공개**
   - 백엔드의 actuator를 앱 포트(8080)와 다른 **관리 포트 8090**으로 옮긴다(`management.server.port: 8090`).
   - 배포 compose에서 `127.0.0.1:8090:8090`만 공개한다. host 네트워크의 Prometheus가 `127.0.0.1:8090/actuator/prometheus`를 수집한다(다른 수집 대상과 같은 방식).
   - 외부 차단은 두 겹이 된다: ① Nginx는 `/api/`만 `backend:8080`으로 넘기고, ② actuator는 8080에 아예 없다. Nginx 설정을 실수로 넓혀도 지표가 새지 않는다.
   - 대안과 버리는 이유
     - Prometheus를 `oinkoink` 네트워크에 붙이기: host 네트워크를 버려야 해서 기존 127.0.0.1 대상(node-exporter·cAdvisor)을 모두 바꿔야 한다.
     - 앱 포트 8080을 `127.0.0.1`에 공개하고 그대로 수집: 파일은 가장 적게 바뀌지만 지표가 Nginx가 넘기는 포트에 같이 있어 차단이 Nginx 설정 한 겹에 달린다.
2. **헬스체크 주소 변경**: 관리 포트로 옮기면 `/actuator/health`도 8090으로 간다. 배포 스크립트의 상태 확인을 `http://backend:8090/actuator/health`로 바꾼다. 로컬 compose도 8090을 `127.0.0.1`에 공개하고 로컬 실행 안내(루트 README·backend/README)의 상태 확인 주소를 바꾼다(구현 중 확인: 두 README가 `localhost:8080/actuator/health`를 안내하고 있었다).
   - 이 변경의 첫 배포가 실패해 이전 이미지(health가 8080)로 되돌릴 때 상태 확인이 오판하지 않도록, 상태 확인은 8090을 먼저 보고 응답이 없으면 8080을 본다.
3. **노출 엔드포인트**: `health`, `prometheus`만. 그 외(`env`, `beans` 등)는 계속 닫는다.
4. **응답 시간 분위수**: `http.server.requests`에 histogram을 켜서 Grafana에서 p95·p99를 계산한다. 지표 수가 늘어나는 만큼 버킷 범위를 `minimum-expected-value`·`maximum-expected-value`로 좁힌다.
5. **대시보드: 직접 만든 작은 JSON 1개를 저장소에 둔다**(`infra/monitoring/grafana/backend/backend.json`)
   - 패널: 초당 요청 수(URI별), 응답 시간 p95, 5xx 비율, JVM 힙 사용량, GC 시간.
   - 공개 대시보드(grafana.com 4701 JVM, 19004 Spring Boot 3.x)는 패널이 많고 Spring Boot 4 지표 이름과 맞는지 매번 확인해야 한다. 완료 기준 4개 지표만 정확히 보이게 직접 만든다.
   - 지금 `grafana/dashboards/`는 init.sh가 내려받는 공개 JSON 폴더라 `.gitignore` 대상이다. 저장소 JSON은 별도 폴더에 두고 `init.sh`가 같은 폴더로 복사한다.

## 할 일 — 파일 단위

- `backend/build.gradle`: `runtimeOnly 'io.micrometer:micrometer-registry-prometheus'` 추가(버전은 Spring Boot 관리)
- `backend/src/main/resources/application.yml`: `management.server.port: 8090`, 노출 `health,prometheus`, `http.server.requests` histogram·범위, 공통 태그 `application: backend`
- `backend/src/test/resources/application-test.yml`: 테스트에서 관리 포트가 고정 포트를 잡지 않게 필요하면 조정(구현 때 확인)
- `backend/Dockerfile`: `EXPOSE 8080 8090`
- `compose.yaml`(로컬)·`.env.example`: `127.0.0.1:${BACKEND_MANAGEMENT_PORT:-8090}:8090`
- `README.md`·`backend/README.md`: 로컬 상태 확인 주소를 8090으로
- `infra/deploy/compose.yaml`: `ports: ["127.0.0.1:8090:8090"]` 추가, "포트를 열지 않는다" 주석 갱신
- `infra/deploy/deploy-backend.sh`: 상태 확인 주소를 `backend:8090`으로
- `infra/deploy/README.md`: 상태 확인 주소 2곳 갱신
- `infra/monitoring/prometheus/prometheus.yml`: `backend` job(`127.0.0.1:8090`, `metrics_path: /actuator/prometheus`)
- `infra/monitoring/grafana/backend/backend.json`(신규): 위 5개 패널, 데이터 소스 uid `prometheus`
- `infra/monitoring/init.sh`: 저장소 대시보드 JSON을 `grafana/dashboards/`로 복사하는 단계 추가
- `infra/monitoring/compose.yaml`: 머리 주석에 backend 수집 대상 추가
- `infra/monitoring/README.md`: 구성 그림·표에 backend 추가, 대시보드 사용법, 운영 명령(대상 UP 확인), 문제 해결, "다음 단계"의 서비스 지표 줄 정리

## 검증 — 단계 → 확인 방법

- 백엔드 검사 → `backend`에서 `./gradlew check`(테스트 + checkstyle)
- 로컬 지표 확인 → `./gradlew bootTestRun` 후 `curl localhost:8090/actuator/prometheus`에 `http_server_requests_seconds_bucket`·`jvm_memory_used_bytes` 존재, `curl localhost:8080/actuator/health`는 404
- 로컬 수집·대시보드 → Docker Desktop에서 Prometheus·Grafana를 띄워(host 네트워크 대신 임시로 `host.docker.internal:8090` 대상) Targets UP, 대시보드 5개 패널에 값 표시. 몇 번 API를 호출하고 일부러 5xx를 만들어 5xx 패널 확인
- 스크립트·설정 문법 → `bash -n`, `docker compose -f infra/deploy/compose.yaml config -q`, `docker compose -f infra/monitoring/compose.yaml config -q`, `promtool check config`(prom/prometheus 이미지)
- 서버(머지·배포 후, 사람이 확인) → `deploy-backend` 성공, `curl 127.0.0.1:8090/actuator/prometheus` 응답, `https://oinkoink.kr/actuator/prometheus`·`/api/actuator/prometheus`가 지표를 주지 않음, Prometheus Targets backend UP, `docker compose restart prometheus` 후 대시보드 확인

## 하지 않을 것

- Grafana 알림 규칙. README "다음 단계"에 남긴다.
- AI(판정 API) 지표 수집. 별도 티켓.
- 비즈니스 지표(공고 판정 수 등) 커스텀 meter. 기본 HTTP·JVM 지표만.
- 모니터링 설정 자동 배포. 서버 반영은 지금처럼 사람이 한다(`prometheus.yml` 복사 → restart, `init.sh` 재실행).

## 열린 질문

- 결정됨(2026-10-30 사용자 확인): 관리 포트 8090 분리, 직접 만든 대시보드 JSON.
- 서버 호스트에서 8090 포트를 이미 쓰는 프로세스가 없는지 머지 전에 `sudo ss -ltnp | grep ':8090 '`로 확인 필요(저장소 설정상 사용처 없음).
