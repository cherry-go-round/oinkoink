# S15P31A303-390 — 공고 수집 배치 스케줄러와 트리거 호출 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-390
- 브랜치: `feat/S15P31A303-390-batch-scheduler`
- 완료 기준:
  - [ ] 스케줄러 설정 기본값이 꺼짐이고, 꺼져 있으면 트리거를 부르지 않는다(테스트)
  - [ ] 매일 05:00 KST에 kind DAILY, slot_key DAILY:YYYY-MM-DD로 POST http://ai-api:8000/internal/batches를 부른다. 시각은 설정으로 바꿀 수 있다
  - [ ] 응답 처리: 202·200은 정상 종료, 409는 이번 차례를 건너뛰고 경고 로그, 503·연결 실패는 제한된 횟수만 다시 보내고 실패 로그. 다른 4xx는 재시도하지 않고 오류 로그(테스트)
  - [ ] 07:00 추가 호출(kind NEAR_DEADLINE)을 넣을지 정하고, 넣으면 접수 시작 D-3 이내 공고가 있을 때만 부른다. 빼면 결과 문서에 이유를 남긴다
  - [ ] 개발 서버 backend 컨테이너에서 실제 호출로 200을 확인한다(이미 있는 slot_key를 써서 크레딧이 들지 않게 한다)
  - [ ] 409는 실제 배치가 도는 동안 호출해 확인한다. 503은 개발 서버에서 DB를 끊지 않고 테스트로 확인한다
  - [ ] 스케줄러 켜기는 끊긴 배치 정리와 운영 상한 결정 뒤에 한다. 켜는 방법을 결과 문서에 적는다
  - [ ] 리뷰와 develop Merge(석호님 리뷰)

## 왜 필요한가

배치 트리거 API는 있지만 부르는 쪽이 없어 첫 실행(S15P31A303-341)은 손으로 호출했다. Spring 스케줄러가 정한 시각에 호출해 공고 수집이 저절로 돌게 한다. 켜는 순간 크레딧을 쓰므로 기본값은 꺼 둔다.

## 설계

| 항목 | 정한 것 | 이유 |
| --- | --- | --- |
| 위치 | `domain/notice`. 호출 코드는 `infrastructure`, 설정은 `infrastructure/config`, 시각 실행은 `application` | 공고 수집 업무이고, 이 모듈의 `S3FileUrlSigner`처럼 둔다 |
| 켜고 끄기 | `@ConditionalOnProperty`로 켜졌을 때만 스케줄러를 등록한다. 기본 `false`, env `NOTICE_BATCH_SCHEDULER_ENABLED` | 꺼져 있으면 호출할 코드 자체가 뜨지 않는다 |
| 시각 | `@Scheduled(cron, zone = "Asia/Seoul")`, 기본 `0 0 5 * * *`, env `NOTICE_BATCH_SCHEDULER_CRON` | 서버 시간대와 상관없이 서울 새벽 5시다. 전날 올라온 공고가 아침 전에 들어온다(재현님 결정, README 임시안 19:00을 바꾼다) |
| slot_key | 호출 시점 서울 날짜로 `DAILY:YYYY-MM-DD` | 같은 날 다시 불러도 200이라 중복 실행되지 않는다 |
| 주소 | `JUDGMENT_API_BASE_URL`을 함께 쓴다 | 같은 ai-api다. 설정을 하나 더 만들면 어긋날 수 있다. **개발 서버 backend에 이 값이 없어(11/03 확인) 기본값 `localhost:8000`을 쓴다. 켜기 전에 먼저 넣어야 한다(열린 질문 1번)** |
| 재시도 | 503·연결 실패·응답 시간 초과만, 최대 3번, 사이 5초 | 같은 slot_key라 다시 보내도 안전하다. 시간 초과 뒤 실제로 접수되었으면 200이 온다 |
| 시간 상한 | 연결 300ms(판정 호출과 같음), 응답 3초 | 행 하나를 넣고 바로 답하는 API다 |
| 실패 | 예외를 밖으로 내지 않고 로그만 남긴다. 알림은 없다 | 다음 날 호출이 14일 목록을 다시 본다 |
| 놓친 시각 | 다시 부르지 않는다 | 5시에 backend가 내려가 있으면 그날은 건너뛴다. 같은 이유로 괜찮다 |
| 여러 대 | 잠금을 넣지 않는다 | backend는 1개이고, 늘어나도 같은 slot_key가 중복을 막는다 |

### 07:00 추가 호출은 뺀다

`run_batch`는 `kind`를 쓰지 않아 `NEAR_DEADLINE`도 같은 수집을 한다. 임박 공고를 먼저 처리하지 않으므로, 추가 호출은 공고 5건과 크레딧을 더 쓰는 것과 같다. 임박 공고 우선 처리를 만들 때 다시 본다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeBatchClient.java`: 트리거 클라이언트와 요청 DTO. 응답을 접수·이미 있음·진행 중·실패로 돌려준다.
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/config/`: 설정 record, 켜졌을 때만 등록하는 설정 클래스.
- `backend/src/main/java/com/oinkoink/domain/notice/application/`: 정한 시각에 호출하고 결과를 로그로 남기는 스케줄러.
- `backend/src/main/resources/application.yml`: `oinkoink.notice-batch.*`.
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`: 클래스 목록.
- `ai/src/oinkoink_ai/worker/README.md`: 실행 시각 임시안을 05:00으로 고치고 07:00 호출을 뺀다.
- `infra/deploy/README.md`: 켜는 방법과 배치 시각. `infra/` 문서 변경이라 가은님 확인 대상이다.
- `backend/src/test/java/...`: 아래 테스트.
- `docs/result/backend/S15P31A303-390-batch-scheduler.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

GMS와 Upstage를 부르지 않는다. 크레딧이 들지 않는다. 이 티켓에서 스케줄러를 켜지 않는다.

- 꺼짐 → 기본 설정으로 띄운 컨텍스트에 스케줄러가 없고, 켜면 있다(`ApplicationContextRunner`).
- 요청 → 가짜 ai-api(JDK `HttpServer`, `JudgmentClientTest`와 같은 방식)가 받은 경로와 본문을 본다. 서울 날짜 경계는 고정한 시계로 본다.
- 응답 → 202·200 정상, 409 재시도 없음, 503·연결 실패·시간 초과는 3번까지, 다른 4xx 재시도 없음. 재시도 뒤 성공도 본다. 어떤 실패도 예외가 밖으로 나가지 않는다.
- 시각 → `@Scheduled`의 cron·zone을 테스트로 확인한다.
- 코드 검사 → `backend/`에서 `./gradlew build`(checkstyle·빌드·테스트).
- 개발 서버 → backend 이미지에 `curl`·`wget`이 없어 컨테이너 안에서 바로 부를 수 없다. 같은 `oinkoink` 네트워크의 임시 컨테이너에서 `MANUAL:341-1`로 호출해 200을 본다. 크레딧이 들지 않는다. backend 코드 경로는 가짜 서버 테스트로 보고, 실제 호출은 처음 켠 날 로그로 본다. 서버 호출은 승인 뒤에 한다.
- 409 → 실제 배치가 도는 동안만 볼 수 있다. 아래 열린 질문 2번을 따른다.

## 하지 않을 것

- 스케줄러 켜기, 서버 env 변경. 11/04 재현님 결정으로 범위를 바꿔 시험 상한(1건·2만 크레딧)으로 켰다. 첫 자동 실행 확인과 운영 상한 반영은 S15P31A303-421로 넘겼다.
- 07:00 호출과 임박 공고 우선 처리.
- 재배치 호출(`REPROCESS`), 실패 알림, 관리자 화면.
- 정정공고 처리(S15P31A303-367·368), ai-api DB 연결 시간 제한.

## 열린 질문

1. **개발 서버의 `JUDGMENT_API_BASE_URL` 누락을 어디서 고칠까요?** `infra/deploy/compose.yaml`에 없고 `backend.env`에도 없습니다. 판정 호출도 같은 값을 쓰므로 스케줄러와 별개 문제입니다. **추천: 별도 티켓으로 먼저 고칩니다.** `infra/`라 가은님 확인이 필요합니다.
2. **409 실제 확인을 언제 할까요?** 배치를 하나 돌려야 해서 공고 1건에 약 1만 크레딧이 듭니다. **추천: 따로 돌리지 않고, 스케줄러를 처음 켠 날 또는 다음 배치 때 확인합니다.** 그때까지 이 기준은 열어 두고, 409 처리는 테스트로 확인합니다.
3. **이 티켓의 완료 시점은요?** 켜기는 범위 밖이라 **추천: 409 확인 전이어도 머지합니다.** 꺼져 있어 영향이 없습니다. 티켓 완료는 409까지 확인한 뒤입니다.
4. **언제 켤까요?** 끊긴 배치 정리와 운영 상한은 끝났지만, 첫 실행의 나머지 문제(S15P31A303-396)와 정정공고 18건이 남아 있습니다. 이 티켓에서 정하지 않습니다. **추천: 396 확인 뒤에 켭니다.**
