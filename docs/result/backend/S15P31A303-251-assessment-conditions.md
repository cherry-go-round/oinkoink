# S15P31A303-251 — 선택 신청 구분 조건별 판정 조회 API (A3)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-251
- 브랜치: `feat/S15P31A303-251-assessment-conditions` (develop `04beb0d`에서 분리)
- 계획서: [S15P31A303-251-assessment-conditions.md](../../plan/backend/S15P31A303-251-assessment-conditions.md)
- 한 줄 요약: `GET /api/me/assessments/{assessmentId}/conditions`를 명세 5장 모양으로 만들었다. 판정 기록 JSON만 읽어 조건 줄(비교 재료·세대원 관계·빠진 칸)·순위 묶음·적용 기준·계약 단계 조건을 내린다. `assessmentId` 나누기와 본인 기록 찾기는 A4·A7이 같이 쓰도록 꺼냈다. 백엔드 빌드(테스트 181건)가 통과했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `judgment/application/AssessmentId` | `"{기록 id}:{trackId}"` 만들기·나누기. A1 조립(`AssessmentAssembler`)도 이걸 쓰게 바꿈. 경로 검사 모양 `PATTERN` |
| `judgment/application/AssessmentRecordLookup` | 본인 기록·신청 구분 찾기(A3·A4·A7 공용). 없음·남의 기록·신청 구분 없음 → `AssessmentRecordNotFoundException` |
| `judgment/application/AssessmentConditionService` | A3 흐름, `basis` 만들기 |
| `judgment/application/ConditionAssembler` | 조건 줄·계약 단계 조건·순위 묶음, 세대원 관계 되돌리기 |
| `judgment/application/AssessmentRecordNotFoundException` | 404 업무 예외 |
| `judgment/application/dto/response/ConditionsResponse`·`AssessmentCondition` | 명세 5장 응답. `LinkAction`에 `viewEvidence()` 추가 |
| `judgment/presentation/AssessmentApi`·`AssessmentController`·`AssessmentExamples` | A3 HTTP 계약·문서·예시 |
| `judgment/presentation/JudgmentExceptionHandler` | `ASSESSMENT_RECORD_NOT_FOUND` 404, 새 컨트롤러에도 적용 |
| `notice/application/NoticeTrackQuery`·`infrastructure/JdbcNoticeTrackQuery` | `findVersionDates`(버전 공고일·정정 여부·현재 버전 공고일) 추가 |
| `judgment/infrastructure/persistence/JudgmentTargetReader` | `findProfileUpdatedAt` 추가 |
| `judgment/README.md` | A3 단락, 패키지 표 |
| `docs/api/notice-analysis-api.md` | 5장 `noticeDate`·`profileUpdatedAt` null, `scope` TIER, `itemCode` null, `linkAction` 규칙 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `ConditionAssemblerTest`(6) | 조건 줄 코드·비교 재료·근거 수, NEEDS_INPUT의 `causeMembers`(요청에 없는 id → `HOUSEHOLD_MEMBER`)·`missingFields`(세대원 id일 때만 나눔)·`INPUT`, 계약·입주 단계 분리, TIER → COMMON, `rankGroups`·`isBest`, `AssessmentId` 모양 |
| `AssessmentConditionServiceTest`(4, DB) | A2로 기록을 만든 뒤 A3, `basis`(공고일·정정·최신 공고일·프로필 수정 시각), 남의 기록·없는 신청 구분·없는 기록·잘못된 id 404 |
| `AssessmentControllerTest`(3) | JSON 모양, 404 코드, 잘못된 id 400 |
| `OpenApiDocumentationTest`(수정) | 경로 수 6, A3 요약 |

## 3. 코드

- **계약·입주 단계 조건 분리**: 티켓은 "계약 단계 조건(counted=false)"이라 적었지만 엔진의 `counted`는 보조(AUXILIARY) 조건도 false다. 보조 조건은 신청 자격 줄에 남아야 해서 `stage`(`CONTRACT`·`MOVE_IN`)로 갈랐다.
- **404 하나로 묶음**: 없는 기록·남의 기록·기록에 없는 신청 구분을 같은 `ASSESSMENT_RECORD_NOT_FOUND`로 준다. 남의 판정 기록 id가 있는지 드러내지 않으려는 것이다. 모양이 틀린 id는 경로 검사에서 400이다.
- **`scope`**: `scope_unit`이 RANK이고 값이 숫자면 순위 조건, 그 밖은 `COMMON`(계획서 열린 질문 2). 순위 묶음도 숫자 순위만 낸다.
- **`itemCode`**: 판정 응답 `topic_code`(-284)를 그대로. 그 이전 기록이면 `null`(계획서 열린 질문 1). `natural_key`를 DB에서 다시 읽지 않는다.
- **`linkAction`**: NEEDS_INPUT이면 `INPUT`(질문 id는 -309), 그 밖은 `VIEW_EVIDENCE`. 계약상 조건마다 근거 조항이 1개 이상이라 `NONE`을 쓸 일이 없다.
- **`basis.profileUpdatedAt`**: `member.profile_updated_at`. 이 칸은 DB 트리거가 프로필 JSON이 바뀔 때만 고치므로, 지금처럼 개발용 프로필 파일(`DevProfileStore`)을 쓰는 동안은 실제 판정 입력과 어긋날 수 있다.
- **세대원 관계 되돌리기**는 -280의 `TrackJudgmentAssembler.findRelations`와 같은 규칙을 `ConditionAssembler`에 두었다. 옛 조립 코드는 -355 후속에서 지울 예정이라 옛 쪽을 공용으로 키우지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (`backend/`, Docker Desktop 켬) | 성공. checkstyle·NullAway 컴파일·테스트 181건(실패 0, 건너뜀 0) |
| 처음 `./gradlew build` | 실패 2건을 고쳤다: 프로필 수정 시각을 SQL로 바꿔도 트리거가 다시 정해서 기대값을 DB 값으로 바꿈, OpenAPI 경로 수(5 → 6) |
| FE -325 조건별 판정 실 API 표시 | 하지 않았다. -355와 같은 이유(로그인 회원·판정을 연 공고 데이터 없음) |

- 최신 기준 브랜치 반영: develop `04beb0d`에서 분리. 커밋 전에 다시 확인한다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] FE -325 조건별 판정이 실 API로 동작: 확인하지 못했다.

FE에 알릴 것(FE 타입과 다른 점):

- `basis.noticeDate`·`basis.profileUpdatedAt`이 `null`일 수 있다(FE 타입은 non-null)
- `conditions[].itemCode`·`postApplyConditions[].itemCode`가 `null`일 수 있다(-284 이전 기록)
- `linkAction`은 항상 온다(`null` 아님)

노션 명세에 반영할 것(저장소 명세 5장과 같게): `noticeDate`·`profileUpdatedAt` null, `scope` TIER·OTHER → COMMON, `itemCode` null(-284 이전 기록), `linkAction` 규칙.

전달 상태: 미커밋, 미push, MR 없음.
