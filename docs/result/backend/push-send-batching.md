# 예약 푸시 묶음 발송 결과

## 1. 머리말

- 브랜치는 `feat/push-send-batching`이다. 기준은 `develop`의 `78b66573`이다. [계획서](../../plan/backend/push-send-batching.md)
- 예약 푸시 워커가 회차당 최대 100건을 선점해 Expo에 묶음으로 보낸다. Expo 접수 티켓과 실패, 재시도는 기존과 같은 알림별 작업 행에 기록한다.

## 2. 구조

- [PushDeliveryWorker](../../../backend/src/main/java/com/oinkoink/domain/notification/delivery/application/PushDeliveryWorker.java)는 일정·설정·기기를 확인한 발송 후보를 모으고, 결과를 입력 순서대로 각 작업에 적용한다. 접수 결과 확인(receipt)은 건별로 최대 20건까지 처리한다. 준비된 발송이 있으면 receipt 조회 전에 먼저 보낸다.
- [PushDeliveryDao](../../../backend/src/main/java/com/oinkoink/domain/notification/delivery/infrastructure/PushDeliveryDao.java)는 기존 행 선점과 작업별 갱신을 사용한다. 워커에 선점 만료 시각을 제공하고 receipt 한도를 채운 회차에서는 발송 후보만 반환한다.
- [ExpoPushGateway](../../../backend/src/main/java/com/oinkoink/domain/notification/delivery/infrastructure/client/ExpoPushGateway.java)는 여러 메시지의 배열을 보내고 응답 티켓을 결과 목록으로 변환한다. 메시지 한 건과 receipt의 요청 형식은 기존 형식을 사용한다.

## 3. 코드

워커의 `ReadyDelivery`는 선점한 작업과 발송 직전에 확인한 기기를 함께 담는다. `PushGateway`는 발송 목록과 티켓 목록의 순서가 같다는 계약을 둔다. 길이가 다른 응답은 어떤 작업의 접수인지 확인할 수 없어 재시도 대상으로 둔다. 정상적인 티켓 배열에 개별 실패가 있으면 실패한 알림만 기존 정책을 적용한다.

묶음을 준비하는 동안 2초가 지나면 모아 둔 발송부터 보낸다. 발송 직전 HTTP 요청 상한보다 선점 유효 시간이 짧은 작업은 선점 만료 뒤 기존 복구 경로가 다시 가져간다. 발송 기한이 지난 작업은 실패로 기록한다. DB 상태 저장은 알림별로 진행하므로 한 작업의 기록 오류가 나머지 티켓 저장을 막지 않는다.

## 4. 검증 결과

### 발송 기준과 로컬 조건

동일한 합성 공고, 신청 기록, 회원·기기, PostgreSQL 18.6, 로컬 HTTP 대역을 사용했다. 기존 워커는 단건 HTTP 대역 클라이언트에 연결했고, 변경 워커는 구현한 Expo 클라이언트가 같은 대역으로 요청하도록 연결했다. 시간은 대기열 준비를 마친 뒤부터 마지막 작업의 접수 상태를 DB에 저장할 때까지다.

| 지표 | 기존 워커 | 변경 워커 |
| --- | ---: | ---: |
| 1,000건 발송 HTTP 요청 | 1,000회 | 10회 |
| 1,000건 처리 회차 | 50회 | 10회 |
| 1,000건 처리 시간 중앙값, 회차 사이 대기 제외, 각 3회 | 15.95초 | 10.08초 |
| 이전 행에 회차 사이 10초 간격을 더한 계산값 | 505.95초 | 100.08초 |
| 100건 처리 시간, 회차 사이 10초 간격 실제 적용, 각 1회 | 41.60초 | 0.98초 |

1,000건 혼합 시험에서 양쪽 모두 첫 발송을 960건 접수, 20건 무효 기기, 20건 일시 실패로 기록했다. 일시 실패 20건만 다시 보내 모두 접수됐으며, 재시도 HTTP 요청은 20회에서 1회로 줄었다. 1,000건 비교에서 두 워커를 같은 Gradle 실행 안에서 교차 실행하지는 않았다.

### 회귀 검사

| 실행 | 결과 |
| --- | --- |
| `gradlew.bat build --offline` | 전체 테스트 1,746건 실행. 재시도 시험 1건이 DB 시각과 Java 시각 차이로 실패했다. 그 외 실패·오류·건너뜀은 0건이었다. |
| `gradlew.bat checkstyleMain checkstyleTest test --tests '*PushDeliveryIntegrationTest' --tests '*ExpoPushGatewayTest' --offline` | 해당 시험의 재시도 시각을 워커와 같은 Java 시계 기준으로 바꾼 뒤 푸시 회귀 테스트 19건과 Checkstyle을 통과했다. |
| `gradlew.bat build -x test --offline` | 패키징과 Checkstyle을 포함한 빌드가 통과했다. |
| 변경 워커 재측정 | Java 워커와 Expo 클라이언트의 성능·실패 혼합 테스트 통과. |

## 5. 남은 것과 한계

- 개발·운영 Expo 및 실제 기기 도착은 측정하지 않았다. 요청 전체의 응답이 유실되면 어느 알림이 접수됐는지 알 수 없어 기존 정책대로 재시도하며, 이때 중복 전달 가능성이 있다.
- 테스트 시각 수정 뒤 전체 테스트를 한 명령으로 다시 실행하는 대신 변경된 테스트 묶음과 빌드를 각각 재검증했다.
- 변경은 로컬 작업 트리에 있다.
