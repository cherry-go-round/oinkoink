# S15P31A303-289 — 백엔드 서비스 지표 Prometheus 수집·Grafana 대시보드

## 1. 머리말

- 티켓: [S15P31A303-289](https://ssafy.atlassian.net/browse/S15P31A303-289)
- 브랜치: `feat/S15P31A303-289-backend-metrics`(origin/develop `37c3a3f`에서 분리)
- 계획서: [S15P31A303-289-backend-metrics.md](../../plan/infra/S15P31A303-289-backend-metrics.md)
- 한 줄 요약: 백엔드 actuator를 관리 포트 8090으로 옮기고 Prometheus 지표를 열었다. 개발 서버는 8090을 `127.0.0.1`에만 공개하고 Prometheus가 수집하며, Grafana 대시보드 "백엔드 API·JVM"에서 요청 수·p95·5xx 비율·JVM 힙·GC를 본다.

## 2. 구조

```
인터넷 ─▶ Nginx ─/api/─▶ backend:8080 (API만, actuator 없음)

서버 안 ─ Prometheus(host 네트워크) ─▶ 127.0.0.1:8090/actuator/prometheus ─▶ backend 관리 포트
                                                         └─ /actuator/health (배포 상태 확인)
```

| 파일 | 변경 |
| --- | --- |
| `backend/build.gradle` | `micrometer-registry-prometheus`(runtimeOnly) |
| `backend/src/main/resources/application.yml` | 관리 포트 8090, 노출 `health,prometheus`, `application=backend` 태그, `http.server.requests` histogram(5ms~10s) |
| `backend/Dockerfile` | `EXPOSE 8080 8090` |
| `infra/deploy/compose.yaml` | `127.0.0.1:8090:8090` 공개 |
| `infra/deploy/deploy-backend.sh` | 상태 확인을 `backend:8090` → 응답 없으면 `backend:8080` |
| `infra/deploy/README.md` | 상태 확인 주소·포트 설명 |
| `infra/monitoring/prometheus/prometheus.yml` | `backend` job |
| `infra/monitoring/grafana/backend/backend.json`(신규) | 직접 만든 대시보드 5개 패널 |
| `infra/monitoring/init.sh` | 위 JSON을 `grafana/dashboards/`로 복사 |
| `infra/monitoring/compose.yaml`·`.gitignore` | 주석 |
| `infra/monitoring/README.md` | 수집 경로, 대시보드 사용법, 서버 첫 반영 절차, 문제 해결 |
| `compose.yaml`(로컬)·`.env.example` | 로컬도 `127.0.0.1:8090` 공개(`BACKEND_MANAGEMENT_PORT`) |
| `README.md`·`backend/README.md` | 로컬 상태 확인 주소를 8090으로 |

## 3. 코드

- **관리 포트 분리(8090)**: actuator가 Nginx가 넘기는 8080에 아예 없게 해서 외부 차단을 Nginx 설정 한 겹에 맡기지 않는다. 백엔드(브리지 네트워크)와 Prometheus(host 네트워크) 사이는 기존 수집 대상과 같은 `127.0.0.1` 포트 공개 방식으로 잇는다.
- **상태 확인 8090 → 8080**: 이 변경의 첫 배포가 실패해 이전 이미지(actuator가 8080)로 되돌릴 때, 8090만 보면 정상인 이전 버전을 비정상으로 오판한다. 8090이 응답하지 않을 때만 8080을 본다.
- **histogram 범위 5ms~10s**: p95 계산에 필요한 구간만 센다. 로컬 확인에서 시계열 하나당 bucket 약 50개.
- **대시보드 직접 작성**: 완료 기준 지표(요청 수·응답 시간·5xx·JVM 메모리)에 GC를 더한 5개 패널만 둔다. `/actuator/*` 요청은 뺀다. 5xx 비율은 에러가 없을 때 빈 값 대신 0이 나오게 `or vector(0)`을 붙였다. JVM 힙은 GC 종류(G1/Serial)에 따라 `max`가 -1인 영역이 있어 `used`와 `committed` 합계로 그린다.
- **대시보드 위치**: `grafana/dashboards/`는 공개 대시보드를 내려받는 `.gitignore` 폴더라, 저장소 JSON은 `grafana/backend/`에 두고 `init.sh`가 복사한다. 기존 provisioning 설정은 바꾸지 않았다.
- **로컬 compose도 8090 공개**: 루트 README·backend/README가 `localhost:8080/actuator/health`를 안내하고 있어서 함께 바꿨다(계획서에 반영).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/: ./gradlew check` | 성공(테스트·checkstyle) |
| `./gradlew bootTestRun` 후 `curl localhost:8090/actuator/health` | `{"status":"UP"}` |
| `curl localhost:8080/actuator/health`, `/actuator/prometheus` | 둘 다 404(앱 포트에 actuator 없음) |
| `curl localhost:8090/actuator/env` | 404(health·prometheus 외 닫힘) |
| `curl localhost:8090/actuator/prometheus` | `http_server_requests_seconds_{count,bucket}`(`application="backend"`, `uri`는 경로 변수 형태), `jvm_memory_used_bytes`, `jvm_gc_pause_seconds_sum` 출력 |
| 임시 Prometheus(v3.15.1)·Grafana(13.2.4) 컨테이너, 대상 `host.docker.internal:8090` | Targets `up`, 저장소 provisioning으로 대시보드 "백엔드 API·JVM" 5개 패널 등록 |
| 대시보드 5개 쿼리를 Grafana 데이터 소스로 실행 | 모두 `success`. 요청 수 6.6 req/s, p95 4.8ms, 힙 사용 48MB/할당 142MB, GC 0 |
| 테스트 DB(Testcontainers)를 멈춰 판정 API 500 발생 | `outcome="SERVER_ERROR",status="500"` 집계, 5xx 비율 쿼리 0.0038(그 전 에러 없을 때 0) |
| `promtool check config infra/monitoring/prometheus/prometheus.yml` | SUCCESS |
| `bash -n` deploy-backend.sh, init.sh | 성공 |
| `docker compose config`(deploy·monitoring·로컬) | 성공, 로컬은 `127.0.0.1:8090` 매핑 확인 |
| 대시보드 JSON 파싱(node) | 성공 |

- 생략·실행 불가 항목과 이유
  - 개발 서버 확인(배포 성공, `127.0.0.1:8090` 응답, 외부 `https://oinkoink.kr/actuator/prometheus`·`/api/actuator/prometheus` 차단, Prometheus Targets UP, 서버 Grafana 화면): 머지·배포 후에만 가능하다. 절차는 infra/monitoring/README.md "백엔드 수집 처음 반영".
  - 서버 8090 포트 사용 여부: 서버 접근이 필요해 확인하지 못했다(`sudo ss -ltnp | grep ':8090 '`).
  - `deploy-backend.sh` 실제 실행·되돌리기 경로: 서버 전용 스크립트라 문법 검사만 했다.
  - Grafana 화면 확인은 브라우저가 아니라 API(대시보드 등록·쿼리 결과)로 했다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `git fetch origin` 후 origin/develop `37c3a3f`에서 분리. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - Prometheus Targets backend UP, Grafana 확인, 외부 차단: 로컬에서는 확인했고 **개발 서버에서는 머지·배포 후 확인 필요**
  - BE 담당 승인: 백엔드 의존성·설정 변경이라 MR에서 승인 필요
- 남은 작업·위험
  - 모니터링 설정은 자동 배포되지 않는다. 머지 후 사람이 서버의 `/opt/oinkoink/monitoring`에 `prometheus.yml`·`grafana/backend/backend.json`·`init.sh`를 반영하고 `bash init.sh`, `docker compose restart prometheus`를 해야 한다.
  - 지표 수집 요청(`/actuator/prometheus`)도 관리 포트의 `http_server_requests`에 잡힌다. 대시보드에서는 `uri!~"/actuator.*"`로 뺐다.
  - Prometheus는 새로 생긴 시계열의 첫 값을 증가로 보지 않는다. 서버 시작 후 처음 나는 5xx 몇 건은 비율에 늦게 반영될 수 있다.
- 전달 상태: 로컬 커밋 4개(백엔드·배포·모니터링·문서). 미push·MR 없음·미머지.
