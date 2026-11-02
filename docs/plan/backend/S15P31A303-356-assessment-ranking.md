# S15P31A303-356 — 선택 신청 구분 순위·가점 조회 API (A4)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-356
- 브랜치: `feat/S15P31A303-356-assessment-ranking`
- 완료 기준:
  - [ ] A4 API가 명세 6장 응답 모양으로 동작
  - [ ] 테스트 작성·통과, FE 순위·가점 카드가 실 API로 표시

티켓 본문은 11/02 이름 변경 전이다. 지금 명세 이름을 따른다: `/api/me/assessments/{assessmentId}/ranking`, `ASSESSMENT_RECORD_NOT_FOUND`, `linkAction`.

## 왜 필요한가

FE 순위·가점 단계(-202·-326)가 A4를 부르도록 연동돼 있다(지금은 목 응답). A3(-251)과 같은 방식으로 판정 기록에서 예상 순위·가점을 읽어 명세 6장 모양으로 준다.

## 설계

- 경로·권한·오류는 A3과 같다. `AssessmentRecordLookup`(-251)으로 본인 기록과 신청 구분을 찾고, 없으면 404 `ASSESSMENT_RECORD_NOT_FOUND`, 모양이 틀리면 400. 판정 API를 부르지 않는다.
- 같은 `AssessmentApi`·`AssessmentController`에 메서드를 더한다.

### `rank`

| 필드 | 출처 |
| --- | --- |
| `state`·`value` | 기록의 신청 구분 `rank`. 엔진이 `rank`를 비워 두었으면(계약상 드묾) `NO_RANK_STEP`·`null` |
| `basisConditions[]` | `rank.basis_rule_ids`를 같은 신청 구분 `conditions`에서 찾아 `{conditionId, itemCode(topic_code), sourceLabel}`. 조건에 없는 규칙 id는 뺀다 |
| `pendingHigherRanks[]` | `scope_units` 중 RANK이고 결과가 `NEEDS_INPUT`이며, 지금 순위보다 높은(숫자가 작은) 묶음. 순위가 정해지지 않았으면(RANKED 아님) NEEDS_INPUT인 RANK 묶음 전부. 각 묶음의 `missingFields`는 신청 구분 `fields_to_ask` 중 purpose `RANK`이고 같은 `scope_unit`인 칸(`FIELD`·`MEMBER_FIELD`)을 `{field, relation}`으로(세대원 관계는 A3과 같은 규칙). FE 타입 `{rank, missingFields}`에 맞춘다 |
| `evidenceCount` | `rank.evidence_clause_ids` 개수 |

### `points`

판정 엔진이 아직 가점을 계산하지 않는다(-275). 지금 엔진 응답의 `points`는 늘 비어 있고, -275에서 항목 단위로 계약이 바뀐다(`item_code`·`max_points`·`missing_fields`·`reasons` 추가, -270 C3). 그래서:

- `points`는 판정 응답 `points`가 없거나 `applicable: false`면 `null`(FE: "가점제가 없으면 null")
- 가점 항목 옮기기·증빙 서류 이름 조회·Java 가점 DTO 변경은 -275 할 일 7로 넘겼다(11/02 사용자 결정, -275 Jira 본문에 추가). 이번에는 `points`를 늘 `null`로 둔다(판정 응답에 가점이 있어도 지금 규칙 단위 계약은 옮기지 않는다)

## 할 일 — 파일 단위

- `judgment/application/AssessmentRankingService.java`: A4 흐름
- `judgment/application/RankingAssembler.java`: `rank`·`basisConditions`·`pendingHigherRanks`·`points` 조립. 세대원 관계 변환은 `ConditionAssembler`의 것을 쓴다
- `judgment/application/dto/response/RankingResponse.java`: 명세 6장 응답(`rank`·`points`·`items`)
- `judgment/presentation/AssessmentApi`·`AssessmentController`·`AssessmentExamples`: `GET /api/me/assessments/{assessmentId}/ranking`
- `judgment/README.md`: A4 단락
- `docs/api/notice-analysis-api.md` 6장: `pendingHigherRanks` 모양(`{rank, missingFields}`), 가점 계산 전 빈 값 규칙
- 테스트:
  - `RankingAssemblerTest`: 순위 상태별, `basisConditions`(없는 규칙 id 빠짐), `pendingHigherRanks`(더 높은 순위만, 순위 미정이면 전부, 칸·세대원 관계), `evidenceCount`, `points` 없음·미적용 → `null`
  - DB 테스트: A2로 기록을 만든 뒤 A4, 남의 기록 404
  - 컨트롤러 테스트: JSON 모양, 404, 잘못된 id 400

## 검증 — 단계 → 확인 방법

- `./gradlew build`(`backend/`, Docker Desktop 켬)
- FE 실 API 표시: -355·-251과 같은 이유로 못 하면 결과 문서에 적는다

## 하지 않을 것

- 판정 엔진 가점 계산과 가점 계약 변경(-275)
- 가점 항목·증빙 서류 이름(`points.items`·`proofDocumentNames`): -275 할 일 7
- 질문 id(-309)

## 열린 질문

11/02 사용자 확인: 1은 A안으로, 가점 BE 옮기기는 -275 범위에 추가. 2는 제안대로.

1. **가점 항목(`points.items`)을 이번에 얼마나 채울까요?** 지금 엔진은 가점을 계산하지 않아 `points`가 늘 비어 있고, -275에서 계약이 항목 단위로 바뀌어요.
   - 제안 A(추천): 이번에는 `points`를 판정 응답에 가점이 없으면 `null`로만 두고, 항목 옮기기·증빙 서류 이름 조회는 -275에서 계약이 바뀐 뒤 같이 한다. 지금 계약으로 옮기면 `itemCode`·`maxPoints`·`missingFields`가 비고, 곧 다시 고쳐야 해요.
   - 제안 B: 지금 계약(규칙 단위)으로 옮길 수 있는 칸(`itemId`=규칙 id, `title`, `state`, `points`, `evidenceCount`)만 채우고 나머지는 `null`·빈 목록.
2. **`rank`가 비어 있을 때** — 엔진은 항상 `rank`를 채우지만(`NONE`·`UNDETERMINED`·`LOTTERY`·`NO_RANK_STEP` 등), 기록에 없으면 `NO_RANK_STEP`으로 줄게요.
