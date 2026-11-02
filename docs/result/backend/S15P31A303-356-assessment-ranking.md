# S15P31A303-356 — 선택 신청 구분 순위·가점 조회 API (A4)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-356
- 브랜치: `feat/S15P31A303-356-assessment-ranking` (develop `b584f62`에서 분리, -353 머지 뒤 `f13cc62`로 rebase)
- 계획서: [S15P31A303-356-assessment-ranking.md](../../plan/backend/S15P31A303-356-assessment-ranking.md)
- 한 줄 요약: `GET /api/me/assessments/{assessmentId}/ranking`을 명세 6장 모양으로 만들었다. 판정 기록에서 예상 순위, 순위를 정한 조건, 정보가 부족해 아직 확인하지 못한 더 높은 순위(칸·세대원 관계 포함)를 내린다. 가점(`points`)은 엔진 가점 계산 전이라 늘 `null`이고, 가점 옮기기는 -275 할 일 7로 넘겼다. 백엔드 빌드(테스트 187건)가 통과했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `judgment/application/AssessmentRankingService` | A4 흐름. 기록 찾기는 `AssessmentRecordLookup`(-251) |
| `judgment/application/RankingAssembler` | `rank`·`basisConditions`·`pendingHigherRanks` 조립. 세대원 관계는 `ConditionAssembler.findRelations` |
| `judgment/application/dto/response/RankingResponse` | 명세 6장 응답. `points`·`items` 모양도 미리 둠(-275에서 채움) |
| `judgment/presentation/AssessmentApi`·`AssessmentController`·`AssessmentExamples` | A4 경로 추가 |
| `judgment/README.md` | A4 단락, 패키지 표 |
| `docs/api/notice-analysis-api.md` | 6장 `pendingHigherRanks` 모양·규칙, 가점 `null` 규칙 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `RankingAssemblerTest`(3) | RANKED의 `basisConditions`(조건에 없는 규칙 id 빠짐)·더 높은 순위만·칸 종류 거르기·세대원 관계, 순위 미정이면 전부, LOTTERY 값 없음·순위 없음 → `NO_RANK_STEP` |
| `AssessmentConditionServiceTest`(+1, DB) | A2로 만든 기록으로 A4: U4-08의 3순위·2순위 확인 전·근거 3개·`points` null, 남의 기록 404 |
| `AssessmentControllerTest`(+2) | A4 JSON 모양, 404 코드 |
| `OpenApiDocumentationTest`(수정) | 경로 수 10(-353 목록 3개 포함), A4 요약 |

## 3. 코드

- **`value`는 RANKED일 때만**: 엔진은 LOTTERY 등에도 값을 둘 수 있지만 FE 타입·명세가 "RANKED일 때만 순위"라 그 밖에는 `null`로 준다.
- **`pendingHigherRanks`**: FE 타입 `{rank, missingFields}`에 맞췄다. 묻는 칸 중 사실 칸(`FIELD`·`MEMBER_FIELD`)만 `missingFields`로 옮기고, 자가 확인 질문·선택값·이력은 뺀다(FE `MissingField`는 `field`가 필수). 같은 칸·관계는 한 번만 넣는다(세대원 둘이 모두 부모면 "부모 소득" 하나).
- **`points`는 늘 `null`**(계획서 열린 질문 1, 사용자 결정): 지금 엔진은 가점을 내지 않고, -275에서 계약이 항목 단위로 바뀐다. 지금 규칙 단위 계약을 옮기면 곧 다시 고쳐야 해서 -275 할 일 7(Java DTO 변경·A4 `points` 채우기·증빙 서류 이름 조회)로 넘겼다. -275 Jira 본문에 추가했다.
- **세대원 id가 다르면 관계를 모른다**: DB 테스트의 가짜 판정 응답(U4-08)은 세대원 id가 `M1`·`M2`인데 개발용 프로필 요청은 `M-1`·`M-2`라 `HOUSEHOLD_MEMBER`가 된다. 실제 엔진은 요청의 id를 그대로 돌려주므로 운영에서는 맞는다. 관계 되돌리기는 단위 테스트로 본다.

### 가독성 검토 (`docs/conventions/backend/readability.md`, -353에서 추가)

- `AssessmentApi.getRanking`: 문서 애너테이션을 속성별 한 줄로, 파라미터 애너테이션을 한 줄씩 나눴다. 응답 코드마다 스키마·예시가 어디에 붙는지 줄 단위로 보인다.
- `RankingResponse`: 값이 많은 `PointsItem`(11개)은 필드별 한 줄이다. `Rank`·`Points`의 null(`value`·`maxTotal`)은 `@param`에 언제 null인지 적었다.
- `RankingAssembler.createRank`: 순서가 순위 없음 처리 → 값 → 근거 조건 → 더 높은 미확인 순위 → 근거 수로 읽힌다. 세대원 관계는 A3과 같은 `ConditionAssembler.findRelations`를 쓴다.
- 남은 한계: 같은 파일의 A3 선언(-251)과 `NoticeAssessmentApi`(A1·A2)는 예전 한 줄 형식이다. 이번 범위가 아니라 고치지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (`backend/`, Docker Desktop 켬, develop `b584f62` 기준) | 성공. checkstyle·NullAway 컴파일·테스트 187건(실패 0, 건너뜀 0) |
| `./gradlew clean build` (rebase 뒤 develop `f13cc62` 기준, 가독성 수정 포함) | 성공. 테스트 248건(실패 0, 건너뜀 0). 그 전 한 번은 중간에 멈춘 빌드가 남긴 테스트 결과 파일 때문에 `NoSuchFileException`으로 실패해 `clean`으로 다시 돌림 |
| 처음 `./gradlew build` | DB 테스트 1건 실패: 위 세대원 id 차이로 관계가 `HOUSEHOLD_MEMBER`. 기대값을 고치고 이유를 주석으로 남김 |
| FE 순위·가점 카드 실 API 표시 | 하지 않았다. -355·-251과 같은 이유(로그인 회원·판정을 연 공고 데이터 없음) |

- 최신 기준 브랜치 반영: -353 머지 뒤 develop `f13cc62`로 rebase. `OpenApiDocumentationTest` 경로 수 충돌(우리 7, -353 9)을 10으로 맞췄다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] FE 순위·가점 카드가 실 API로 표시: 확인하지 못했다. 가점 카드는 -275 전까지 `points: null`이라 FE가 "가점제 없음"으로 보일 수 있다.

그 밖:

- 가점(`points`)은 -275 할 일 7에서 채운다.
- FE 타입과 다른 점: `basisConditions[].itemCode`가 `null`일 수 있다(-284 이전 기록).

전달 상태: 미커밋, 미push, MR 없음.
