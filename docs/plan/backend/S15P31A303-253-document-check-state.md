# S15P31A303-253 — 서류 체크 상태 저장 API

## 티켓·완료 기준

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-253>
- 브랜치: `feat/S15P31A303-253-document-check-state`
- 크기: 큼. 새 공개 API 계약을 정하고, 187·382·378·334가 이 계약을 따른다.
- 완료 기준:
  - [ ] 신청 기록×서류 요건×단계×사람 단위로 미준비/준비 완료/MyMy 대체를 저장한다. MyMy O 서류에서만 대체를 허용한다.
  - [ ] 발급일은 선택 입력이며 공고일 이전 또는 신청일 기준 2주 초과는 경고한다.
  - [ ] 186의 제출 기록 이후 해당 단계는 읽기 전용으로 저장을 거부한다.
  - [ ] 본인 기록 권한, 저장 실패 오류, 재로그인 후 유지, MyMy 제한·발급일 경계·제출 후 저장 거부 테스트 통과.
  - [ ] API 문서·리뷰·실제 머지 완료. 진행률 API 완료는 이 티켓의 완료 조건이 아니다.

## 왜 필요한가

서류 체크 화면(10)의 준비 상태를 계정에 저장해야 재로그인 뒤에도 유지되고, 382 진행률과 378 재조정이 이 값을 읽을 수 있다. 저장 테이블 `preparation_item`과 제출 후 읽기 전용 트리거는 있지만 DOCUMENT 항목을 쓰는 코드와 API 명세는 없다.

## 선행 티켓과의 관계

Jira에는 186·187이 선행이지만 둘 다 시작 전이다. 아래 근거로 먼저 진행할 수 있다고 판단했다(열린 질문 1).

- 186: 253에 필요한 것은 제출 사실 읽기뿐이다. `DocumentSubmissionQuery`와 `document_submission_fact`가 이미 있어 B5 없이도 구현·테스트할 수 있다.
- 187: 필요한 것은 체크 항목 식별자다. 이 계약을 253에서 먼저 정하고 187이 같은 값을 내린다(열린 질문 2). 187이 없으면 실제 화면 연결은 할 수 없다.

## 핵심 결정

### API — B16 서류 체크 저장

`PUT /api/me/housing-applications/{applicationId}/document-checks`

```json
{
  "requirementId": "DR-0750-12",
  "stage": "REVIEW",
  "targetKey": "SELF",
  "state": "PREPARED",
  "issuedOn": "2026-11-02"
}
```

- `requirementId`는 `source_doc_requirement_id`다. 내부 PK는 재추출 때 바뀌므로 쓰지 않는다.
- `state`는 `UNPREPARED`·`PREPARED`·`REPLACED_BY_MYMY`, `issuedOn`은 선택이다. 같은 항목에 다시 보내면 두 값을 통째로 바꾼다.
- 응답은 저장한 값과 `warnings[]`다. 경고는 저장을 막지 않고, 문장은 FE가 만들도록 코드만 내린다.

| HTTP | code | 언제 |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | 필수값 누락, `targetKey` 형식 오류, 본인의 세대원이 아닌 `PERSON` |
| `400` | `MALFORMED_REQUEST` | 허용하지 않는 `stage`·`state`. 공통 오류 처리가 본문을 읽지 못한 경우로 다룬다 |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님 |
| `404` | `DOCUMENT_REQUIREMENT_NOT_FOUND` | 현재 공고 판본·차수에 그 요건·단계가 없음. 직접 입력 기록도 같다 |
| `409` | `APPLICATION_CLOSED` | 종료 목록 기록. 기획 매핑표의 「계약 완료·종료: 체크 기록만 열람」을 따른다 |
| `409` | `DOCUMENT_STAGE_SUBMITTED` | 그 단계에 제출 기록이 있음 |
| `409` | `MYMY_NOT_AVAILABLE` | `acquire_types`에 `MYMY`가 없는 서류에 대체를 요청 |

### 저장

- 행은 첫 저장 때 만든다. 187이 체크 전에 행을 만들 필요가 없고, 미체크는 행이 없는 상태와 같다.
- `ux_preparation_item_one_current_requirement`로 `ON CONFLICT` upsert해 동시 첫 저장에도 한 행만 남긴다.
- 요건은 신청 기록의 등록 판본이 아니라 공고의 현재 판본·현재 규칙 차수에서 찾는다. -254와 같은 기준이다.
- `PREPARED`·`REPLACED_BY_MYMY`로 저장하면 `needs_reconfirmation`을 false로 내린다. DB 제약상 true는 `UNPREPARED`에서만 가능하고, 378이 재확인을 건 항목을 사용자가 다시 체크하는 경로다.
- 제출 여부는 서비스에서 먼저 막는다. 트리거는 UPDATE만 막으므로 INSERT 경로에는 이 검사가 유일한 방어선이다. 트리거의 `23514`는 `DOCUMENT_STAGE_SUBMITTED`로 바꾼다.
- 마이그레이션은 없다.

### 발급일 경고

서류 요건의 `issue_anchor`·`issue_window`를 따른다. 기간은 14일로 고정하지 않고 공고 값을 쓴다.

| 요건 | 경고 코드 | 조건 | 경고 없음 |
| --- | --- | --- | --- |
| `NOTICE_DATE` + `AFTER` | `ISSUED_BEFORE_NOTICE_DATE` | 발급일 < 기준일 | 기준일 당일. 기준일은 `issue_window.base_date`, 없으면 공고일 |
| `APPLY_DATE`·`SUBMIT_DATE` + `WITHIN_DAYS` | `ISSUE_WINDOW_EXCEEDED` | 오늘(KST) − 발급일 > `days` | 정확히 `days`일째. 오늘을 쓰는 이유는 열린 질문 3 |

발급일이 없거나, 기준이 미기재거나, 공고일이 없거나 `NEEDS_REVIEW`면 경고하지 않는다. 날짜를 만들지 않는다는 PRE-03 원칙을 따른다.

### 대상자 키

`targetKey`는 `SELF`, `PERSON:{세대원 id}`, `HOUSEHOLD`(가구원 정보가 없어 「세대원 수만큼」 한 항목일 때)로 한다. `PERSON`은 그 회원의 세대원인지 확인한다(열린 질문 2).

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래:

- `domain/DocumentCheckState.java`, `domain/DocumentStage.java`: 상태·단계 코드.
- `domain/IssuedOnWarning.java`, `domain/IssueCriteria.java`: 발급일 경고 규칙.
- `domain/DocumentTargetKey.java`: 대상자 키 형식 검증.
- `application/DocumentCheckService.java`: 소유권 → 종료 → 요건 → 제출 → MyMy → 저장 순서 조율. 소유권·종료는 `ApplicationCardQuery`, 제출은 `DocumentSubmissionQuery`를 재사용한다.
- `application/DocumentCheckQueryRepository.java`, `infrastructure/JdbcDocumentCheckQueryRepository.java`: 요건 조회와 187·382가 쓸 현재 체크 조회.
- `infrastructure/DocumentCheckRepository.java`: upsert.
- `application/dto/request/DocumentCheckServiceRequest.java`, `application/dto/response/DocumentCheckResponse.java`
- `application/exception/`: `DocumentRequirementNotFoundException`, `DocumentStageSubmittedException`, `MyMyNotAvailableException`, `ApplicationClosedException`.
- `presentation/api/DocumentCheckApi.java`, `presentation/DocumentCheckController.java`, `presentation/DocumentCheckExceptionHandler.java`, `presentation/dto/DocumentCheckRequest.java`

문서:

- `docs/api/notice-analysis-api.md`: 호출 표, B16 절, 변경 기록.
- `backend/src/main/java/com/oinkoink/domain/README.md`: `preparation` 설명의 「서류 구현 없음」 문구 갱신.

테스트(`backend/src/test/java/com/oinkoink/domain/preparation/`):

- `IssueCriteriaTest.java`, `DocumentTargetKeyTest.java`: 규칙·경계 단위 테스트.
- `DocumentCheckControllerTest.java`: 입력 검증·오류 코드 변환.
- `DocumentCheckIntegrationTest.java`: 실제 DB의 트리거·제약·유일 인덱스 동작. 제출 기록은 SQL로 넣는다.

## 검증 — 단계 → 확인 방법

- 저장·재저장 → 같은 항목이 한 행이고 값이 바뀐다.
- 재로그인 후 유지 → 저장 뒤 별도 조회로 값이 같다. HTTP 재로그인은 세션과 무관한 DB 저장이라 조회로 대신하고, 그 사실을 결과 문서에 적는다.
- 사람 단위 → 같은 요건의 `SELF`와 `PERSON:{id}`가 따로 저장된다.
- 권한 → 다른 회원의 기록은 404이고 행이 생기지 않는다. 다른 회원의 세대원 키는 400이다.
- MyMy → `MYMY` 서류는 저장되고, 아닌 서류는 409다.
- 발급일 경계 → 공고일 전날·당일, `days`일째·`days+1`일째, 기준 미기재.
- 제출 후 거부 → 기존 행 수정과 새 행 생성 모두 409이고 값이 그대로다.
- 종료 기록 → 409다.
- 재확인 해제 → `needs_reconfirmation=true` 행을 다시 체크하면 false가 된다.
- 전체 검사 → `backend`에서 `./gradlew build`(checkstyle·NullAway·ArchUnit·테스트 포함).

## 하지 않을 것

- 진행률 집계(382), 단계·경로·정정 재조정(378), 서류 목록·단계 매핑(187), B5·B6 제출 기록(186).
- 현재 서류 단계가 아닌 단계의 저장 차단. 매핑이 187에 있어 지금은 판단할 수 없다. 187 이후 378에서 다룬다.
- 선별 결과가 「불필요」인 요건의 저장 차단. 판정 결과를 읽어야 해서 187 범위로 둔다.
- 미래 발급일 거부. 기획에 규칙이 없다.
- 공고 할 일(`PROCEDURE`) 체크, DB 마이그레이션, 새 의존성.

## 위험

- 제출 기록 저장(B5)과 첫 체크 저장이 동시에 일어나면 INSERT가 통과할 수 있다. 트리거가 INSERT를 막지 않기 때문이다. 영향은 제출 직후 미제출 체크 한 행이 남는 정도라 이번에는 받아들인다. 막으려면 트리거 변경이 필요하고 DB 담당 승인이 있어야 한다.
- 요건이 정정되면 이전 판본의 행은 그대로 남는다. 옮기는 일은 378이고, 382는 `is_current`와 현재 판본을 함께 봐야 한다.

## 열린 질문

없음. 아래 다섯 건은 2026-11-06 사용자가 권장안대로 확정했다.

1. 186·187보다 253을 먼저 진행한다.
2. 식별자는 `requirementId`·`stage`·`targetKey`로 정하고 187 담당 이가은 님과 맞춘다. 187이 다른 식별자를 내리기로 하면 이 계획을 고친다.
3. 「신청일 기준」의 기준일은 저장 시점의 오늘(KST)이다. 신청 기록에 실제 신청일 칸이 없다. 「지금 이 서류를 내도 되는가」를 알려 주는 경고이고, 근거 공고의 실격 사유도 「발급 후 2주일 이상 경과」다.
4. FE는 저장된 체크 값을 187 서류 목록 응답에서 읽는다. 253은 별도 GET 없이 Java 조회 계약만 제공한다. 187 티켓에 이 항목을 더해야 한다.
5. 용어사전의 `제출자료`·`서류 제출` 정의가 PRE-05·결정 1과 다른 점은 이번 범위에서 빼고 별도로 고친다.
