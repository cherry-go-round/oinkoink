# S15P31A303-574 — [BE][USR·CHG] 갱신 중·실패일 때 이전 판정 결과 노출 규칙 정리와 볼 때 재판정 테스트

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-574
- 브랜치: `feat/S15P31A303-574-previous-result-rule` (origin/develop `afdc2113`에서 분리)
- 크기: 큼. 판정 응답 계약(A2 `freshness`)이 바뀌고, 판정 모듈 담당(지영 님) 요청으로 예전 판정 경로를 함께 지운다
- 완료 기준:
  - [ ] 이전 결과는 공고 정정 반영 중(`UPDATING`)과 공고 분석 실패(`ANALYSIS_FAILED`)일 때만 내린다
  - [ ] 판정 요청 실패(ERROR·요청 실패)는 이전 결과 없이 `FAILED` + `REQUEST_FAILED`만 응답한다
  - [ ] 이전 결과는 지금 회원 입력 버전과 같은 기록만 쓴다
  - [ ] 과거 판정 기록은 덮어쓰지 않는다
  - [ ] A1·A2와 기존 다건 경로(-280)가 같은 규칙을 따른다
  - [ ] 통합 테스트: 프로필 단계 수정 뒤 상세(A2)와 목록·홈 다건 판정이 새 입력 버전으로 다시 판정되고, 같은 값을 다시 저장하면 기존 기록을 재사용한다
  - [ ] 서류 선별(-187)은 판정 기록 기준으로 같은 원칙을 따르도록 -187에 남긴다
  - [ ] 테스트 작성·통과, FE-BE API 명세(A1 `freshness`) 반영, FE(-556·-557·-215)에 공유
  - [ ] (지영 님 요청 추가) 예전 판정 경로 `getNoticeJudgment`와 전용 화면 조립 코드를 지우고, 그 재사용 규칙 테스트를 A1·A2로 옮긴다
- 참고: 통합 요구사항 명세서 6.1·6.4·7.4·7.6(COM-04), -249(판정 API 실패 처리), -355(A1·A2), -236(재사용), -244(프로필 수정), 지영 님 답(2026-11-09)

## 왜 필요한가

A2(`NoticeAssessmentService.judge`)는 판정 API가 NOT_READY·ERROR·요청 실패면 `withPreviousResult`로 **같은 회원·같은 공고의 가장 최근 기록**을 `freshness: PREVIOUS`로 함께 내린다. 두 가지가 요구사항과 어긋난다.

- 판정 요청 실패에도 이전 결과가 나온다. COM-04는 "판정 API 요청 실패: 이전 판정 결과를 대신 보여 주지 않는다"이다.
- 프로필을 바꾸기 전 입력으로 판정한 기록도 이전 결과로 나온다. 6.4·7.4는 최신 정보로 확인되지 않은 결과를 현재 결과처럼 보이지 않게 한다.
- 또 `findLatest`는 판정을 다시 연 시각(`judgment_enabled_at`) 이전 기록도 고른다. 재사용(`findReusable`)은 그 기록을 버리므로 맞춘다.

'볼 때 재판정'(6.1)은 이미 동작한다. 판정 요청에 `profile_version`이 들어가고 `findReusable`이 입력 버전까지 비교한다. 목록·홈 다건 판정은 기록을 재사용하지 않고 매번 판정 API를 부른다. 이 동작을 테스트로 고정한다.

예전 판정 경로(`NoticeJudgmentService.getNoticeJudgment`, -176)는 HTTP 경로가 -355에서 지워져 부르는 곳이 없다. 재사용 규칙 DB 테스트(`NoticeJudgmentRecordTest`)만 이 메서드로 돌아 남아 있었다. 같은 잘못된 이전 결과 규칙을 갖고 있어 지영 님 결정대로 고치지 않고 지운다.

## 설계 — 이전 결과를 내리는 경우

| 판정 API 결과 | 응답 상태 | 지금 | 바꾼 뒤 |
| --- | --- | --- | --- |
| NOT_READY, 분석 진행 중 | `UPDATING` | 이전 결과 | 이전 결과(조건 아래) |
| NOT_READY, 최신 분석 FAILED | `FAILED` + `ANALYSIS_FAILED` | 이전 결과 | 이전 결과(조건 아래). 6.4 "최신 분석에 실패했을 때" |
| ERROR | `FAILED` + `REQUEST_FAILED` | 이전 결과 | **결과 없음** |
| 요청 실패(연결·503·시간 초과·잘못된 응답) | `FAILED` + `REQUEST_FAILED` | 이전 결과 | **결과 없음** |

이전 결과로 쓸 기록: 같은 회원·같은 공고, **입력 버전이 지금 회원 입력 버전과 같고**, 판정을 다시 연 시각(`judgment_enabled_at`)이 있으면 그 이후에 판정한 가장 최근 기록. 공고 전용 답·내 신청 구분은 입력 버전을 올리지 않지만, 공고 전용 답은 공고 버전마다 따로라 문제없다(지영 님 확인).

## 할 일 — 파일 단위

### 1. 이전 결과 규칙 (main)

- `backend/src/main/java/com/oinkoink/domain/judgment/application/NoticeAssessmentService.java`
  - `JudgmentError`·`RequestFailure`는 결과 없는 `FAILED` + `REQUEST_FAILED` 응답
  - `withPreviousResult`가 지금 입력 버전과 공고의 `judgmentEnabledAt`을 넘겨 기록을 찾는다. Javadoc을 새 규칙으로
- `backend/src/main/java/com/oinkoink/domain/judgment/application/AssessmentRecordReuse.java`: `findLatest`에 입력 버전 조건과 `judgment_enabled_at` 이후 조건. 클래스 주석에서 `NoticeJudgmentService` 언급 정리
- `backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/persistence/AssessmentRecordRepository.java`: 회원·공고·입력 버전으로 가장 최근 기록을 찾는 파생 메서드로 교체
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/Freshness.java`: `PREVIOUS` 주석을 새 규칙으로
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeAssessmentApi.java`: A2 설명 문장

### 2. 예전 판정 경로 삭제 (main)

- `NoticeJudgmentService.java`: `getNoticeJudgment`·`saveJudged`·`withPreviousResult`와 그것만 쓰는 의존을 지운다. 목록·Home용 `findNoticeJudgmentSummaries`는 `NoticeListService`가 쓰므로 남긴다
- 지울 파일: `application/dto/response/NoticeJudgmentResponse.java`, `application/TrackJudgmentAssembler.java`, `application/dto/response/TrackJudgment.java`, `application/JudgmentPhrases.java`
- 함께 지울 파일(위 파일만 쓰는 것, 참조 검색으로 확인): `application/dto/response/TrackView.java`, `application/dto/response/ConditionLine.java`, `application/AskFieldLabeler.java`
- `application/dto/response/NoticeJudgmentSummary.java`: `NoticeJudgmentResponse.unitCountLabel`을 쓰고 있어 그 계산을 이 파일로 옮긴다(동작 그대로)
- 남김: `JudgmentStatus`·`JudgmentFailureReason`(목록·Home·신청 기록이 씀)

### 3. 테스트

- `NoticeAssessmentServiceTest`(DB 통합, 판정 API는 대역)
  - 바꿈: `requestFailureCarriesPreviousRecord` → ERROR·요청 실패는 이전 기록이 있어도 결과 없음
  - 추가: UPDATING·ANALYSIS_FAILED는 같은 입력 버전 이전 기록을 `PREVIOUS`로 내린다
  - 추가: 입력 버전이 바뀐 뒤 UPDATING이면 이전 결과 없음. 판정을 다시 연 뒤에는 그 전 기록을 이전 결과로 쓰지 않음
  - 추가(볼 때 재판정): 프로필 단계 저장(`OnboardingService.saveOnboardingStep`, -244 U4 경로)으로 값을 바꾸면 A1은 404·A2는 판정 API를 다시 부르고, 같은 값을 다시 저장하면 A1이 기존 기록을 돌려준다. 픽스처로 단계 저장이 어려우면 기존처럼 입력 버전을 SQL로 올리고 결과 문서에 적는다
- `NoticeJudgmentRecordTest`(`record-fixture.sql`): 예전 경로 대신 A1·A2(`NoticeAssessmentService`)로 부르게 옮긴다. A1·A2 테스트에 없는 사례만 옮긴다
  - 옮김: 기록에 재현 정보 남김, 기록 수정 불가, 정정 버전·규칙 차수 증가 시 재판정, 신청일 기준은 같은 날만·고정일은 다음 날도 재사용, 판정 다시 열면 재판정, U4 27~29(분석 실패 결과 없음·첫 분석 UPDATING·정정 시 이전 결과)
  - 지움: `reusedRecordKeepsScreenValues`, `previousResultWithoutNoticeDateHasNoBasisLabel`(예전 응답 모양 전용), 이전 결과 규칙이 바뀌어 맞지 않는 `failuresReturnPreviousResultAndAreNotRecorded`는 새 규칙("실패는 기록하지 않고 결과도 없음")으로 바꿔 옮긴다
  - 남김: `tokenMemberSummariesSkipUnknownVersionsAndClosedProducts`(다건)
  - A2는 공고의 현재 버전으로 판정하므로, 정정 버전 사례는 픽스처의 `current_notice_version_id`를 바꿔 재현한다
- `NoticeJudgmentServiceTest`: `getNoticeJudgment` 사례(`judgedResponseCarries…`·`requestUses…`·`noticeWithoutAnswers…`·`memberBeforeOnboarding…`·`userWithoutMember…`·`closedProduct…`·`unknownNoticeVersion…`·`nonJudgedResults…`)를 지운다. 같은 동작은 `NoticeAssessmentServiceTest`에 이미 있다. `summaries…` 사례는 남기고, 다건에서 프로필을 바꾸면 묶음 요청 `profile_version`이 새 입력 버전인지 한 사례를 더한다
- 지울 테스트 파일: `TrackJudgmentAssemblerTest.java`

### 4. 문서·공유

- `docs/api/notice-analysis-api.md`: A2 `UPDATING`·`FAILED` 설명("같은 공고의 이전 기록이 있으면…", 809행 부근), `freshness` 칸 설명, 변경 이력
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: A1·A2 절(82행), 판정 기록·재사용 절의 이전 기준 결과(192행), 「기존 공고 버전 판정」 절(127행 "후속" 문단 포함)과 패키지 표의 지운 클래스
- 결과 문서 `docs/result/backend/S15P31A303-574-previous-result-rule.md`
- Jira 댓글(내용 확인받은 뒤): -187(서류 선별도 판정 기록·입력 버전 기준), -556·-557·-215(응답 규칙 변경, FE mock `announcementDetail/mocks.ts`의 `failed` 경우가 `FAILED` + `REQUEST_FAILED` + `PREVIOUS`라 바뀌어야 함)

## 검증 — 단계 → 확인 방법

- 지운 클래스 참조 없음 → 컴파일(`./gradlew compileJava compileTestJava`)과 이름 검색
- 대상 테스트 → `./gradlew test --tests '*NoticeAssessmentServiceTest' --tests '*NoticeJudgmentRecordTest' --tests '*NoticeJudgmentServiceTest' --tests '*NoticeListServiceTest'`
- 전체 검사 → `./gradlew build`(checkstyle·NullAway·전체 테스트, Testcontainers, `DependencyRulesTest`·`PackagePlacementRulesTest` 포함). 명령은 `backend/README.md` 검사 명령을 따른다
- 판정 기록을 덮어쓰지 않음 → 실패·UPDATING 뒤 `assessment_record` 행 수와 기존 행이 그대로인지 테스트에서 확인
- 옮긴 사례 누락 없음 → 결과 문서에 「예전 사례 → 새 사례」 대응표

## 하지 않을 것

- 목록·홈 다건 경로의 동작 변경(이미 이전 결과를 내리지 않음, 테스트만 추가)
- FE mock 수정(공유만), 프로필 시점별 값(-578), 서류 선별 구현(-187), FE 화면(-215·-557)
- 판정 기록 스키마·마이그레이션 변경

## 열린 질문

1. ~~분석 실패에도 이전 결과?~~ → **결정(사용자): 남긴다.**
2. ~~입력 버전 제한?~~ → **결정(지영 님 찬성): 같은 입력 버전 기록만.** `judgment_enabled_at` 이전 기록도 버린다.
3. ~~예전 경로 처리?~~ → **결정(지영 님): 지운다, -574에서 한 번에.**
4. **SP 조정**: 예전 경로 삭제와 테스트 이전이 더해져 3 SP보다 큽니다. -574를 5 SP로 올릴까요?
