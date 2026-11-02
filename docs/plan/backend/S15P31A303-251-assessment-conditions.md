# S15P31A303-251 — 선택 신청 구분 조건별 판정 조회 API (A3)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-251
- 브랜치: `feat/S15P31A303-251-assessment-conditions`
- 완료 기준:
  - [ ] A3 API가 명세 5장 응답 모양으로 동작
  - [ ] `causeMembers`·`missingFields` relation 변환, `basis` 값
  - [ ] 테스트 작성·통과, FE -325 조건별 판정이 실 API로 동작

티켓 본문은 11/02 이름 변경 전이다. 지금 명세 이름을 따른다: `/api/me/assessments/{assessmentId}/conditions`, `assessmentId`, `ASSESSMENT_RECORD_NOT_FOUND`, `linkAction`.

## 왜 필요한가

FE는 신청 자격 단계(-200·-325)를 A3로 부르도록 연동해 두었다(지금은 목 응답). A1·A2(-355)가 신청 구분별 `assessmentId`를 내리기 시작했으니, 그 판정 기록에서 조건별 결과를 명세 5장 모양(코드·비교 재료, 문장 없음)으로 읽어 준다.

## 설계

### 경로·권한

- `GET /api/me/assessments/{assessmentId}/conditions`, JWT 필요(`/api/me/**`)
- `assessmentId` = `"{판정 기록 id}:{trackId}"`(-352). 모양이 틀리면 400(입력 검사). 나눈 기록이 없거나, 본인 기록이 아니거나, 그 기록에 신청 구분이 없으면 `404 ASSESSMENT_RECORD_NOT_FOUND`
- 판정 API를 부르지 않는다. 판정 기록(`assessment_record`) JSON만 읽는다
- `assessmentId` 나누기·기록 찾기·권한 확인은 A4(-356)·A7(-301)이 같이 쓰도록 한 클래스(`AssessmentRecordLookup`)에 둔다

### 응답 출처

| 필드 | 출처 |
| --- | --- |
| `basis.noticeDate` | 기록의 공고 버전 `notice_version.notice_date`. 원문에서 못 찾았으면 `null`(FE 타입은 non-null이라 FE에 알림) |
| `basis.correctionApplied` | 기록의 공고 버전이 정정 버전인지(`version_no` > 1) |
| `basis.baseDates` | 기록 `judged.base_dates` |
| `basis.todayApplyBasis` | 기록 `judged.uses_apply_date` |
| `basis.profileUpdatedAt` | `member.profile_updated_at` |
| `basis.latestNoticeDate` | 기록의 공고 버전이 현재 버전이 아니면 현재 버전의 `notice_date`, 아니면 `null` |
| `rankGroups[]` | 신청 구분 `scope_units` 중 `kind = RANK`. `isBest` = `best_scope_unit`과 같은지 |
| `conditions[]` | 신청 구분 `conditions` 중 계약·입주 단계(`stage` = `CONTRACT`·`MOVE_IN`)가 아닌 것 |
| `postApplyConditions[]` | 계약·입주 단계 조건. `conditionId`·`itemCode`·`sourceLabel`·`evidenceCount` |

`conditions[]` 한 줄:

| 필드 | 출처 |
| --- | --- |
| `conditionId` | `rule_id` |
| `scope` | `scope_unit`이 `RANK`면 `{kind: RANK, rank}`, 없으면 `{kind: COMMON, rank: null}`. `TIER`·`OTHER`는 명세·FE에 칸이 없어 `COMMON`으로 둔다(열린 질문 2) |
| `itemCode` | `topic_code`(-284). 칸이 없던 기록이면 `null` → 열린 질문 1 |
| `subjectLabel`·`sourceLabel`·`target` | `display` |
| `result`·`reasonCode`·`tags` | `result`·`main_reason`·`tags` |
| `comparison`·`parts` | `ComparisonMapper`(-355)로 `display`에서 |
| `causeMembers` | `display.member_ids` → 기록 요청의 세대원 `relation`. 요청에 없는 id면 `HOUSEHOLD_MEMBER`(-352) |
| `missingFields` | `missing_fields`. `M1.칸`처럼 앞부분이 요청 세대원 id면 `{field, relation}`, 아니면 `{field: 전체, relation: null}`(-352) |
| `linkAction` | `NEEDS_INPUT`면 `{INPUT, []}`(질문 id는 -309), 그 밖에는 `{VIEW_EVIDENCE, []}`(조건마다 근거 조항이 1개 이상) |
| `checkGuide` | 항상 `null`(-352, 출처는 -309) |
| `evidenceCount` | `evidence_clause_ids` 개수 |

## 할 일 — 파일 단위

- `judgment/application/AssessmentId.java`: `"{기록 id}:{trackId}"` 만들기·나누기(A1의 문자열 조립도 이걸 쓰게 바꿈)
- `judgment/application/AssessmentRecordLookup.java`: 기록 찾기·본인 확인·신청 구분 찾기 → 없으면 `AssessmentRecordNotFoundException`
- `judgment/application/AssessmentConditionService.java`: A3 흐름
- `judgment/application/ConditionAssembler.java`: 명세 5장 조립(조건·계약 단계·순위 묶음·세대원 변환)
- `judgment/application/dto/response/`: `ConditionsResponse`(`basis`·`rankGroups`·`conditions`·`postApplyConditions`), `AssessmentCondition`, `CauseMember`, `MissingField`, `CheckGuide`
- `judgment/application/AssessmentRecordNotFoundException.java`, `presentation/JudgmentExceptionHandler`: 404 `ASSESSMENT_RECORD_NOT_FOUND`
- `judgment/presentation/AssessmentConditionApi`·`Controller`·`Examples`(또는 기존 A1·A2 Api에 메서드 추가 — 구현 때 더 단순한 쪽)
- `notice/application/NoticeTrackQuery`·`infrastructure/JdbcNoticeTrackQuery`: 공고 버전의 공고일·정정 여부·현재 버전 공고일 조회 추가
- `judgment/infrastructure/persistence/JudgmentTargetReader`: `profile_updated_at` 조회 추가
- `judgment/README.md`: A3 단락
- 테스트:
  - `ConditionAssemblerTest`: 계약 단계 분리, `scope`, `rankGroups`·`isBest`, `causeMembers`·`missingFields` 변환(요청에 없는 id 포함), `linkAction`, `evidenceCount`, `itemCode`
  - `AssessmentIdTest`: 만들기·나누기·잘못된 모양
  - DB 테스트(-355 픽스처 재사용): A2 저장 후 A3, 남의 기록·없는 기록·없는 신청 구분 404, `basis`(공고일·정정·최신 공고일·프로필 수정 시각)
  - 컨트롤러 테스트: JSON 모양, 404 코드, 잘못된 id 400

## 검증 — 단계 → 확인 방법

- `./gradlew build`(`backend/`, Docker Desktop 켬): checkstyle·NullAway·테스트
- FE -325 실 API 표시: -355와 같은 이유(로그인 회원·판정을 연 공고 없음)로 못 하면 결과 문서에 적는다

## 하지 않을 것

- 판정 엔진 호출, 판정 기록 저장(A3는 읽기만)
- 질문 id(-309), `checkGuide` 출처(-309), 근거 조회(A7, -301), 순위·가점(A4, -356)
- 만 나이 계산(FE가 `baseDate`로 계산)
- 기존 `NoticeJudgmentService` 정리(-355 후속)

## 열린 질문

11/02 사용자 확인: 두 가지 모두 제안대로 진행한다.

1. **`itemCode`가 없는 기록** — -284 이전에 저장된 기록에는 `topic_code`가 없어요. 이때 `null`로 둘까요, 아니면 규칙 `natural_key` 마지막 조각을 DB에서 읽어 채울까요? 제안: `null`(개발 DB에 판정 기록이 거의 없고, 재판정하면 채워짐). FE 타입은 non-null 문자열이라 FE에 알려야 해요.
2. **`scope.kind`가 `TIER`·`OTHER`인 조건** — 명세·FE는 `COMMON`·`RANK`만 알아요. 제안: `COMMON`으로 내리고 결과 문서에 적기. 명세에 `TIER`를 더할 일은 실제 데이터에서 나오면 그때.
