# judgment

Python 판정 API(결정 82)를 부르는 코드. 판정 계산은 Python이 하고, Java는 사용자 스냅샷을 보내고 결과를 받는다.

## 패키지

| 패키지 | 내용 |
| --- | --- |
| `presentation/` | `NoticeAssessmentController`·`AssessmentController`·`AdditionalQuestionController`: application 호출·성공 응답 래핑. `JudgmentExceptionHandler`: 공고·판정 기록·신청 구분·질문 부재의 404, 정정으로 없어진 신청 구분·더 묻지 않는 질문·선행 답 없음의 409, 추가 질문 답 검사의 400, 회원 행 없음의 401과 최종 로그 |
| `presentation/api/` | `NoticeAssessmentApi`(A1·A2·A6)·`AssessmentApi`(A3·A4·A7)·`AdditionalQuestionApi`(A22·A23 -309): HTTP 계약·입력 검증·Swagger 문서. `NoticeAssessmentExamples`·`AssessmentExamples`: 문서 JSON 예시 |
| `presentation/dto/` | `MyTrackRequest`: A6 요청 본문. `AnswerSaveRequest`: 추가 질문 A23 요청 본문 |
| `application/` | `NoticeJudgmentService`: 기존 공고 버전 판정 흐름(HTTP 경로 없음, 아래)과 다건 조회. `NoticeAssessmentService`: A1·A2(-355). `AssessmentRecordReuse`: 둘이 같이 쓰는 기록 재사용·저장. `AssessmentConditionService`: A3(-251). `AssessmentRankingService`·`RankingAssembler`: A4(-356). `MyTrackService`: A6(-358)와 내 신청 구분 읽기(신청 기록 B9 -241). `AssessmentEvidenceService`: A7(-301, 근거 id 고르기, 조립은 공고 모듈). `RentApplicabilityService`: 공고 모듈 A17이 부르는 임대조건 해당 여부(-299). `AssessmentId`·`AssessmentRecordLookup`: assessmentId 만들기·나누기와 본인 기록 찾기(A3·A4·A7 공용). `ConditionAssembler`: 명세 A3 조립. `TrackJudgmentAssembler`·`AskFieldLabeler`·`JudgmentPhrases`: 기존 화면용 결과 조립. `AssessmentAssembler`·`ComparisonMapper`: 명세 모양 조립·비교 재료 변환(문장 없음). `AdditionalQuestionService`: A22·A23(-309). `QuestionResolver`·`QuestionResolverFactory`: 물을 칸 → 질문 인스턴스(A22·A23·linkAction 공용). `QuestionLinks`: `linkAction.questionIds`·A3 `checkGuide` 채우기. `MemberProfileSnapshotService`: 회원 저장 프로필(B1, member 모듈 `MemberProfileQueryService`)·지역 이름·종료 목록 기록 → 판정 요청 사람 스냅샷(-402). `RegionNameQueryRepository`: 지역 코드 → 정식 이름 읽기 |
| `application/exception/` | `NoticeVersionNotFoundException`·`NoticeNotFoundException`·`AssessmentNotFoundException`·`AssessmentRecordNotFoundException`·`TrackNotFoundException`·`QuestionNotFoundException`: 404 계약. `TrackNotAvailableException`·`QuestionNotAvailableException`·`GateNotAnsweredException`: 409, `MemberNotFoundException`: 401(A6) |
| `application/dto/response/` | `NoticeJudgmentResponse`, `NoticeJudgmentSummary`, `TrackJudgment`, `TrackView`, `ConditionLine`, `JudgmentStatus`, `JudgmentFailureReason`: 기존 결과와 상태. `AssessmentResponse`, `AssessmentTrack`, `TrackResult`, `BlockingCondition`, `Comparison`, `DefaultTrack`, `LinkAction`, `Freshness`, `AssessmentFailureReason`: A1·A2 결과. `ConditionsResponse`, `AssessmentCondition`: A3 결과. `RankingResponse`: A4 결과. `MyTrackResponse`: A6 결과. `AdditionalQuestionsResponse`, `AdditionalQuestion`, `AnswerSaveResponse`: A22·A23 결과 |
| `domain/entity/` | `AssessmentRecord`: 판정 기록(`housing.assessment_record`), 기존 JPA 매핑·불변성 유지 |
| `infrastructure/client/` | `JudgmentClient`(호출·재시도·묶음 나눔), `JudgmentResult`, `RequestFailureReason`, `JudgmentRequestFactory`, `JudgmentJsonMapper`, `ProfileSnapshot`, `NoticeAnswers` |
| `infrastructure/client/dto/` | Python 판정 API 요청·응답 record. `ai/src/oinkoink_ai/judgment/contract.py`와 1:1, JSON은 snake_case. 이름과 필드 보존 |
| `infrastructure/persistence/` | `AssessmentRecordRepository`, `JudgmentTargetReader`: 저장·조회. `JdbcRegionNameQueryRepository`: 지역 이름 SQL. `MyTrackWriter`: 공고별 응답의 내 신청 구분 저장(A6). `NoticeAnswerRepository`: 같은 행 `answers_json`의 공고 전용 답 저장·읽기와 판정 요청 칸 변환(-309). `AssessmentRecordMapper`: 기록 JSON 변환. `ReuseKeyCalculator`: 요청의 정규화·재사용 키 계산 |
| `infrastructure/config/` | `JudgmentClientProperties`, `JudgmentClientConfig`: 판정 전용 설정과 Bean 등록 |

설정은 이 모듈의 `infrastructure/config`에 있다. `oinkoink.judgment.*` prefix, Bean 이름과 서울 기준 시계는 유지한다. 공통 패키지로 옮길 필요가 없는 판정 전용 설정이다.

## 기존 계약의 호환성

- 현재 Python 판정 연동의 의존 방식은 [ADR 0001](../../../../../../../docs/adr/0001-python-judgment-client.md)을 따른다.
- 기존 판정 조회는 application 결과 DTO를 API 응답의 data로 사용하며 그 안의 외부 판정 계약 타입도 유지한다.
- 기존 404 예외인 `NoticeVersionNotFoundException`은 `@ResponseStatus`를 달지 않는다. 이 예외를 던지는 `getNoticeJudgment`에는 HTTP 경로가 없어 응답이 달라지지 않는다. 이 예외를 HTTP로 내보내는 경로를 만들면 `JudgmentExceptionHandler`에 처리기를 둔다.

## 결과 유형

`JudgmentResult`를 switch로 나눈다. 상세는 결과 하나, 묶음은 공고마다 하나씩 요청 순서대로 돌려준다.

| 유형 | 뜻 |
| --- | --- |
| `Success` | JUDGED. 응답을 담는다 |
| `NotSupported`, `NotReady` | 판정 미지원 공고 / 공개된 규칙 없음 |
| `JudgmentError` | 엔진이 이 공고 계산에 실패. 재사용하지 않는다 |
| `RequestFailure(reason)` | 응답을 받지 못함. `CONNECTION`·`OVERLOADED`(503)·`TIMEOUT`(시간 초과·504)·`BAD_RESPONSE` |

## 실패 처리 (-249)

- 시간 상한: 연결 0.3초, 응답 상세 1.5초·묶음 3초. 판정 API 쪽 설정과 같은 값이어야 한다
- 연결 실패(거부·연결 시간 초과)와 503만 즉시 1번 재시도한다. 응답 시간 초과·504·ERROR는 재시도하지 않는다
- 묶음은 100건씩 나눠 동시에 보낸다. 덩어리 하나가 실패하면 그 덩어리의 공고만 `RequestFailure`다

## 요청 스냅샷 (-270 D27)

`JudgmentRequestFactory`는 저장소를 읽지 않는다. 호출하는 쪽이 프로필(`ProfileSnapshot`)과 공고 선택값(`NoticeContext`)을 넘긴다.

- `person` = 프로필 그대로. 값 있음 / 모름(`unknown_fields`) / 해당 없음(`not_applicable_fields`, -414) / 미입력(키 없음)을 섞지 않는다. 0은 값이다
- 세대원은 사람별 `members`. 신청자 유형 값은 보내지 않는다
- 이 공고에서 답한 공고 전용 칸은 공고 칸 `notice_answers`(`NoticeAnswers`: facts·unknown_fields·not_applicable_fields·세대원별 members, -392 D3)로 보낸다. 엔진이 그 공고 판정에서만 사람 스냅샷 위에 덮어 읽는다. 상세는 요청 칸, 묶음은 `items[]`마다다. 그 공고 버전에서 답한 것만 싣는다(-309, 아래 「추가 질문」)
- 자가 확인 답(`self_check_answers`)은 없어졌다(-392). 결격 규칙은 엔진이 경로별 `check_guides[]`(직접 확인할 사항)로 낸다
- `judge_date`는 서울 날짜

## 회원 프로필 → 판정 요청 (-402)

`MemberProfileSnapshotService`가 member 모듈의 공개 조회 `MemberProfileQueryService.findCompletedProfile`로 회원 저장 프로필(ADR 0009, 표 3개 + 자녀·세대원 행)을 읽고, 지역 이름은 `RegionNameQueryRepository`, 종료 목록 기록은 `ClosedApplicationQueryRepository`로 읽어 `ProfileSnapshot`을 만든다. 저장 방식(표 나눔·인원 4칸)은 member가 알고, 판정 요청 모양은 judgment가 안다. 개발용 파일(`DevProfileStore`, `dev/profiles/*.json`)은 -402에서 지웠다.

| 판정 요청 칸 | 출처 |
| --- | --- |
| 「판정 전」 | 회원이 없거나 `member.profile_completed_at`이 비었으면 스냅샷이 없고 `NOT_EVALUATED` |
| `person.facts` | `_state = ANSWERED`인 칸. 키 = 칼럼 이름 = 카탈로그 식별자. `co_registered_counts`는 관계 코드 MAP |
| 지역 칸 | 이름이 `_sido`·`_sigungu`로 끝나는 칸의 5자리 코드는 `housing.region.full_name`으로 바꾼다(-414 D6). 표에 없는 값은 그대로 |
| `person.unknown_fields` | `UNKNOWN`인 칸 |
| `person.not_applicable_fields` | `NOT_APPLICABLE`인 칸(목록 칸의 빈 목록 포함) |
| (키 없음) | `NOT_ANSWERED`, 또는 추가 정보·체크리스트 표에 행이 없음 |
| `members[]` | `member_household_person` 행. `member_id` = 행 id, `relation` = 자녀는 `CHILD`, 세대원은 행의 관계 코드. 배우자는 행이 없고 본인 칸 `spouse_*`로 가며 엔진이 `SPOUSE`를 만든다(A3·A4 조립은 `SPOUSE`를 관계 SPOUSE로 본다) |
| `person.profile_version` | `member.input_version` |
| `person.history` | `state`는 `member.history_awareness`(`HAS_HISTORY` → `HAS`). `records`는 종료 목록 기록(-242): housingapplication이 구현하는 `ClosedApplicationQueryRepository`로 읽어 `{application_id, source, notice_id, product_key, regions, status, termination_reason, recorded_at}`로 싣는다. `regions`는 모집단위 시·군·구 이름이다. 진행 중 기록은 넣지 않는다. 판정에서 쓰는 규칙은 엔진이 정한다 |
| 계산 항목 | 저장하지 않아 보내지 않는다. 엔진이 재료로 계산한다(-416). 그 전까지 계산 칸을 읽는 조건은 입력 필요다 |
| 공고별 칸 | 내 신청 구분(A6)과 이 공고 버전의 공고 전용 답(-309)을 싣는다. 신청 상태·제출 단계·선택값은 저장 API가 생기면 연결한다(`JudgmentRequestFactory.createNoticeContext`) |

## 공고 판정 조회·실행 API (A1·A2, -355)

`GET`·`POST /api/me/notices/{noticeId}/assessment`. 공고 상세 「내 분석」 첫 진입에 FE가 부른다. 계약 원본은 [판정·근거 API 명세](../../../../../../../../docs/api/notice-analysis-api.md) A1·A2이고, 화면 문장은 FE가 만든다(코드·비교 재료만 내린다).

- 인증: JWT. 회원은 토큰의 회원 id다. 사람 스냅샷은 회원 저장 프로필에서 만든다(아래 「회원 프로필 → 판정 요청」)
- `noticeId` = `notice.service_notice_id`, 판정에 쓰는 버전은 `notice.current_notice_version_id`(비어 있으면 버전 번호가 가장 큰 버전). 공고·신청 구분·공급 배정은 `notice` 모듈의 `NoticeTrackQueryRepository`로 읽는다
- A1(GET)은 판정 API를 부르지 않는다. 재사용할 기록이 없으면 404 `ASSESSMENT_NOT_FOUND`, 화면은 A2로 판정한다
- A2(POST)는 재사용할 기록이 있으면 그것을, 없으면 판정 API를 동기로 부른다. 같은 기준 동시 POST의 중복 기록은 허용한다(-352)
- 회원 없음·온보딩 미완료(`member.profile_completed_at` 없음) → 200 `NOT_EVALUATED`, 판정을 열지 않은 상품 → 200 `NOT_SUPPORTED`(A1·A2 모두 판정 API 없이)
- NOT_READY → `UPDATING`(`retryAfterSeconds` 30). 단 현재 버전의 최신 `notice_revision.processing_status`가 FAILED면 `FAILED` + `ANALYSIS_FAILED`
- ERROR·요청 실패 → 200 `FAILED` + `REQUEST_FAILED`. `UPDATING`·`FAILED`에 같은 공고의 이전 기록이 있으면 그 결과를 `freshness: PREVIOUS`로 함께 준다
- 내 신청 구분은 `notice_specific_response.apply_track_id`(A6 -358이 씀)다. 있으면 판정 요청 `my_apply_track_id`로 보내고 `defaultTrack`을 `MY_TRACK`으로 고른다
- `tracks[].assessmentId` = `"{assessment_record_id}:{trackId}"`. 기록이 없으면 null. A3·A4·A7은 이 값을 나눠 기록과 신청 구분을 찾는다
- `blockingConditions`는 NO_MATCH일 때만, 판정 응답 `identification.display`(-284)에서 만든다. `itemCode`는 신청자 유형이 명세 A3 목록에 있으면 그 값, 아니면 `OTHER_{유형}`
- `autoTransferTrackId`는 추출이 전환 대상 id를 채우기 전까지 null이다(-352)

## 조건별 판정 API (A3, -251)

`GET /api/me/assessments/{assessmentId}/conditions`. 계약은 명세 A3. 판정 API를 부르지 않고 판정 기록 JSON만 읽는다.

- `assessmentId`(`"{기록 id}:{trackId}"`)는 `AssessmentId`가 나누고, `AssessmentRecordLookup`이 본인 기록과 그 안의 신청 구분을 찾는다. 모양이 틀리면 400, 없음·본인 아님·신청 구분 없음은 모두 404 `ASSESSMENT_RECORD_NOT_FOUND`(남의 기록이 있는지 드러내지 않음)
- `conditions`는 계약·입주 단계(`stage` `CONTRACT`·`MOVE_IN`)를 뺀 조건, 그 둘은 `postApplyConditions`
- `scope`: `scope_unit`이 RANK면 순위 조건, 그 밖(없음·TIER·OTHER)은 `COMMON`(명세·FE에 TIER 칸이 아직 없음)
- `itemCode` = 판정 응답 `topic_code`(-284). 그 이전 기록이면 null
- `causeMembers`·`missingFields`의 관계는 기록을 만든 판정 요청의 세대원으로 되돌린다. 요청에 없는 id면 `HOUSEHOLD_MEMBER`, `M1.칸`처럼 앞부분이 세대원 id가 아니면 본인 칸(`relation: null`)
- `linkAction`: NEEDS_INPUT이면 빠진 칸, 사유 USER_UNKNOWN의 NEEDS_REVIEW면 모름 칸의 질문 id로 `INPUT`(-309, `QuestionLinks`), 그 밖은 `VIEW_EVIDENCE`. `checkGuide`는 첫 질문의 「어디서 확인하나요?」, 질문이 없으면 null
- `basis`: 공고일·정정 여부는 기록의 공고 버전, `latestNoticeDate`는 그 버전이 현재 버전이 아닐 때 현재 버전 공고일, `profileUpdatedAt`은 `member.profile_updated_at`
- `rankGroups`: `scope_units` 중 RANK, `isBest` = `best_scope_unit`

## 순위·가점 API (A4, -356)

`GET /api/me/assessments/{assessmentId}/ranking`. 계약은 명세 A4. 경로·권한·404는 A3과 같다(`AssessmentRecordLookup`).

- `rank.state`·`value`: 기록의 신청 구분 순위. `value`는 RANKED일 때만. 기록에 순위가 없으면 `NO_RANK_STEP`
- `basisConditions`: `rank.basis_rule_ids`를 같은 신청 구분 조건에서 찾은 `{conditionId, itemCode, sourceLabel}`. 조건에 없는 규칙 id는 뺀다
- `pendingHigherRanks`: `scope_units` 중 NEEDS_INPUT인 RANK 묶음 가운데 지금 순위보다 높은 것(순위 미정이면 전부). 묶음마다 `fields_to_ask`의 purpose RANK·같은 순위 칸(`FIELD`·`MEMBER_FIELD`)을 `{field, relation}`으로
- `points`(-275, `PointsAssembler`): 판정 응답 가점이 없거나 `applicable: false`면 null. 항목 id = 항목 코드, 점수는 SCORED일 때만, `reasonCode`는 UNDETERMINED의 대표 사유, `missingFields`는 A3과 같은 관계 규칙(같은 칸은 하나로), 빠진 칸이 있으면 `linkAction` INPUT. `proofDocumentNames`는 기록의 공고 버전·차수 서류 요건의 원문 이름(`NoticeTrackQueryRepository.findDocRequirementLabels`, `payload_json.source_label`)

## 내 판정 근거 API (A7, -301)

`GET /api/me/assessments/{assessmentId}/evidences?subjectType=&subjectId=`. 경로·권한·404는 A3과 같다(`AssessmentRecordLookup`). `AssessmentEvidenceService`가 기록의 그 신청 구분에서 근거 조항 id를 고르고(조건·계약 단계 조건·순위·가점 항목), 조항·파일 조립과 `isPreviousNotice`는 공고 모듈 `NoticeEvidenceService.createEvidences`가 한다. 잘못된 대상은 400 `INVALID_SUBJECT`, 그 판정에 없는 대상은 404 `SUBJECT_NOT_FOUND`(`JudgmentExceptionHandler`).

## 내 신청 구분 지정 API (A6, -358)

`PUT /api/me/notices/{noticeId}/my-track`, 본문 `{"trackId": ...}`, 응답 `{trackId, isMyTrack: true}`. 계약은 명세 A6. 판정 API를 부르지 않는다.

- 공고의 현재 버전·그 버전의 지금 규칙 차수(`notice_version.rule_revision`)에 있는 신청 구분만 저장한다. 찾기는 `notice` 모듈 `NoticeTrackQueryRepository.findCurrentTrack`
- 지금 버전에 없고 같은 공고의 다른 버전·차수에 있었으면 409 `TRACK_NOT_AVAILABLE`, 어디에도 없으면 404 `NOTICE_NOT_FOUND`(메시지 "공고에 없는 신청 구분입니다.", 명세 오류 코드를 늘리지 않음)
- 저장: `notice_specific_response`(회원·공고당 한 행)에 upsert. 신청 구분과 그 기준 버전·차수만 덮어쓰고 답(`answers_json`) 등은 그대로 둔다. 행이 없으면 `answers_json = {}`로 만든다
- `NO_MATCH`도 저장한다(경고는 FE). `If-Match` 없음, 마지막 저장을 따른다(-352)
- 토큰의 회원 행이 없으면 401 `UNAUTHORIZED`(FK 오류 대신)
- 지정을 바꾸면 판정 요청 본문이 바뀌어 다음 A1은 404 `ASSESSMENT_NOT_FOUND`, A2로 다시 판정한다

## 기존 공고 버전 판정 (-176, HTTP 경로 없음)

`NoticeJudgmentService.getNoticeJudgment(memberId, noticeVersionId)`. 예전 `GET /api/notices/{noticeVersionId}/judgment`(헤더 `X-User-Id`, 인증 없이 공개)가 부르던 메서드다. FE가 A1·A2로 옮겨(-325·-316) 부르는 곳이 없어 HTTP 경로는 -355에서 지웠다. 메서드와 화면 문장 조립(`TrackJudgmentAssembler` 등)은 판정 기록 재사용 규칙의 DB 테스트(`NoticeJudgmentRecordTest`)가 이 메서드로 돌아서 남겨 두었다. 그 테스트를 A1·A2로 옮긴 뒤 함께 지운다(후속).

- 판정 상태와 상관없이 결과를 돌려준다. 실패도 예외가 아니라 `judgmentStatus`다
- DB에 없는 공고 버전 id는 `NoticeVersionNotFoundException`이다
- 결과 칸(`notice`·`tracks`·`fieldsToAsk`)은 `JUDGED`일 때, 또는 `UPDATING`·`FAILED`인데 이전 기록이 있을 때(`previousResult: true`)만 채운다. 실패·미지원에 "지원 불가"가 나오지 않게 한다
- `judgedAt`(결과를 계산한 시각)·`usesApplyDate`(신청일 기준 = "오늘 신청 기준")는 결과 칸이 있을 때만 채운다
- `unitCountLabel`: "지원 가능 n / 전체 m". 모집단위가 하나면 null(-280)
- `previousBasisLabel`: 이전 기준 결과의 "MM.DD 공고 기준"(그 기록 공고 버전의 `notice_date`). 공고일을 모르면 null(-280)

| `judgmentStatus` | 언제 |
| --- | --- |
| `JUDGED` | 판정 API JUDGED, 또는 재사용한 기록 |
| `NOT_EVALUATED` | 회원 없음 또는 온보딩 미완료. 판정 API를 부르지 않는다 |
| `UPDATING` | NOT_READY(공개된 규칙 없음) |
| `NOT_SUPPORTED` | `judgment_enabled` false(판정 API를 부르지 않음) 또는 판정 API NOT_SUPPORTED |
| `FAILED` | ERROR(`failureReason` = `JUDGMENT_ERROR`) 또는 요청 실패(`CONNECTION`·`OVERLOADED`·`TIMEOUT`·`BAD_RESPONSE`) |

사람 스냅샷과 내 신청 구분은 A1·A2와 같은 출처다(아래 「회원 프로필 → 판정 요청」).

### 경로 화면 값 (-280)

`tracks[].view`는 02 경로 결과 변형 하나에 필요한 값이다. `TrackJudgmentAssembler`가 판정 응답에서 만들고, 문장은 `JudgmentPhrases`의 정해진 틀로만 만든다(LLM 없음, -270 D18).

| `result` | 채우는 칸 | 예 |
| --- | --- | --- |
| `ELIGIBLE` | `rankCardOpen: true`, `otherRankHint` | "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인" |
| `NEEDS_INPUT` | `metConditions`(종합 반영 충족 조건), `askCount` | "추가 확인이 필요해요 (3)" |
| `NEEDS_REVIEW` | `reviewReason`(사유 코드 → U4 3절 문구) | "공고문에서 이 기준을 찾지 못했어요" |
| `INELIGIBLE` | `unmetCondition`(결과를 낸 NOT_MET 조건 하나) | "충족하지 못한 조건: …" |

- `headline` = `summary` + " · " + `otherRankHint`(있을 때)
- 다른 순위 안내: 예상 순위보다 높은 순위 묶음이 NEEDS_INPUT이면 그중 가장 높은 순위의 물을 칸으로 만든다. NEEDS_REVIEW 묶음은 안내하지 않는다
- 칸 이름(`AskFieldLabeler`): ai 임시 칸 목록(`extract/columns.py`)을 줄인 이름. 세대원 칸은 요청 `members[].relation`으로 대상을 붙인다(PARENT → "부모 소득"). 없으면 질문 문구 → 칸 키

### 다건 조회 (-280)

`NoticeJudgmentService.findNoticeJudgmentSummaries(userId, noticeVersionIds)`. 01 목록(-170)·Home(-247)이 부를 내부 메서드이고 API는 아직 없다.

353의 A11·A13은 `findNoticeJudgmentSummaries(memberId, noticeVersionIds)`로 JWT 회원 ID를 넘긴다.
DB에서 해당 회원의 카카오 subject를 조회해 같은 임시 프로필·다건 판정 로직을 사용한다.
외부 `X-User-Id`로 다른 프로필을 선택하지 않는다. 기존 문자열 진입점은 내부 호출 호환을 위해 유지한다.

- 받은 순서대로 `NoticeJudgmentSummary`(상태·대표 결과·`unitCountLabel`·경로 요약)를 돌려준다. DB에 없는 공고 버전은 뺀다
- 판정을 연 공고만 묶음 요청 한 번으로 보낸다. 실패한 공고만 결과 칸 없이 `FAILED`다
- 기록 재사용·저장·이전 결과는 하지 않는다(-249: 목록·Home은 이전 결과를 보이지 않음)
- 353부터 `tracksSummary[].idStatus`는 상세와 같은 네 식별 상태를 선택 칸으로 제공한다.
  Python의 `tracks_summary[].id_status`를 그대로 옮기며 기존 칸이 없는 응답도 받는다.
  공고 목록은 이 값으로 유형 칩의 사용자 해당 여부를 계산하고 자격 결과로 유형을 추정하지 않는다.

## 추가 질문 API (A22·A23, -309)

`GET /api/me/notices/{noticeId}/additional-questions`, `PUT /api/me/notices/{noticeId}/additional-questions/{questionId}/answer`. 계약은 명세 A22·A23과 「A22·A23 BE 구현(-309)」.

- 질문 정의는 member 모듈 `QuestionCatalog`(카탈로그 `questions[]`, 서버 시작 때 읽음)다. `QuestionResolver`가 지금 기준 판정 기록의 공고 단위 물을 칸(`FIELD`·`MEMBER_FIELD`)을 질문 인스턴스로 바꾸고, A1·A3·A4 `linkAction.questionIds`도 같은 계산기로 채운다. 판정 기록을 고르는 규칙은 A1과 같다(`NoticeAssessmentService.findCurrentAssessment`)
- 공통 답(`PROFILE`)은 member 모듈 공개 쓰기 `ProfileAnswerWriter`가 프로필 표·자녀·세대원 행에 저장한다(뒤 칸 상태·출처 키·입력 버전 포함). 값 검사는 `QuestionAnswerConverter`
- 공고 전용 답(`NOTICE_ONLY`)은 `NoticeAnswerRepository`가 `notice_specific_response.answers_json`에 공고 버전과 함께 저장한다. 입력 버전은 올리지 않는다(-309 D5). 재사용 키에 판정 요청 본문이 들어가므로 그 공고만 다시 판정된다
- A23은 저장한 뒤 A2(`createAssessment`)로 다시 판정해 남은 질문 id를 준다(-309 D1). 저장과 판정은 트랜잭션을 나눈다(판정 API 호출 동안 DB 잠금 없음). 판정이 실패해도 저장은 성공이다

## 판정 기록·재사용 (-236)

판정 계산은 Python, 기록·재사용 판단은 Java다. 판정 API가 JUDGED로 답한 실행만 `housing.assessment_record`에 한 행으로 남긴다(UPDATE 금지 트리거). ERROR·요청 실패는 남기지 않는다.

- **판정 개방**: 공고의 `supply_type_mapping.judgment_enabled`가 false(매핑 없음 포함)면 판정 API를 부르지 않고 기록도 쓰지 않는다. 과거 기록은 지우지 않으며, true로 바뀌면 다음 조회에서 새로 판정한다. 개발·테스트에서는 이 칼럼을 SQL로 바꾼다
- **재사용 키**(`ReuseKeyCalculator`): 회원·입력 버전, 공고 버전 id·`rule_revision`·`schema_version`, 엔진 버전, 판정 요청 본문(`request_id`·`judge_date` 제외)의 SHA-256. 조회 전에는 DB 값과 설정 `oinkoink.judgment.engine-version`으로, 저장할 때는 응답 `judged` 값으로 만든다
- **시간 범위**: 기록의 `judged.uses_apply_date`가 true면 `assessed_on_kst`가 오늘(서울)인 기록만 재사용한다. 그 밖은 제한이 없다
- **이전 기준 결과**: NOT_READY(`UPDATING`)·실패(`FAILED`)면 같은 회원·같은 공고(버전 무관)의 가장 최근 기록을 `previousResult: true`로 함께 내린다
- **기록 칸**(`AssessmentRecordMapper`): context = judged·공고 대표 결과·공고 단위 물을 칸·applies, input = 보낸 요청 그대로(-270 D32), condition 결과 = 경로별 결과 전체, rank/score = 경로별 순위/가점. 재사용 응답은 이 칸에서 다시 만든다

`JudgmentTargetReader`는 -168(회원·입력 버전)·-233(ai 스키마 조회 계층)이 생기기 전까지 쓰는 임시 조회기다.
