# S15P31A303-390 — 공고 수집 배치 스케줄러와 트리거 호출 구현

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-390
- 브랜치: `feat/S15P31A303-390-batch-scheduler`
- 계획서: [S15P31A303-390-batch-scheduler.md](../../plan/backend/S15P31A303-390-batch-scheduler.md)
- 한 줄 요약: 매일 05:00 KST에 배치 트리거를 부르는 스케줄러를 만들었다. 기본은 꺼져 있고 이 티켓에서 켜지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `domain/notice/application/NoticeBatchScheduler.java` | 정한 시각에 `DAILY:YYYY-MM-DD`로 요청하고 결과를 로그로 남긴다 |
| `domain/notice/infrastructure/NoticeBatchClient.java` | `POST /internal/batches`, 응답 분류, 재시도 |
| `domain/notice/infrastructure/config/NoticeBatchSchedulerConfig.java` | `enabled=true`일 때만 등록 |
| `domain/notice/infrastructure/config/NoticeBatchProperties.java` | `oinkoink.notice-batch.*` |
| `resources/application.yml` | 기본값 |
| `domain/notice/README.md`, `ai/.../worker/README.md`, `infra/deploy/README.md` | 클래스 목록, 시각, 켜는 방법 |

## 3. 코드

- **꺼짐:** `@ConditionalOnProperty`로 켰을 때만 스케줄러·클라이언트·`@EnableScheduling`이 뜬다. env `NOTICE_BATCH_SCHEDULER_ENABLED`.
- **시각:** 기본 `0 0 5 * * *`, 서울 시각. env `NOTICE_BATCH_SCHEDULER_CRON`. README 임시안 19:00을 재현님 결정으로 바꿨다.
- **응답:** 202·200 정상, 409 건너뛰고 경고, 503·연결 실패·응답 시간 초과는 5초 간격으로 최대 3번, 그 밖의 응답은 재시도 없이 오류 로그. 재시도해도 같은 `slot_key`라 중복 실행되지 않는다.
- **07:00 호출은 뺐다:** `run_batch`가 `kind`를 쓰지 않아 `NEAR_DEADLINE`도 같은 수집을 한다. 임박 공고를 먼저 처리하지 않으므로 크레딧만 더 쓴다.
- **주소:** `JUDGMENT_API_BASE_URL`을 함께 쓴다. 개발 서버에는 S15P31A303-397로 들어갔다.

### 가독성 검토

- `Attempt(result, retryable)`로 "결과"와 "다시 보낼지"를 한 값으로 묶어 `triggerDailyBatch`의 반복을 짧게 했다. 파일 안의 private record 하나가 늘어난다.
- `TriggerResult` enum을 써서 스케줄러의 `switch`가 경우를 빠뜨리면 컴파일에서 드러나게 했다.
- 남은 한계: 응답 코드를 `classify`에 숫자로 쓴다. 다른 곳에서 쓰지 않아 상수를 만들지 않았다.

## 4. 검증 결과

GMS와 Upstage를 부르지 않았다. 크레딧을 쓰지 않았다. 스케줄러를 켜지 않았고 서버를 바꾸지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build`(checkstyle·NullAway·테스트, JDK 21로 Gradle 실행) | 성공. 테스트 389개, 실패 0 |
| `NoticeBatchClientTest`(가짜 ai-api) | 11개 통과. 경로·본문, 202·200·409·400·422·500 재시도 없음, 503 3번, 재시도 뒤 성공, 시간 초과, 연결 실패 |
| `NoticeBatchSchedulerTest` | 6개 통과. UTC 11/3 20:00 → `DAILY:2026-11-04`, 결과별 예외 없음, cron·zone |
| `NoticeBatchSchedulerConfigTest`(실제 `application.yml`) | 2개 통과. 기본 꺼짐, 켜면 등록, 기본 cron `0 0 5 * * *` |

- 생략·실행 불가 항목과 이유: 개발 서버 호출을 하지 않았다. backend 이미지에 `curl`·`wget`이 없어 컨테이너 안에서 바로 부를 수 없다. 주소는 S15P31A303-397로 배포되어 값을 확인했다. 머지 뒤 같은 네트워크 임시 컨테이너에서 `MANUAL:341-1`로 200을 보고, 실제 backend 호출은 처음 켠 날 로그로 본다. 409는 실제 배치가 도는 동안만 볼 수 있어 테스트로만 확인했다. 스케줄러가 실제 시각에 도는 것은 보지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`e629ef5`) 위로 rebase하고 `./gradlew build`를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 개발 서버 200 확인, 실제 409 확인, 리뷰와 머지.
- 남은 작업·위험:
  - **켜기 전 조건:** 운영 상한 env 반영, S15P31A303-396 확인. 켜는 방법은 `infra/deploy/README.md`에 있다.
  - **실패 알림 없음:** 새벽에 실패해도 로그에만 남는다. 켠 뒤 며칠은 아침에 `batch_job`과 실제 차감액을 본다.
  - **놓친 시각:** 5시에 backend가 내려가 있으면 그날은 건너뛴다. 다음 날 14일 목록에서 다시 만난다.
  - **ai-api DB 연결:** `connect_timeout`이 없어 DB 장애 때 응답이 늦을 수 있다. 응답 시간 초과로 처리되어 재시도한 뒤 실패로 남는다.
- 전달 상태: push 후 MR 생성 전이다.
