# S15P31A303-376 — 신청 기록 카드용 중복신청 안내 API

## 티켓·완료 기준

- 티켓: [S15P31A303-376](https://ssafy.atlassian.net/browse/S15P31A303-376), 진행 중
- 브랜치: `feat/S15P31A303-376-card-duplicate-guidance` (`origin/develop` `d63750e`에서 분리)
- 크기: 큼. 공개 API를 추가하고 머지된 B1·B14 응답과 188 공통 계약을 바꾼다.
- 선행: 188·375·377 모두 `develop` 머지 완료. 후속: FE 333.
- 완료 기준(수정 전 Jira 원문 요약. 376 본문은 11/05에 문장 이동 내용으로 수정했다):
  - [ ] 375의 응답 구조와 공개 application 계약에 맞춰 본인의 여러 신청 기록을 한 번에 계산하는 구현·API를 제공한다.
  - [ ] DOC_SUBMITTED·RESERVE_HOLD의 켜짐·꺼짐·날짜 경과·정정 반영은 188 코어를 재사용한다.
  - [ ] 문형 라벨·고정 문장 틀·동일 유형 목록·근거 조항을 반환한다.
  - [ ] 직접 입력·종료·삭제·조항 없음·추출/검증 실패는 안내하지 않고 제한 없음으로 단정하지 않는다.
  - [ ] 375 홈 카드에 실제 안내를 연결하고, 실패·안내 없음은 null로 반환하며 카드가 유지되는 통합 검증을 완료한다.
  - [ ] 제주 카드의 제출 전/후·미선정·예비·발표일 경과·정정 날짜 변경 및 다건 권한 테스트 통과, 문서·리뷰·실제 머지 완료.

## 왜 필요한가

홈·07·07-6 카드에 "이 신청 때문에 생기는 제한"을 보여야 하는데, 지금은 `MultipleApplicationNoticeQuery` 구현체가 없어 홈이 항상 `null`이고 07·07-6 응답에는 안내가 없다.

188의 문장은 그대로 카드에 쓸 수 없다. "이 공고는 신청할 수 없어요"는 새 공고를 보는 02 화면을 전제로 해서, 제주 카드에서는 "이 공고"가 제주 공고로 읽힌다. 같은 판단 결과가 화면마다 다른 문장이 되므로 문장은 표현의 문제다.

## 핵심 결정

### 문장은 FE, 판단은 BE

| 책임 | 위치 | 내용 |
| --- | --- | --- |
| 판단 | BE `MultipleApplicationRule` | 켜짐·꺼짐, 라벨, 문형 선택, 날짜 경과, 표시 값 |
| 문장 | FE 문장표 | 문형 코드와 값을 화면 문맥의 문장으로 만든다 |

근거:

- 팀 규칙: API 명세의 "화면 문장은 FE가 생성한다".
- 기획: DUP 문서는 판단 위치를 정하고, 문장 생성 위치는 "BE와 재논의"로 미정이다. 결정 51의 "문장 틀 + 빈칸"은 위치를 정하지 않는다.
- 188 티켓의 "앱 코드에 고정한 틀"과 B1·B14의 `message`는 이 재논의 없이 BE로 구현된 상태다. 이 결정은 그 예외를 없앤다. LLM을 쓰지 않는 고정 틀이라는 결정은 유지한다.

### 응답 모양

B14·B15는 같은 `MultipleApplicationNoticeResponse(totalCount, items)`를 쓰고, B1은 그 안의 `Item` 하나를 쓴다. 저장소의 응답 DTO처럼 전체 응답은 `*Response`, 일부분은 그 안의 중첩 레코드로 둔다. `message`는 제거한다. JSON 필드 이름 `multipleApplicationNotice`는 유지한다.

```json
{
  "applicationId": "1024",
  "restrictionId": "DX-M08-01",
  "restrictionCode": "DOC_SUBMITTED",
  "label": "CURRENT_RESTRICTION",
  "wording": "RESTRICTED",
  "sourceNoticeId": "N-M08",
  "sourceNoticeName": "제주 청년매입",
  "releaseEvent": "ANNOUNCEMENT",
  "releaseDate": "2026-12-14",
  "regionCheckRequired": false,
  "sameTypeNames": ["청년 매입임대", "든든전세주택"]
}
```

| 필드 | 값 |
| --- | --- |
| `wording` | `WILL_RESTRICT`(제출하면 제한) · `MAY_RESTRICT`(제출하면 제한 가능성) · `RESTRICTED`(지금 제한) · `MAY_BE_RESTRICTED`(지금 제한 가능성) · `STATUS_UNKNOWN`(상태 모름) · `RESULT_CHECK`(날짜 경과, 상태 등록 요청) |
| `releaseEvent` | `ANNOUNCEMENT`(발표) · `DOC_SUBMIT_END`(서류제출 종료) · `STATUS_END`(계약 또는 예비자 지위 종료) |
| `releaseDate` | 확정된 날짜. 미정·개별 안내면 `null`이고 FE는 "발표 때까지"처럼 날짜 없이 쓴다 |
| `sourceNoticeName` | 188의 짧은 공고명. 재료가 없으면 원문 공고명 |
| `regionCheckRequired` | 제한 조항에 `region_scope`가 있어 적용 지역 확인 문구가 필요함 |
| `sameTypeNames` | 비교 범위의 공급유형 표시명. 표시명을 못 찾는 키가 하나라도 있으면 `[]`이고 FE는 범위 줄을 숨긴다. 범위를 임의로 줄여 보이지 않기 위해서다 |

FE가 모르는 `wording`을 받으면 안내 줄만 숨긴다. 제한이 없다는 문구를 만들지 않는다.

### 전달 방식

| 화면 | API | 실패 시 |
| --- | --- | --- |
| 홈 | B1 `multipleApplicationNotice`(카드당 한 건 또는 `null`) | `null`, 카드 유지. 기존 `HomeApplicationsService` 처리 |
| 07·07-6 | 새 B15 | 공통 5xx. FE는 줄만 숨기고 목록·상세는 유지 |
| 02 | B14 | 변경 없음(`message`만 교체) |

```text
GET /api/me/housing-applications/multiple-application-notices
```

- 파라미터는 없다. B1·B14와 같이 서버가 로그인한 회원의 진행 중 기록 전체를 계산한다. 07 활성 탭은 페이지 없이 전체를 보여 주고 기록 수도 적어서, 대상 기록을 클라이언트가 고를 이유가 없다. 다른 회원 ID를 받을 입력이 없으므로 권한 경계도 단순하다.
- 응답은 B14와 같이 `{ totalCount, items[] }`다. 서버는 자르지 않는다. 07은 `applicationId`로 카드에 나눠 붙이고, 07-6은 자기 기록의 항목만 쓴다.
- 정렬은 B14와 같다. `CURRENT_RESTRICTION` → `FUTURE_IMPACT` → `STATUS_CHECK`, 같은 라벨은 `applicationId` 큰 기록 먼저, 그다음 `restrictionId` 오름차순이다.
- 카드에 한 줄만 쓰므로 기록별 첫 항목을 표시한다. 홈 B1도 같은 규칙으로 고른다. 조항이 다른 안내가 합쳐지지는 않는다.
- 직접 입력·종료 기록은 188 코어가 제외하므로 결과에 없다. 종료 상세의 07-6에서는 항목이 없어 줄을 표시하지 않는다.
- 근거 보기는 B14와 같이 `restrictionId`·`sourceNoticeId`로 A8을 연다.

## 할 일 — 파일 단위

테스트를 먼저 고쳐 실패를 확인한 뒤 구현한다. 커밋은 아래 묶음으로 나눈다.

### 1. 문장 제거 — 판단 결과를 문형 코드와 값으로

- `backend/.../housingapplication/domain/MultipleApplicationRule.java`: `Guidance.message`를 `wording`·`sourceNoticeName`·`releaseEvent`·`releaseDate`·`regionCheckRequired`로 바꾼다. `MONTH_DAY`와 문장 조립을 지운다. 분기 조건은 바꾸지 않는다.
- `backend/.../application/MultipleApplicationNoticeResponse.java`: 공통 응답을 새로 둔다. 화면 이름이 들어간 `HomeApplicationsResponse.MultipleApplicationNotice`와 같은 모양의 `NoticeMultipleApplicationResponse`를 대체한다.
- `backend/.../application/MultipleApplicationNoticeAssembler.java`: 정렬·건수·응답 조립을 B14·B15·B1이 공유하도록 둔다.
- `backend/.../application/NoticeMultipleApplicationService.java`: B14가 공통 응답을 반환하게 바꾼다.
- `backend/.../presentation/NoticeMultipleApplicationExamples.java`, `NoticeMultipleApplicationApi.java`: 예시와 설명을 고친다.
- 테스트: `MultipleApplicationRuleTest`, `MultipleApplicationSpecificationTest`, `MultipleApplicationReviewServiceTest`, `MultipleApplicationReviewIntegrationTest`, `NoticeMultipleApplicationIntegrationTest`, `NoticeMultipleApplicationControllerTest`의 문장 단언을 문형·값 단언으로 바꾼다. 188의 분기 검증이 줄지 않게 한 단언씩 대응시킨다.

### 2. 카드 안내 API와 홈 연결

- `backend/.../application/MultipleApplicationReviewQuery.java`, `infrastructure/JdbcMultipleApplicationReviewQuery.java`: 공급유형 키로 `supply_type_name`을 조회하는 메서드를 추가한다.
- `backend/.../application/MultipleApplicationNoticeService.java`: `MultipleApplicationNoticeQuery`를 구현한다. `findActiveCards`로 기록 ID를 모으고 `findForRecords`를 호출해 B15 목록과 기록별 첫 항목을 만든다. 이 Bean이 등록되면 `HomeApplicationsService`의 기존 `ObjectProvider`와 실패 처리가 그대로 동작한다.
- `backend/.../application/MultipleApplicationNoticeQuery.java`, `HomeApplicationsResponse.java`: 안내 타입을 `MultipleApplicationNoticeResponse.Item`으로 바꾼다.
- `backend/.../presentation/MultipleApplicationNoticeApi.java`, `MultipleApplicationNoticeController.java`: B14와 같은 구성으로 B15를 둔다. 예시는 응답 모양이 같아 `NoticeMultipleApplicationExamples`를 함께 쓴다. `{applicationId}` 경로와 충돌하지 않는지 컨트롤러 테스트로 확인한다.
- 테스트 추가: `MultipleApplicationNoticeServiceTest`, `MultipleApplicationNoticeControllerTest`, `MultipleApplicationNoticeIntegrationTest`(실제 PostgreSQL). `HomeApplicationsServiceTest`, `OpenApiDocumentationTest`(경로 수 40 → 41)를 고친다.

FE 코드는 이 티켓에서 고치지 않는다. FE 구현은 홈 카드가 `message`를 표시하는 부분뿐이고(`MyApplicationCard.tsx`, `types.ts`, `mocks.ts`) 02·07·07-6에는 없다. 계약을 지금 바꾸고 아래 전달 문서로 알린다.

### 3. FE 전달

- `docs/api/S15P31A303-376-frontend-handoff.md`: 바뀐 계약, B15 호출법, 홈 카드에서 고칠 곳, 아래 카드 문장 초안을 적는다. 333 담당자에게 전달한다.
- 삭제 해제 문구("서류제출 마감 전 신청서 삭제 시 해제")는 공고별 값이 필요 없는 고정 문구다. 공고 30개 조사에서 서류제출 제한이 있는 8개 공고 모두 같은 조항이 있어, AI 추출과 BE 필드를 추가하지 않고 FE가 `restrictionCode: DOC_SUBMITTED`일 때 넣을지 정한다. 서울 신혼Ⅰ처럼 삭제 마감이 시각까지 정해진 공고가 있으므로 "마감 전"으로 쓰고 "당일까지"라고 쓰지 않는다.
- 머지 영향: 머지 후 실제 안내가 내려오면 FE가 반영하기 전까지 홈 카드에 제목과 「제한 내용 확인」만 있고 문장이 빈 줄이 보인다. 지금은 B1이 항상 `null`이라 이 줄이 실제 API에서 나온 적이 없다. 전달 문서 맨 앞에 적는다.

| `wording` | 카드 문장 초안 |
| --- | --- |
| `WILL_RESTRICT` | 서류를 내면 {시점}까지 동일 유형 공고에 신청할 수 없게 돼요 |
| `MAY_RESTRICT` | 서류를 내면 {시점}까지 동일 유형 공고 신청이 제한될 수 있어요 |
| `RESTRICTED` | {시점}까지 동일 유형 공고에 신청할 수 없어요 |
| `MAY_BE_RESTRICTED` | 공고 규정에 따라 {시점}까지 동일 유형 공고 신청이 제한될 수 있어요 |
| `STATUS_UNKNOWN` | 서류를 냈거나 예비·당첨 상태라면 동일 유형 공고 신청이 제한될 수 있어요 · 상태 등록하기 |
| `RESULT_CHECK` | `releaseEvent`별로 "발표가 났을 수 있어요 · 결과 등록", "서류제출 기간이 끝났을 수 있어요 · 상태 등록", "예비자 지위가 끝났을 수 있어요 · 상태 등록" |

{시점}은 "12.14 발표", "12.14 서류제출 종료", "발표", "계약하거나 지위가 끝날" 등이다. `regionCheckRequired`면 " · 적용 지역을 확인해 주세요"를 붙인다. 카드는 그 공고 자신의 안내라 공고명을 문장에 넣지 않는다. 기획은 최종 카피를 화면 작업 때 정한다고 했으므로 초안이다.

### 4. 문서

- `docs/api/notice-analysis-api.md`: 변경 이력, Endpoint 목록, 빠른 탐색, B1, B14를 고치고 B15 절을 추가한다. `message`가 "화면 문장은 FE가 생성한다"의 예외라는 설명을 지운다.
- `docs/api/S15P31A303-188-duplicate-application-contract.md`: `guidance.message`와 후속 경계 설명을 고친다.
- `backend/docs/adr/0013-multiple-application-wording-owner.md`, `backend/docs/adr/README.md`: 문장 책임 결정과 대안·비용을 기록한다.
- `backend/src/main/java/com/oinkoink/domain/README.md`: 376 구성을 반영한다.
- `docs/result/backend/S15P31A303-376-card-duplicate-guidance.md`: 결과 문서를 쓴다.

## 검증 — 단계 → 확인 방법

- 판단 불변 → 188 분기 단언이 문형·값 단언으로 하나씩 대응되는지 diff로 확인한다.
- 티켓 시나리오 → 실제 PostgreSQL 통합 테스트로 확인한다.

| 제주 기록 | 기대 결과 |
| --- | --- |
| 서류제출 대상, 제출 전 | `FUTURE_IMPACT`, `WILL_RESTRICT` |
| 제출 후 | `CURRENT_RESTRICTION`, `RESTRICTED` |
| 미선정 종료 | 안내 없음, 홈 `null` |
| 예비입주자 | `RESERVE_HOLD`, `releaseEvent: STATUS_END` |
| 발표일 다음 날(KST) | `STATUS_CHECK`, `RESULT_CHECK` |
| 정정으로 발표일 변경 | `releaseDate`가 새 버전 날짜 |

- 제외 → 직접 입력·종료·조항 없음·검증 실패·근거 없음이 안내를 만들지 않는지 확인한다.
- 다건 권한 → 두 회원의 기록을 넣고 각 회원의 B15·B1에 본인 기록의 안내만 오는지 확인한다.
- 홈 실패 격리 → 대조 오류를 내도 B1이 200이고 카드가 남으며 `multipleApplicationNotice`가 `null`인지 확인한다.
- 인증·경로 → B15의 미인증 401과 `{applicationId}` 경로와의 구분을 컨트롤러 테스트로 확인한다.
- 동일 유형 → 열거 있는 공고는 목록, 없는 공고는 자기 상품명, 표시명 누락은 `[]`인지 확인한다. 실제 표시값이 기획 예시("청년·신혼Ⅰ·Ⅱ·든든전세")와 맞는지 샘플 데이터로 확인한다.
- 전체 검사 → `backend`에서 `.\gradlew.bat build`(DB 테스트는 Docker 필요). FE 코드를 바꾸지 않으므로 FE 검사는 생략하고 결과 문서에 이유를 적는다.
- 186 상태·제출 쓰기 API가 없어 앱에서 상태를 바꾸는 실제 흐름은 검증하지 못한다. 상태·제출 기록은 픽스처로 넣고 결과 문서에 그렇게 적는다.

## 하지 않을 것

- 판단 분기·켜짐·꺼짐 규칙 변경, 새 제한 규칙(`SAME_NOTICE_DATE` 등), 판정 결과·신청 버튼 변경, 결과 저장, DB 마이그레이션, 의존성 추가.
- B2·B3 응답 필드 변경, 서버 쪽 줄 자르기.
- FE 코드 변경. 카드·02 문장표, 홈 카드 반영, B14·B15 연동, 라벨 표시, 「제한 내용 확인」·근거 보기 연결(FE 333).
- DUP-04의 종료 저장 시 1회 안내, 앱 기록 삭제 문구(186 흐름).
- `schedule_pattern` 추출 보완. 비어 있으면 `DOCS_AT_APPLY` 예외가 적용되지 않는 188의 데이터 한계는 그대로다.
- 메인 체크아웃의 미커밋 `docs/api/S15P31A303-375-frontend-handoff.md` 수정.
- 사용자 승인 없는 커밋·push·MR, AI 머지.

## 열린 질문

사용자 결정: 문장 이동은 376에서 한다. FE는 계약을 고친 뒤 알리기만 한다. 삭제 해제 문구도 문장이므로 View 책임이고, AI 분석과 BE 전달이 필요 없다.

1. **Jira 333:** 본문에 문장표 작성, 삭제 해제 문구 판단, B15 사용, 전달 문서 링크를 추가해야 한다. 376 본문은 수정했지만 333 수정은 권한 판단으로 거부되어 사용자 결정이 필요하다.
