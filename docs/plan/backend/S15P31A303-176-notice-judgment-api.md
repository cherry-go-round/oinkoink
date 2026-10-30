# S15P31A303-176 — 공고 판정 결과 조회 API (1차)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-176
- 브랜치: `feat/S15P31A303-176-notice-judgment-api`
- 이번 1차 완료 기준:
  - [ ] 공고 1건 판정 결과 API가 Java → ai-api(-273) → 화면 응답으로 이어진다 (저장 없이)
  - [ ] 판정 API 결과 유형 5종(JUDGED·NOT_SUPPORTED·NOT_READY·ERROR·요청 실패)과 프로필 없음이 화면 판정 상태로 나뉜다
  - [ ] 처리 실패·미지원 응답에 "지원 불가" 결과가 실리지 않는다
  - [ ] 로컬에서 제주 청년매입(NV-M08-1) 1건을 실제 ai-api로 판정해 응답을 확인한다
- 티켓 전체 기준 중 이번에 남기는 것: 다건 조회 메서드(01·Home), 경로 결과 변형 문구 조립, U4 27~30 화면 값, 재사용(-236 이후)

## 왜 필요한가

-274로 Java가 판정 API를 부를 수 있게 됐지만, 화면이 부를 API는 아직 없다. 일요일 -236(판정 기록 저장·재사용)이 "기록이 있으면 재사용, 없으면 새 판정"을 끼워 넣을 자리가 필요하다. 이번에는 저장 없이 매번 새로 판정하는 경로를 먼저 관통시킨다.

## 정한 것

| 항목 | 결정 | 까닭 |
| --- | --- | --- |
| 주소 | `GET /api/notices/{noticeVersionId}/judgment` | 조회 API다. 공고 테이블이 아직 없어 공고 버전 id를 그대로 받는다 |
| 사용자·프로필 | 사용자 테이블·인증이 없으므로 `X-User-Id` 헤더(임시)로 사용자를 받고, 프로필은 `DevProfileStore`가 `src/main/resources/dev/profiles/<userId>.json`에서 읽는다. 민수(예시 01과 같은 값) 1건을 둔다. 파일이 없으면 NOT_EVALUATED | 최종 주소 모양을 지금 정하고, 나중에는 프로필을 읽는 곳만 바꾼다. 일요일 "입력을 바꾸면 새 기록" 검증도 파일 수정으로 할 수 있다 |
| 공고별 답 | 같은 JSON에 공고 버전 id별 `my_apply_track_id`·`self_check_answers`·`selected`·답한 사실값을 둔다. 없으면 빈 값 | 예시 01을 그대로 재현하려면 `R-M08-04` 자가 확인 답이 필요하다 |
| 서비스 | `NoticeJudgmentService.getNoticeJudgment(userId, noticeVersionId)`: 프로필 읽기 → `JudgmentRequestFactory` → `JudgmentClient.judgeDetail` → 화면 응답 조립. -236은 이 메서드의 "판정 API 호출" 앞에 기록 조회를 끼운다 | -176이 기록을 먼저 보고 없으면 새로 판정하는 일요일 순서와 맞춘다 |
| 화면 판정 상태 | `JUDGED`·`NOT_EVALUATED`(프로필 없음)·`UPDATING`(NOT_READY)·`NOT_SUPPORTED`·`FAILED`(ERROR·요청 실패) | 티켓 2번·-249. 이전 결과가 없으므로 UPDATING은 "분석 중"만, FAILED는 다시 시도만 |
| 응답 칸(JUDGED만 채움) | 공고 대표 결과(`result`·`eligibleCount`·`totalCount`·`bestApplyTrackId`), 경로마다 `applyTrackId`·`idStatus`·`result`·`mainReason`·`rank`(state·value)·`fieldsToAsk` 개수와 질문 목록, 공고 단위 `fieldsToAsk`. 판정 API 응답 칸 이름을 그대로 camelCase로 쓴다 | 문구 조립("지원 가능 (3순위) · …", n/m 생략)은 2차에서 정한다. 1차는 값만 넘긴다 |
| 실패 시 결과 칸 | FAILED·NOT_SUPPORTED·UPDATING·NOT_EVALUATED는 `notice`·`tracks`를 null로 둔다. FAILED에는 `failureReason`(CONNECTION 등)을 담는다 | "지원 불가"(INELIGIBLE)가 실패 자리에 나올 수 없게 한다 |
| HTTP 상태 | 판정 상태와 상관없이 200. 공고 버전 id 형식 오류만 400 | 화면이 판정 상태로 분기한다. 판정 API 실패를 5xx로 내리면 공고 상세 전체가 실패로 보인다 |
| request_id | 요청마다 UUID | 판정 API 로그와 맞춰 볼 수 있게 |

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/judgment/` 아래.

- `controller/NoticeJudgmentController.java`: `GET /api/notices/{noticeVersionId}/judgment`, `X-User-Id` 헤더
- `service/NoticeJudgmentService.java`: 위 흐름과 결과 유형 → 화면 판정 상태 변환
- `service/DevProfileStore.java`(+ 읽은 값 record): 개발용 프로필·공고별 답 읽기. 클래스 주석에 임시임을 적는다
- `dto/response/NoticeJudgmentResponse.java`·`JudgmentStatus.java` 등 화면 응답 record. 판정 API DTO(`dto/`)와 섞이지 않게 하위 패키지로 둔다
- `src/main/resources/dev/profiles/minsu.json`: 예시 01의 person·공고 답
- 테스트 `src/test/java/com/oinkoink/domain/judgment/`
  - `service/NoticeJudgmentServiceTest`: `JudgmentClient`를 Mockito로 바꿔 결과 유형 5종 + 프로필 없음 → 판정 상태, 실패에 `notice`·`tracks` 없음
  - `controller/NoticeJudgmentControllerTest`(`@WebMvcTest`, DB 없음): 200·응답 JSON 모양·헤더 없음/잘못된 id 400
- `domain/judgment/README.md`: 화면 API 한 단락 추가
- (구현 중 추가) `client/JudgmentClient.java`: JDK `HttpClient`를 HTTP/1.1로 고정. 기본값(HTTP/2)의 h2c 업그레이드 요청을 uvicorn이 거절해 로컬 관통이 `BAD_RESPONSE`로 실패했다. `JudgmentClientTest`에 Upgrade 헤더가 없는지 확인을 더한다
- 결과 문서 `docs/result/backend/S15P31A303-176-notice-judgment-api.md`

## 검증 — 단계 → 확인 방법

- 단위·슬라이스 테스트 → `cd backend && ./gradlew build` 한 번 (기존 Testcontainers 테스트 때문에 Docker 필요)
- 로컬 관통 → ai-api를 `JUDGMENT_SAMPLE_DIR=<repo>/ai/tests/fixtures/judgment_api`로 띄우고(`uv run oinkoink-ai-api`), 백엔드를 `./gradlew bootTestRun --args='--oinkoink.judgment.base-url=http://localhost:8000'`로 띄운 뒤
  - `curl -H 'X-User-Id: minsu' localhost:8080/api/notices/NV-M08-1/judgment` → JUDGED, 공고 대표 결과·경로 결과가 예시 01 기대값(`01-minsu-detail.expected.json`)과 같은 값
  - `NV-SH428-1` → UPDATING, `NV-YJ26-1` → NOT_SUPPORTED, 헤더 `nobody` → NOT_EVALUATED, ai-api를 끄고 호출 → FAILED(CONNECTION)

## 하지 않을 것

- 판정 기록 저장·재사용, 판정 개방 전환(-236)
- 다건 조회 메서드(01·Home용 묶음), 경로 결과 변형 문구·"지원 가능 n / 전체 m" 생략 규칙, 이전 결과 흐리게 보여 주기(이전 결과는 -236 이후)
- 사용자·프로필 테이블, 인증, 공고 테이블(재현 님 DDL 이후)
- 판정 API 계약·Python 쪽 변경, 공통 응답 형식·예외 처리기(`global/`)

## 열린 질문

- 사용자·프로필을 `X-User-Id` 헤더 + 개발용 JSON 파일로 받는 임시 방식으로 가도 되는지. 대안은 개발용 `POST`로 프로필을 본문에 받는 것인데, 최종 조회 주소와 모양이 달라져 -236 이후 다시 바꿔야 한다
- 판정 API 실패도 HTTP 200 + `FAILED`로 내리는 방식이 FE(-197)와 맞는지
