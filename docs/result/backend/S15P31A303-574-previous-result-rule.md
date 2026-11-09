# S15P31A303-574 — [BE][USR·CHG] 갱신 중·실패일 때 이전 판정 결과 노출 규칙 정리와 볼 때 재판정 테스트

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-574
- 브랜치: `feat/S15P31A303-574-previous-result-rule` (origin/develop `afdc2113`에서 분리)
- 계획서: [S15P31A303-574-previous-result-rule.md](../../plan/backend/S15P31A303-574-previous-result-rule.md)
- 한 줄 요약: A2는 판정 요청 실패에 이전 결과를 내리지 않고, 공고 반영 중·분석 실패에도 지금 입력 버전(판정 재개 뒤)의 기록만 이전 기준 결과로 내린다. 판정 모듈 담당(지영 님) 요청으로 HTTP 경로 없는 예전 판정 경로와 전용 코드를 지우고 그 재사용 규칙 테스트를 A1·A2로 옮겼다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `judgment/application/NoticeAssessmentService` | ERROR·요청 실패 → `requestFailed()`(결과 없음). `withPreviousResult`는 `findPrevious`로 기록을 찾는다 |
| `judgment/application/AssessmentRecordReuse` | `findLatest(memberId, noticeId)` → `findPrevious(member, notice)`. 입력 버전·`judgment_enabled_at` 조건 |
| `judgment/infrastructure/persistence/AssessmentRecordRepository` | 이전 결과 후보 파생 메서드에 `InputVersion` 조건 추가(이름 교체) |
| `judgment/application/NoticeJudgmentService` | 목록·Home 다건 조회(`findNoticeJudgmentSummaries`)만 남김. 생성자 의존 5개로 줄임 |
| `judgment/application/dto/response/NoticeJudgmentSummary` | `unitCountLabel` 계산을 지운 `NoticeJudgmentResponse`에서 옮겨 옴(동작 같음) |
| `judgment/infrastructure/persistence/JudgmentTargetReader` | 예전 경로만 쓰던 `findNoticeDate` 삭제 |
| `Freshness`·`AssessmentResponse` 주석, `NoticeAssessmentApi` A2 설명 | 새 규칙 |
| 지운 main 파일(8) | `NoticeJudgmentResponse`, `TrackJudgmentAssembler`, `TrackJudgment`, `JudgmentPhrases`(지영 님 목록) + 그것만 쓰던 `TrackView`, `ConditionLine`, `AskFieldLabeler`, `NoticeVersionNotFoundException` |
| 테스트 | `NoticeAssessmentServiceTest` 1개 바꿈·4개 추가(15개), `NoticeJudgmentRecordTest` A1·A2로 옮김(11개), `NoticeJudgmentServiceTest` 다건만 남김·2개 추가(6개), `TrackJudgmentAssemblerTest` 삭제 |
| 문서 | `docs/api/notice-analysis-api.md`(A2 설명·`freshness`·변경 이력, 지운 클래스 언급 2곳), `judgment/README.md`(패키지 표·호환성·A1·A2·다건·이전 기준 결과) |

## 3. 코드

### 이전 기준 결과 규칙

| 판정 API 결과 | 응답 | `freshness` |
| --- | --- | --- |
| NOT_READY, 분석 진행 중 | `UPDATING` | 이전 기록 있으면 `PREVIOUS` |
| NOT_READY, 최신 분석 FAILED | `FAILED` + `ANALYSIS_FAILED` | 이전 기록 있으면 `PREVIOUS`(6.4 「최신 분석에 실패했을 때」, 사용자 결정) |
| ERROR·요청 실패 | `FAILED` + `REQUEST_FAILED` | 항상 `CURRENT`, 결과 없음(COM-04) |

- 이전 기록 = 같은 회원·같은 공고(버전 무관)·**지금 입력 버전**의 가장 최근 기록. 판정을 다시 연 시각(`judgment_enabled_at`) 이전 기록은 `findReusable`과 같이 버린다(지영 님 지적). DB 조회는 입력 버전까지 파생 메서드로 거르고, 개방 시각은 가장 최근 1건에 Java로 거른다. 가장 최근 기록이 개방 전이면 더 오래된 기록도 개방 전이라 같은 결과다.
- 요청 실패 응답은 `AssessmentResponse.withoutResult`가 `failureReason`을 받지 않아 서비스에 `requestFailed()`를 두었다. 상태·사유만 있는 응답을 한 곳에서 만든다.
- 판정 기록은 여전히 JUDGED만 남기고 UPDATE 금지 트리거도 그대로다. 실패·반영 중 응답 뒤 기록 수가 그대로인지 테스트로 본다.

### 예전 판정 경로 삭제

- `getNoticeJudgment`·`saveJudged`·`withPreviousResult`와 그 응답·화면 문장 조립을 지웠다. 위 4개 클래스 외에 `TrackView`·`ConditionLine`·`AskFieldLabeler`는 `TrackJudgmentAssembler`만, `NoticeVersionNotFoundException`·`JudgmentTargetReader.findNoticeDate`는 `getNoticeJudgment`만 써서 함께 지웠다(참조 검색으로 확인). `NoticeAskField` 등 Python 계약 DTO는 A1·A2·질문이 써서 남겼다.
- `NoticeJudgmentSummary`는 `NoticeJudgmentResponse.unitCountLabel`을 불렀다. 같은 계산을 package-private 정적 메서드로 옮겼다. 다건 결과의 `notice`는 JUDGED일 때 항상 있어 null 분기를 뺐다(`judged` 인자가 원래 non-null).
- README 「기존 계약의 호환성」의 `@ResponseStatus` 예외 문장은 대상이 없어져 삭제 사실로 바꿨다. 백엔드 AGENTS가 이 절을 가리키므로 절 자체는 남겼다.

### 테스트 이전 대응표 (`NoticeJudgmentRecordTest`, 예전 → 지금)

| 예전 사례 | 지금 |
| --- | --- |
| `firstViewIsRecordedAndSecondViewReusesRecord` | 지움. `NoticeAssessmentServiceTest.postJudgesAndGetReusesRecord`에 있음 |
| `recordKeepsWhatIsNeededToReproduce` | 옮김(A2) |
| `storedRecordCannotBeUpdated` | 옮김(A2) |
| `inputVersionChangeRejudgesThenReuses` | 지움. `NoticeAssessmentServiceTest.profileStepSaveRejudgesOnViewAndSameValueReusesRecord`(새)와 `requestIsBuiltFromStoredProfileAndRejudgedAfterProfileChange`에 있음 |
| `correctedNoticeVersionRejudges` | 옮김. 현재 버전을 V2로 바꿔 재현(`makeCurrent`) |
| `ruleRevisionIncreaseRejudges` | 옮김 |
| `applyDateRecordIsReusedOnlyOnSameDay` | 옮김. 같은 날 확인은 A1 |
| `fixedDateRecordIsReusedOnLaterDays` | 옮김. 다음 날 확인은 A1 |
| `closedProductIsNotSupportedAndReopeningRejudges` | 옮김 |
| `notReadyReturnsPreviousResultAsUpdating` | 지움. `NoticeAssessmentServiceTest.updatingAndAnalysisFailureCarryPreviousRecordOfSameInputVersion`(새)·아래 U4 29 |
| `failuresReturnPreviousResultAndAreNotRecorded` | 새 규칙으로 바뀜 → `NoticeAssessmentServiceTest.requestFailuresHaveNoPreviousResultAndAreNotRecorded`(새) |
| `failureWithoutPreviousRecordHasNoResult` | U4 27로 합침 |
| `u4Case27AnalysisFailureHasNoResult` | `u4Case27JudgmentErrorHasNoResultAndIsNotRecorded`(이름은 실제 상황인 판정 오류로) |
| `u4Case28FirstAnalysisIsUpdatingWithoutResult` | 옮김 |
| `u4Case29CorrectionShowsPreviousEligibleWithNoticeDate` | `u4Case29CorrectionShowsPreviousResult`. 「MM.DD 공고 기준」 라벨은 예전 응답 전용이라 `freshness: PREVIOUS`로 본다 |
| `u4Case30WithoutProfileIsNotEvaluated` | 지움. `NoticeAssessmentServiceTest.memberWithoutProfileIsNotEvaluated`에 있음 |
| `previousResultWithoutNoticeDateHasNoBasisLabel`, `reusedRecordKeepsScreenValues` | 지움(예전 응답 모양 전용, 지영 님 확인) |
| `tokenMemberSummariesSkipUnknownVersionsAndClosedProducts` | 남김(다건) |

`NoticeJudgmentServiceTest`의 `getNoticeJudgment` 사례 8개(요청 칸·프로필 없음·미지원·결과 유형별 상태)는 지웠다. 같은 동작은 `NoticeAssessmentServiceTest`가 A1·A2로 본다. 다건에서 `unitCountLabel`을 옮긴 것을 지키려 모집단위 1개 사례(`singleUnitHasNoUnitCountLabel`)를 더했다.

### 볼 때 재판정 테스트(6.1)

- 상세: `profileStepSaveRejudgesOnViewAndSameValueReusesRecord`가 -244 U4가 쓰는 `OnboardingService.saveOnboardingStep`(6단계 소득)으로 값을 바꾼다. 저장 때 판정 API는 불리지 않고, A1은 404, A2가 다시 판정한다. 같은 값을 다시 저장하면 입력 버전이 그대로라 A1이 방금 기록을 돌려준다.
- 목록·Home: `summariesAreJudgedWithLatestProfileOnEveryView`가 프로필 스냅샷이 바뀐 뒤 다시 부르면 묶음 요청 `profile_version`·값이 새 것인지 본다(기록을 재사용하지 않음).

### 가독성 검토

- `withPreviousResult`의 조건(어떤 상태에서 이전 결과를 내리는지)이 `judge`의 switch에 흩어져 있던 것을, switch에서 실패 두 경우를 `requestFailed()`로 분명히 나누고 Javadoc에 규칙을 적었다.
- `findPrevious`는 기록 고르는 조건(입력 버전·개방 시각)을 한 메서드에 모아, 재사용 조건(`findReusable`)과 나란히 읽힌다. 파생 메서드 이름이 길어져(Spring Data 규칙) 한 줄 120자 안에서 줄을 나눴다.
- 한계: 테스트 두 파일(`NoticeAssessmentServiceTest`·`NoticeJudgmentRecordTest`)이 같은 A2를 서로 다른 픽스처로 본다. 픽스처가 달라(정정 버전 유무) 합치지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava`, `./gradlew compileTestJava` | 성공 |
| `./gradlew test --tests '*NoticeAssessmentServiceTest' --tests '*NoticeJudgmentRecordTest' --tests '*NoticeJudgmentServiceTest' --tests '*NoticeListServiceTest'` | 성공. 15·11·6·18개, 실패 0 |
| `./gradlew build` (checkstyle·NullAway·전체 테스트, Testcontainers) | 1차 실패: checkstyle `line-length-120` 1건(`AssessmentRecordReuse` 104행 121자). 줄을 나눈 뒤 2차 성공. 테스트 1179개, 실패·건너뜀 0 |
| 지운 클래스 참조 검색 | `backend/src`·`docs/api`에 남은 참조 없음(README·명세의 삭제 기록 문장 제외) |

- 생략·실행 불가 항목과 이유: 없음
- 최신 기준 브랜치 반영 여부: 작업 전 `origin/develop`(`afdc2113`)에서 분리. 커밋 전 rebase는 커밋 승인 뒤 다시 확인한다

## 5. 남은 것·위험

- 미충족 완료 기준:
  - -187(서류 선별) 댓글, -556·-557·-215 FE 공유 댓글: 내용을 확인받은 뒤 남긴다
- 남은 작업·위험:
  - FE mock `frontend/src/features/announcementDetail/mocks.ts`의 `failed`(`FAILED` + `REQUEST_FAILED` + `PREVIOUS`)는 더는 오지 않는 응답이다. FE 담당이 고친다(공유 대상)
- 전달 상태: 커밋 3개를 `origin/develop`(`115826f9`)에 rebase했다. push·MR은 별도 승인. 머지는 사람이 한다

### rebase 충돌 해결 (`origin/develop` `115826f9`)

develop의 -436(judgment 예외·요청 DTO·Api 하위 패키지 이동, 프로필 스냅샷 조회 분리)과 겹쳤다.

- `MemberProfileSnapshotReader` → `MemberProfileSnapshotService` 이름을 남긴 `NoticeJudgmentService`·세 테스트에 반영했다(필드 이름은 develop의 `profileSnapshots`)
- `application/exception/NoticeVersionNotFoundException`(옮겨진 위치)도 지웠다. A1·A2 테스트에 옮겨진 예외 import를 더했다
- judgment README 패키지 표는 develop의 나뉜 표에 이 작업의 변경(지운 클래스·설명)을 다시 반영했고, 호환성 절은 삭제 기록 한 줄로 두었다
