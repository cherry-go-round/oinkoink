# S15P31A303-385 — 판정 엔진 서류 선별(documents)과 doc_state

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-385 (11/03 -275에서 나눔)
- 브랜치: `feat/S15P31A303-385-documents` (develop `9f92341`에서 분리)
- 완료 기준:
  - [ ] 제주 청년매입 샘플로 `documents` 응답이 나오고 테스트 통과
  - [ ] 서류 선별 정답 2~3건 통과(조건부 서류, 가점 서류 선택·미선택, 세대원 서류)
  - [ ] 리뷰와 develop Merge

### 명세 재점검 (Drive 「FE-BE API 명세서(11/02)」)

- 노션 최종 수정이 **11/03 14:33**으로 바뀌었다(지난 확인 11/02 16:23). 바뀐 곳은 다음과 같다. 서류는 없다.
  - A20 홈 건수에 「마감」(`closedCount`)이 더해졌다.
  - A2 `failureReason`이 더해졌다.
  - A3 `scope`·`itemCode`의 null 설명, A4 `pendingHigherRanks` 예시가 바뀌었다.
  - A8 `RENT_CONDITION`, A9 응답 JSON, `FILE_NOT_FOUND`는 저장소 명세를 옮긴 것이다.
- **서류 목록 API는 명세에 없다.** 티켓 본문대로 BE 화면 API는 이 티켓에 넣지 않는다. 엔진 응답 `tracks[].documents`만 채우고, 판정 기록에 함께 저장된다.
- 남은 표기: A4 추가 확인의 「-275 전까지 `points`는 늘 null」 한 줄은 -275가 끝나 지금은 맞지 않는다(노션 수정은 FE·지영님).

## 지금 상태

- **계약**: `Track.documents: Documents(stage, next_stage, items[DocItem])`이다. `DocItem`은 `doc_requirement_id`, `member_id`, `decision`(REQUIRED·NOT_REQUIRED·CHECK_NEEDED), `reason`(INFO_MISSING·POINTS_NOT_SELECTED·EXPR_ERROR·REGIONAL_GUIDE), `missing_fields`, `preview`로 되어 있다. Java DTO(`Documents`·`DocItem`)도 같은 모양이 이미 있다. 엔진은 늘 비워 둔다.
- **요청**: `submitted_doc_stages`(낸 서류 단계), `application_status`(U2 임시 코드), `points_selected`(받으려는 배점 항목)가 이미 계약에 있다. BE가 아직 채우지 않는다(빈 값).
- **서류요건**(`DocRequirement`)에는 다음 칸이 있다.
  - `apply_track_id`(없으면 공통), `condition`(required_if), `exception`
  - `household_scope_id`, `per_member`(「세대구성원 각각」 같은 원문)
  - `doc_stage`(APPLY·REVIEW·CONTRACT·AFTER_HOUSING), `supports_rule_ids`
  - `method`(ENGINE·SELF_CHECK·UNSUPPORTED), `self_check_question`, `reason_text`, `validation_status`
  - 대상자(SELF·세대원 관계)는 별도 칸이 없고 `natural_key` 둘째 토막에만 있다.
- **샘플** (서류가 있는 공고 2건, 10행):

  | 샘플 | 서류 | 조건 |
  | --- | --- | --- |
  | 제주 청년매입 | 공통 3(주민등록표·가족관계증명서·개인정보 동의서), REVIEW 단계 | 없음 → 모두 |
  | | DR-M08-04 청약통장 순위 확인서(가점 증빙 `supports_rule_ids` R-M08-17~19) | `points_selected == "SUBSCRIPTION_PAYMENT_COUNT"` |
  | | DR-M08-05 장애인증명서 | `user.is_disabled == true` |
  | 청년 전세임대 | 공통 3, APPLY 단계 | 없음 |
  | | DR-YJ26-04 수급자 증명서 | 본인·부모 중 한 명이라도 수급자(`quantify any`) |
  | | DR-YJ26-05 대학생 재학증명서 | `user.study_work_status == "UNIVERSITY"` |

  - `per_member`·`exception`·`doc_state`·SELF_CHECK 서류는 샘플에 없다.
  - **코드 불일치**: DR-M08-04 조건의 배점 항목 코드 `SUBSCRIPTION_PAYMENT_COUNT`가 규칙 `points_item`(`POINTS_SUBSCRIPTION`, A4 `itemCode`)과 다르다. 스키마 주석은 「요청 `points_selected`와 같은 코드」라고 한다. FE가 A4 `itemCode`로 받으려는 항목을 보내면 이 서류는 늘 「고르지 않음」이 된다(열린 질문 4).
- **-341 「서류 52건 중 32건이 topic에 맞는 규칙을 못 찾음」**: 원인을 확인했다. 추출 P6b(`validate/notice_docs.py`)가 서류의 `supports_topic_codes`를 같은 경로 규칙의 `topic_code`로 풀다가 못 찾은 것이다. 그래서 비는 칸은 **증빙 연결(`supports_rule_ids`)**뿐이고, 서류 행과 `condition`은 그대로 저장된다. 이 티켓의 선별은 `condition`으로 하므로 결과는 바뀌지 않는다. 영향을 받는 것은 A4 가점 증빙 서류 이름(-275)이다. 원인 수정은 재현님 몫이다.

## 설계

### 1. 서류 하나의 결정 (`judgment/documents.py` 새 파일)

신청 구분마다 그 구분의 서류(`apply_track_id`가 같거나 공통)를 원문 순서대로 본다.

| 경우 | decision | reason | 그 밖 |
| --- | --- | --- | --- |
| `validation_status` UNRESOLVED 또는 `method` UNSUPPORTED | CHECK_NEEDED | EXPR_ERROR | |
| `method` SELF_CHECK | 열린 질문 3 | | |
| 조건 없음 | REQUIRED | | |
| `exception`이 MET | NOT_REQUIRED | | 면제 조건 |
| 조건 MET | REQUIRED | | |
| 조건 NOT_MET이고 조건이 `points_selected`를 읽음 | NOT_REQUIRED | POINTS_NOT_SELECTED | 받으려는 가점 항목이 아님 |
| 조건 NOT_MET | NOT_REQUIRED | | |
| 조건 NEEDS_INPUT, 또는 모름(USER_UNKNOWN) | CHECK_NEEDED | INFO_MISSING | `missing_fields` |
| 조건이 그 밖 NEEDS_REVIEW(판정 불가·근거 없음 등) | CHECK_NEEDED | EXPR_ERROR | |

- `REGIONAL_GUIDE`는 뜻을 정할 데이터가 없어 쓰지 않는다.
- 빠진 칸(`missing_fields`)은 엔진 물을 칸과 같은 이름이다. 서류 때문에 추가 질문을 만들지는 않는다(서류 칸은 물을 칸에 넣지 않음, 열린 질문 6).

### 2. 단계 (`stage`·`next_stage`·`preview`, 열린 질문 1)

- 단계 순서는 APPLY → REVIEW → CONTRACT → AFTER_HOUSING이다.
- `stage`: 그 신청 구분에 서류가 있는 단계 중, 요청 `submitted_doc_stages`에 없는 첫 단계다. 다 냈으면 마지막 단계다.
- `next_stage`: `stage` 다음으로 서류가 있는 단계다. 없으면 null.
- `items`: `stage`와 그 뒤 단계의 서류다. 이미 낸 단계(`stage` 앞)는 뺀다. `stage`가 아닌 서류는 `preview: true`다.

### 3. 대상 세대원 펼치기 (열린 질문 2)

- `household_scope_id`와 `per_member`가 둘 다 있으면 그 세대범위의 포함 구성원마다 한 줄로 펼친다. 본인은 `member_id: null`, 세대원은 그 `member_id`다. 조건은 그 사람을 기준으로 계산한다(`member` 피연산자).
- 세대범위 구성원을 확정할 수 없으면(구성원 조건의 칸이 빔) 펼치지 않고 한 줄 CHECK_NEEDED·INFO_MISSING으로 둔다.
- 대상자가 세대원 한 사람인 서류(`natural_key`의 대상자 토막)는 이번에 펼치지 않는다. 대상자 칸이 계약에 없어서다(필요하면 추출 쪽에 칸 요청).

### 4. `doc_state` (D19)

- `{"doc_state": "DR-…"}`는 그 서류의 decision 문자열이다(예: `== "REQUIRED"`). **서류 조건 안에서만** 계산한다. 참조한 서류를 먼저 계산하고, 돌고 도는 참조는 판정 불가(UNSUPPORTED)다.
- 자격 규칙 안의 `doc_state`는 지금처럼 판정 불가다. 규칙은 서류보다 먼저 계산되기 때문이다.

### 5. 응답

- 지원 불가(INELIGIBLE) 신청 구분은 `documents: null`이다(열린 질문 5). 서류가 하나도 없는 신청 구분도 `null`이다.
- 엔진 버전 `0.3.0` → `0.4.0`. Java 기본값도 같이 올린다.
- BE: 화면 API는 없다. Java DTO가 이미 같은 모양이라, 엔진 JSON을 DTO로 읽는 테스트 하나만 더한다.

## 할 일 — 파일 단위

- ai:
  - `judgment/documents.py`(새), `judgment/engine.py`(경로마다 서류 단계 연결), `judgment/operands.py`(`doc_state`)
  - 판정 맥락에 서류 결정 조회를 둘지는 구현 때 정한다
  - `ENGINE_VERSION`
- ai 테스트 `tests/judgment/test_documents.py`(새):
  - 제주 기본(공통 3 REQUIRED·장애인증명서 NOT_REQUIRED·청약 확인서 POINTS_NOT_SELECTED)
  - 가점 항목 선택(REQUIRED), 장애 여부 미입력(CHECK_NEEDED·INFO_MISSING)
  - 전세임대 수급자(세대원 조건)
  - 단계(낸 단계 빼기·preview·next_stage)
  - 세대원 펼치기·`doc_state`·SELF_CHECK·UNSUPPORTED는 테스트용 패치로 본다
- backend: Java DTO 읽기 테스트(엔진 JSON), `application.yml` 엔진 버전
- 문서: 판정 정답 README(`documents` 정답 칸 안내), 결과 문서

## 검증 — 단계 → 확인 방법

- ai: `uv run pytest`(판정 + 전체), `ruff check`·`ruff format --check`
- 서류 선별 정답 3건
  - (a) 제주 U4-01 기본
  - (b) `points_selected`에 청약 항목 → 청약 확인서 REQUIRED
  - (c) 장애 여부 미입력 → 장애인증명서 CHECK_NEEDED + `is_disabled`
- backend: `./gradlew clean build`
- 화면: 서류 API가 없어 확인 대상이 아니다

## 하지 않을 것

- 서류 목록 BE 화면 API(명세에 정해지면 따로)
- 서류 대상자 칸 추가·세대원 한 사람용 서류 펼치기(추출 스키마)
- `supports_rule_ids` 연결 실패 수정(-341, 재현님)
- 서류 발급 기한(`issue_window`) 계산

## 열린 질문

11/03 사용자 확인: 1~6 모두 추천안대로 진행. 서류 화면 API는 이 티켓에 넣지 않는다(명세가 없고, FE -334 연동에 필요한 BE API는 명세를 정한 뒤 따로).

### 구현 중 정한 것 (11/03)

- **돌고 도는 `doc_state` 참조**: 고리에 든 서류를 모두 CHECK_NEEDED·EXPR_ERROR로 둔다. 바깥 서류만 다른 결정이 나오지 않게 하려는 것이다.
- **세대원 구성원 중 포함 여부를 모르는 사람**: 그 사람 줄을 CHECK_NEEDED·INFO_MISSING(구성원 조건의 빠진 칸)으로 낸다.
- **조건이 해당 없음(NOT_APPLICABLE)**: NOT_REQUIRED.
- **`doc_state` 값**: 펼친 서류는 한 줄이라도 필요하면 REQUIRED, 아니면 확인 필요가 있으면 CHECK_NEEDED, 그 밖 NOT_REQUIRED.
- **받으려는 배점 항목(11/03 사용자 결정)**: 사용자가 고르지 않고 해당하는 항목은 모두 받는 것으로 본다. 그래서 저장 기능·티켓은 만들지 않고, 서류 조건의 `points_selected`를 같은 판정의 가점 결과로 읽는다.
  - 점수 받음(SCORED) → 받으려 함
  - 해당 없음(NOT_MET)·그 신청 구분에 없는 항목 → 안 받음
  - 모름(UNDETERMINED) → 빠진 칸(없으면 그 대표 사유로 판정 불가)
  - 요청 `points_selected`는 계약에 남기되 서류 선별에서는 읽지 않는다(자격 규칙 안에서는 지금처럼 요청 값)
  - 사유 `POINTS_NOT_SELECTED`는 「해당하는 가점 항목이 아님」의 뜻이 된다

1. **지금 단계(`stage`)를 무엇으로 정할지**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 요청 `submitted_doc_stages`(낸 단계)로 정한다. 안 낸 첫 단계가 지금 단계다 | 계약에 이미 있는 칸이라 바로 된다. BE가 아직 비워 보내서 지금은 늘 첫 단계(보통 APPLY)다 |
   | B | `application_status`(신청 상태)로 정한다(예: 서류심사 대상 → REVIEW) | 신청 상태와 맞물린다. 상태 코드가 임시라(U2) 매핑을 지금 정할 수 없다 |

2. **대상 세대원 펼치기**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | `household_scope_id` + `per_member`가 있을 때만 세대범위 구성원마다 펼친다 | 계약에 있는 칸만 쓴다. 샘플에 해당 서류가 없어 테스트용 패치로만 확인한다 |
   | B | `natural_key`의 대상자 토막(PARENT 등)으로 그 관계의 세대원마다 펼친다 | 세대원 한 사람용 서류도 펼친다. 버전 비교용 키를 뜻으로 읽어서 깨지기 쉽다 |
   | C | 이번엔 펼치지 않는다 | 가장 단순하다. 완료 기준 「세대원 서류」를 채우지 못한다 |

3. **자가 확인(SELF_CHECK) 서류**: 11/03 질문 구조 수정으로 예/아니오로 묻지 않는다(-392).

   | 선택지 | 내용 |
   | --- | --- |
   | A(추천) | CHECK_NEEDED + 새 사유 `SELF_CHECK`. 안내 문장은 `reason_text`(없으면 `self_check_question`)를 화면이 쓴다. 계약 `DocItem.reason`에 값을 하나 더한다 |
   | B | CHECK_NEEDED + `INFO_MISSING`. 계약은 그대로지만 「정보를 넣으면 알 수 있다」로 읽혀 뜻이 틀린다 |

4. **배점 항목 코드 불일치**(DR-M08-04 `SUBSCRIPTION_PAYMENT_COUNT` ↔ `points_item` `POINTS_SUBSCRIPTION`): 엔진은 `points_selected`를 **A4 `itemCode`(= `points_item`)**로 본다(추천). 샘플은 테스트에서 코드를 맞춰 쓰고, 추출 쪽(서류 조건에 `points_item` 코드를 쓰도록)은 재현님께 알린다. 엔진이 두 코드를 서로 바꿔 읽는 표를 두는 길도 있지만, 코드가 두 벌로 굳는다.
5. **지원 불가 신청 구분의 서류**: `null`(추천, 가점과 같음). 내지 않으면 「내 신청 구분」이 지원 불가일 때 서류 화면이 빈다. 다만 그 구분으로는 신청할 수 없어 서류를 보여 줄 까닭이 적다.
6. **서류 조건의 빠진 칸을 물을 칸(추가 질문)에 넣을지**: 넣지 않는다(추천). 서류는 신청 가능 여부를 바꾸지 않고, 물을 칸은 「결과를 바꿀 수 있는 칸만」이 원칙(D15)이다. 서류 화면은 `missing_fields`로 「정보를 넣으면 필요 여부를 알 수 있어요」를 보여 줄 수 있다.
