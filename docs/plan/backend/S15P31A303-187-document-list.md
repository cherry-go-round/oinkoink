# S15P31A303-187 — 서류 목록·발급 기준 조회 API

## 티켓·완료 기준

- 티켓: [S15P31A303-187](https://ssafy.atlassian.net/browse/S15P31A303-187)
- 브랜치: `feat/S15P31A303-187-document-list` (`origin/develop` 6c0aa0a에서 분리)
- 완료 기준:
  - [ ] 서류 목록 API (현재 단계·미리 보기·출처별 묶음·세대원별·서류 정보 없음)
  - [ ] 발급 기준 상세 API (날짜 변환 규칙·일반 안내 라벨)
  - [ ] 테스트 작성·통과, 10 목록·10-1이 실 API로 동작

## 왜 필요한가

서류 체크 저장(B16, -253)은 있지만 화면 10·10-1·10-2·10-3이 읽을 서류 목록과 발급 기준 조회 API가 없다. B16은 저장만 하므로 FE는 이 목록에서 체크 항목 식별자(`requirementId`·`stage`·`targetKey`)와 현재 체크 값을 읽어야 한다. 신청 상태 → 서류 단계 매핑도 -243·-253에서 이 티켓으로 미뤄져 있다.

## 현재 상태 (조사 결과)

- 서류 선별은 AI 판정 엔진(-385, `ai/.../judgment/documents.py`)이 하고 결과는 `assessment_record.condition_assessment_results_json`의 트랙별 `documents.items`(`docRequirementId`·`memberId`·`decision`·`reason`·`missingFields`)로 저장된다. BE는 신청 상태·제출 단계를 보내지 않으므로 저장된 결과는 **모든 단계의 서류 결정**을 담는다. 엔진의 `stage`·`preview`는 쓰지 않고 BE가 단계를 정한다.
- 서류 요건은 `document_requirement`(+`payload_json`: `source_label`·`acquire_types`·`issuer`·`online_issue`·`issue_anchor`·`issue_window`·`fill_rules`·`submit_methods`·`disqualify_notes`·`lead_time_days`·`reason_text`·`self_check_question`·`copies`·`evidence_clause_ids` 등).
- **서류 사전 테이블은 없다.** 발급처·온라인 발급은 공고에서 추출한 값만 있다.
- 체크 값은 `DocumentCheckQueryRepository.findChecks(applicationId)`로 읽는다.
- 엔진의 `memberId`는 `member_household_person.person_id` 문자열이며, 배우자는 행이 없어 `SPOUSE`로 나온다. 현재 `DocumentTargetKey`는 `SPOUSE`를 받지 않는다.

## 설계 (제안)

### API

| 번호 | 메서드·경로 | 화면 |
| --- | --- | --- |
| B20 | `GET /api/me/housing-applications/{applicationId}/documents?stage=&includeNotRequired=false` | 10 목록, 10-2 정보 없음, 10-3 미리 보기 |
| B21 | `GET /api/me/housing-applications/{applicationId}/documents/{requirementId}` | 10-1a·10-1b 발급 기준 상세 |

- `stage` 생략 = 현재 서류 단계. 미리 보기(10-3)는 응답의 `nextStage`를 `stage`로 다시 요청한다. `includeNotRequired=true`면 「공고 전체 서류 보기」로 `NOT_REQUIRED`도 내린다.
- 본인 기록 확인·잘못된 id·남의 기록은 B16·B17과 같이 404 `APPLICATION_NOT_FOUND`. 요건이 그 기록의 현재 공고 버전에 없으면 404 `DOCUMENT_REQUIREMENT_NOT_FOUND`.

### 신청 상태 → 서류 단계

| 상태 | `STANDARD`(DOCS_FIRST) | `STANDARD_NO_DOC_TARGET`(WIN_FIRST·DOCS_AT_APPLY) | `HOUSING_SEARCH` |
| --- | --- | --- | --- |
| `UNKNOWN`·`SUBMITTED` | APPLY | APPLY | APPLY |
| `DOCUMENT_TARGET` | REVIEW | — | — |
| `SELECTED`·`RESERVE` | CONTRACT | REVIEW | — |
| `HOUSING_SELECTED` | — | — | CONTRACT |
| `CONTRACTED` | AFTER_HOUSING | AFTER_HOUSING | AFTER_HOUSING |

- 현재 단계에 서류가 없으면 목록은 비고 `nextStage`(그 뒤로 서류가 있는 첫 단계)만 준다. 따라서 WIN_FIRST 공고의 `SUBMITTED` 기록은 심사(REVIEW) 서류를 미리 보기로만 본다.
- `currentStage`는 매핑 결과, `stage`는 이번 응답이 보여 준 단계, `preview = stage != currentStage`.

### 목록 응답

```text
{ documentInfo: AVAILABLE | MISSING, sourceUrl, currentStage, nextStage, stage, preview,
  totalCount,
  groups: [ { acquireType, count,
    documents: [ { requirementId, stage, name, decision, reasonText, checkQuestion, missingFields,
                   acquireTypes, myMyAvailable, disqualifyNotes, evidenceClauseIds, copies,
                   targets: [ { targetKey, label, decision, state, issuedOn } ] } ] } ] }
```

- 묶음: `acquire_types`의 6종 코드(NOTICE_FORM·POST_FORM·EXTERNAL_ISSUE·MYMY·ONLINE_SIGN·SELF)를 그대로 키로 쓰고 이 순서로 정렬한다. 한 요건에 여러 종류면 **MYMY를 뺀 첫 번째 값**으로 한 묶음에만 넣고(MyMy는 `myMyAvailable`로 표시), MYMY만 있으면 MYMY 묶음. 묶음 개수 합 = `totalCount`(서류 수).
- 묶음 안 정렬: `lead_time_days` 큰 순(없으면 뒤) → `source_label` 이름순.
- 서류 결정: 대상 중 하나라도 `REQUIRED`면 REQUIRED, 아니면 하나라도 `CHECK_NEEDED`면 CHECK_NEEDED.
- 필요 이유: `reason_text` 우선, 없으면 결정·사유 코드별 템플릿 문구.
- 대상(`targets`): 엔진 `memberId` null → `SELF`(「본인」), `SPOUSE` → `SPOUSE`(「배우자」), 숫자 → `PERSON:{id}`(라벨은 `HouseholdMembersResponse`와 같은 관계+순번 「부모 1」), 세대원별 서류인데 판정이 한 줄(null)로 끝났으면 `HOUSEHOLD`(「세대원 수만큼」). 체크 값은 `findChecks` 결과를 (`requirementId`·`stage`·`targetKey`)로 붙이고 없으면 `UNPREPARED`.
- 신청 구분이 없는 기록(구현 중 결정): 공통 요건(`apply_track_id` 없음)만 담고, 신청 구분별 요건이 있으면 `trackNeeded=true`로 알린다. 판정 결정은 신청 구분별이라 쓰지 않는다.
- 서류 정보 없음(10-2): 수기 기록이거나, 그 공고 버전·신청 구분에 서류 요건이 하나도 없으면 `documentInfo=MISSING`, `groups=[]`, `sourceUrl=notice.source_url`(수기면 null). 일반 목록으로 채우지 않는다.

### 상세 응답 (B21)

- `name`, `stage`, `issuer`(공고 값), `issueCriteria { anchor, windowKind, days, issuedFrom, text, missing }`, `onlineIssue`, `fillRules`, `submitMethods`, `issueNotes`, `leadTimeNote`, `disqualifyNotes`, `evidenceClauseIds`, `myMyAvailable`.
- 발급 기준 문구는 기존 `IssueCriteria`에 메서드를 더해 만든다.
  - `NOTICE_DATE` + `AFTER` + 기준일 있음 → `issuedFrom=2026-09-30`, `text="2026.09.30 이후 발급분"`. 기준일은 정정 명시 기준일 → 확정 공고일 순(기존 쿼리와 동일).
  - `NOTICE_DATE` + `WITHIN_DAYS` → 「공고일(2026.09.30) 기준 N일 이내 발급분」.
  - `APPLY_DATE`·`SUBMIT_DATE` → 날짜 없이 「신청일 기준 N일 이내 발급분」·「제출일 기준 …」.
  - 기준 사건이 없거나 공고일 기준인데 기준일을 모르면 `missing=true`, `text="발급 기준일 공고 미기재 — 공급기관 확인 필요"`, 날짜를 만들지 않는다.

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/preparation/`

- `domain/DocumentStageRule.java`: 상태·절차 → 현재 서류 단계, 다음 단계 계산.
- `domain/IssueCriteria.java`: 발급 기준일·문구 계산 메서드 추가.
- `domain/DocumentTargetKey.java`: `SPOUSE` 허용(-253 담당 홍석호 합의, 11/09). `personId()`는 null이라 B16의 세대원 존재 확인을 건너뛴다. DB `target_key`는 형식 제약이 없어 마이그레이션은 필요 없다.
- `application/DocumentListQueryRepository.java`: 기록(소유자·공고 버전·신청 구분·상태·절차·공고 원문 URL), 서류 요건 목록·단건, 저장된 판정의 서류 결정 조회 계약.
- `application/DocumentListService.java`: 목록·상세 조립(단계 결정·묶음·정렬·대상 펼치기·체크 값 합치기).
- `application/dto/response/DocumentListResponse.java`, `DocumentDetailResponse.java`.
- `infrastructure/JdbcDocumentListQueryRepository.java`: SQL 구현. 판정 결과 JSON 해석은 `judgment`의 기존 매퍼·조회(`AssessmentRecordLookup`)를 재사용할 수 있으면 재사용한다.
- `presentation/DocumentListController.java`, `presentation/api/DocumentListApi.java`(+`*Examples`), 예외 처리는 기존 `DocumentCheckExceptionHandler` 범위 확인 후 재사용·확장.

테스트·문서

- `backend/src/test/java/.../preparation/`: `DocumentTargetKeyTest`(`SPOUSE` 허용, `personId()` null), `DocumentCheckIntegrationTest`(`SPOUSE` 저장), `DocumentStageRuleTest`, `IssueCriteriaTest`(추가), `DocumentListServiceTest`(묶음 정렬·세대원 3명 → 대상 3개·결정 합치기), `DocumentListControllerTest`, `DocumentListIntegrationTest`(목록·미리 보기·전체 보기·상세·MISSING·404·401).
- `backend/src/test/resources/preparation/document-list-fixture.sql`: `issuer`·`online_issue`·`acquire_types`가 있는 요건과 판정 기록, 세대원 3명.
- `docs/api/notice-analysis-api.md`: 엔드포인트 표에 B20·B21, 상세 절, 11/06 메모와 B16 「추가 확인」 표 갱신. B16 `targetKey` 설명에 `SPOUSE` 배우자 추가(400 오류 설명 포함).
- `backend/src/main/java/com/oinkoink/domain/README.md`(또는 preparation README): 새 클래스.

## 검증 — 단계 → 확인 방법

- 단계 매핑 → `DocumentStageRuleTest`: 표의 각 칸, WIN_FIRST `SUBMITTED` → 현재 APPLY·REVIEW는 미리 보기만.
- 정답 서류 대비 누락·과잉 0건 → 픽스처 판정 결과의 REQUIRED·CHECK_NEEDED 요건 집합 = 응답 서류 집합.
- 기준일 없는 서류에 날짜 없음, 공고일 → 날짜 변환 → `IssueCriteriaTest`, 통합 테스트 상세 응답.
- 세대원 3명 → 대상 3개 → 서비스·통합 테스트.
- 묶음 개수 합 = 서류 수 → 서비스 테스트.
- 전체 → `cd backend && ./gradlew build` 1회 (Testcontainers 필요).
- 「10 목록·10-1이 실 API로 동작」은 FE 연동(-334) 범위라 여기서는 API 응답까지 확인하고 결과 문서에 남은 것으로 적는다.

## 하지 않을 것

- 서류 사전(일반 안내 발급처·출처·확인일), 기관 대표 링크: 데이터가 없다. 공고 값만 내리고 없으면 null. → 후속 티켓 필요.
- 진행률·카드 요약(-382), 단계·정정 시 체크 유지·해제(-378), 체크 저장 변경(B16 동작).
- 판정 다시 실행, 엔진(AI) 수정, BE가 엔진에 신청 상태·제출 단계를 보내는 변경.
- 양식 파일 열기(코어 밖), FE 화면 연동.
- 「MyMy 대체 시 세대원 전원 동의 필요」 문구(근거 데이터 없음).

## 열린 질문

1. ~~배우자 대상 키~~ → **결정(11/09)**: `targetKey`에 `SPOUSE` 추가. -253 담당 홍석호 동의, `DocumentTargetKey`·테스트·B16 명세 설명을 -187에서 함께 고친다.
2. ~~판정 결과가 없을 때~~ → **결정(11/09)**: 판정 기록이 없거나 그 신청 구분이 지원 불가라 서류 결정이 없으면, 요건 목록을 모두 `CHECK_NEEDED`(사유 `NOT_JUDGED`, 세대원별은 `HOUSEHOLD` 한 줄)로 내린다.
3. ~~상태 → 단계 매핑표와 묶음 규칙~~ → **결정(11/09)**: 위 표와 「MYMY를 뺀 첫 값」 묶음 규칙대로 한다.
4. ~~「세대원 전원 동의 필요」 문구~~ → **결정(11/09)**: 근거 데이터가 없어 이번 범위에서 뺀다. `myMyAvailable`만 내린다.

남은 열린 질문 없음.
5. ~~티켓의 묶음 이름~~ → **결정(11/09)**: 티켓의 「주민센터·정부24 발급」과 「학교 발급」은 데이터에서 구분되지 않으므로 `EXTERNAL_ISSUE`(외부 기관 발급) 한 묶음으로 합친다. 묶음은 추출 코드 6종 그대로이고 표시 이름은 FE가 정한다.
