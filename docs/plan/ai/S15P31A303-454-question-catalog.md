# S15P31A303-454 — 추가 질문 정의를 카탈로그 파일로 옮기기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-454
- 브랜치: `feat/S15P31A303-454-question-catalog` (develop `84a81c8`에서 시작)
- 확정: 11/05 지영 「추천안대로 확정」(D1~D5 A, 변환 스크립트는 일회용).
- 크기: 큼. AI 카탈로그 모델·검사·파일(질문 정의 100여 개), BE 복사본, 칼럼 타입이 질문과 안 맞는 칼럼의 정리(D5, BE 마이그레이션이 생길 수 있음).
- 완료 기준(티켓 본문):
  - [ ] 질문 116개(초안 123개 중 2-4 검토 후보 7개 제외) 정의가 카탈로그 파일에 있고, 초안 A22 `questions[]`의 카탈로그 담당 칸을 모두 채울 수 있다 → 실제 질문 수는 113개다(아래 「원본 대조」)
  - [ ] 칼럼-질문 대응 검사(입력 형식·타입 일치 포함)와 BE 복사본 동기 테스트 통과
  - [ ] 티켓 표 결정(2·3·6·13·16·20·33·33-1)이 카탈로그 파일에 반영된다
  - [ ] 리뷰와 develop Merge
- 이 티켓 뒤: -309(A22·A23). 관련: -447(코드 칼럼 선택지, 완료), -456(사람별 소득·자산 칸), -455(세대원 카드, MR !219), -201(FE 추가 질문 화면, 브랜치 `feat/S15P31A303-201-additional-questions`).

## 원본 대조 (11/05)

| 원본 | 무엇이 있나 | 쓰는 칸 |
| --- | --- | --- |
| 은진님 엑셀 `추가질문_화면_목록.xlsx` 「질문 목록」 시트 | 123행. 행마다 칼럼명·묶음(Q01~Q23)·입력 유형(T1~T9)·질문 초안(자리 표시자 `{공고 시·군}` 등)·선택지·표시 조건(말)·대상자·넘어가기·저장 범위·적용 공고 수·확인 서류·용어 설명 | 질문 ↔ 칼럼 대응, 제목의 자리 표시자, 표시 조건, 대상, 모름 허용, 저장 범위, 용어 설명, 선택지 문구 |
| FE -201 브랜치 `mockCatalog.json` | 113개. Figma 섹션 `1133:3611` 최종 문구. 질문 코드(Q06-1p 등)·짧은 이름(label)·제목(예시 값이 들어간 문장)·이유 문구·어디서 확인·빠른 값·선행 관계(`gate`·`gateOf`)·따로 사는 가족용 제목 | 질문 코드, label, 이유 문구, 어디서 확인(짧은 문구), 빠른 값, 선행 관계 |
| 카탈로그 1.0.2(`column_catalog.json`) | 칼럼 200개. 코드 칼럼 선택지(-447) | 선택지 코드·문구, 칼럼 타입 |
| 노션 「FE-BE API 명세서」 A22·A23·「BE 확인 필요」 | A22 `questions[]` 칸 정의, 40~43번(-201이 더함) | 질문 정의가 채워야 할 칸 |
| 노션 「임대 공고 컬럼 카탈로그」·「컬럼 카탈로그 상세 정리본」 | 분류·처리 원칙. 질문 문구는 없다 | 2절 칼럼 목록(질문이 있어야 할 칼럼) |

- 엑셀 123행 = 2-4 검토 후보 7행 + 나머지 116행. 116행 중 시·군·구 3행(`workplace_sigungu`·`university_location_sigungu`·`parents_residence_sigungu`)은 시·도 질문의 둘째 칸이라(명세 「시·도와 시·군·구는 한 질문에 칸이 둘」) 질문은 113개다. FE 목록 113개와 같다.
- 113개 = 칼럼 있는 질문 90 + 선행 …p 9 + 사람별 Q22 14(선행 …p 3 포함, 칼럼 없음).
- FE 목록의 선택지는 `OPTION_1` 같은 자리 표시이고, 제목은 예시 값(「의정부시」)이 들어간 화면 문장이다. 그래서 선택지는 카탈로그 코드를, 제목은 엑셀의 자리 표시자 문장을 쓴다.

## 명세 재점검 (FE-BE API 명세서, Drive 11/05 15:42 동기화본과 -201 브랜치 문서)

- A22 `questions[]`에서 카탈로그가 채울 칸: `questionCode`·`label`·`title`·`reason`·`termHelp`·`target`·`saveScope`·`allowUnknown`·`checkGuide`·`inputType`·`fields[]`(`fieldKey`·`label`·`unit`·`placeholder`·`regionLevel`·`options`·`quickValues`)·`flow`(선행). `purpose`·`order`·`applyTrackIds`·`subjects`·`currentAnswers`는 엔진·BE 몫이다.
- -201이 더한 「BE 확인 필요」 40번(대상이 아닌 사람에게 질문이 나오는지: 연속거주 시작일·장애 칸)은 이 티켓의 표시 조건(D4)으로 답한다. 41~43번은 -309다.
- -201은 같은 등본 부모·세대원의 Q22를 한 건(`parents-together`·`members-together`)으로 묻는 초안을 더했다. 저장 위치·ID는 -456에서 정한다(D3).

## 정할 것 — 설계 선택

### D1. 질문 정의를 어디에 둘지 (티켓 3번)

| 안 | 모양 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 같은 파일에 `questions[]` 목록을 더한다 (추천)** | `column_catalog.json`의 `columns[]` 옆에 `questions[]`. 질문마다 `code`·`field_keys` | 파일·버전·BE 복사본이 하나다. 질문 하나에 칼럼 둘(시·도+시·군·구), 칼럼 없는 선행을 그대로 담는다(티켓 추천) | 파일이 커진다(약 +3천 줄) |
| B. 질문 파일을 따로 둔다 | `question_catalog.json` + BE 복사본 하나 더 | 칼럼 파일이 그대로다 | 버전·복사본·동기 테스트가 둘이 된다 |
| C. 칼럼 항목 안에 둔다 | `columns[].question`을 넓힌다 | 온보딩 질문과 같은 자리 | 칸 둘·칼럼 없는 선행을 담지 못한다 |

### D2. 두 원본(엑셀·FE 목록)을 합치는 기준

| 안 | 내용 |
| --- | --- |
| **A. 칸마다 원본을 정해 합친다 (추천)** | 「원본 대조」 표대로. 질문 코드·선행 관계·label·이유 문구·어디서 확인·빠른 값은 FE 목록(Figma 최종), 칼럼 대응·제목(자리 표시자)·표시 조건·대상·모름 허용·저장 범위·용어 설명은 엑셀, 선택지는 카탈로그. 둘을 잇는 대응표(질문 코드 ↔ 엑셀 행)는 제목으로 맞추고 맞지 않는 것은 손으로 정해 결과 문서에 남긴다 |
| B. 엑셀만 | 질문 코드·선행 관계·최종 문구가 없다 |
| C. FE 목록만 | 칼럼 대응이 없고 제목이 예시 값 문장이다 |

두 원본의 값이 다르면(예: 넘어가기 「불가」인데 FE `allowUnknown: true`) 결과 문서에 목록으로 남기고 엑셀(질문 정의 원본)을 따른다.

### D3. 사람별 Q22 14개(칼럼 없음, -456)

| 안 | 내용 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 문구만 넣고 「칼럼 대기」로 표시 (추천)** | `field_keys: []`, `pending: "S15P31A303-456"`. 검사는 대기 질문만 칼럼 없음을 허용한다. -309는 대기 질문을 내리지 않는다(명세 5번 「반영 전까지 Q22는 나오지 않는다」와 같음) | FE 문구가 한곳에 모인다. -456은 `field_keys`만 채우면 된다 | 칼럼이 정해지면 질문 모양(사람별·합친 값)이 바뀔 수 있다 |
| B. 빼고 -456에서 더함 | 이번 질문은 99개 | 대기 상태가 없다 | 완료 기준 숫자가 달라지고 문구가 FE 브랜치에만 남는다 |

### D4. 표시 조건(티켓 6번, 「BE 확인 필요」 40번)

엑셀 표시 조건 중 프로필만으로 판단되는 것만 `shown_when`으로 적는다. 「판정에 필요할 때」·「감점 대상」·「해당 공고」처럼 공고 규칙이 정하는 것은 엔진이 물을 칸으로 낼 때만 나오므로 조건을 적지 않는다.

| 안 | 공고 값 참조 | 예 |
| --- | --- | --- |
| **A. 비교 하나를 더한다 (추천)** | `{"column": "residence_sido", "op": "EQ_NOTICE_REGION", "value": "SIDO"}`(온보딩 거주지가 공고 시·도와 같음). 칼럼 값과 비교하는 `GT`(소득 있음 `applicant_monthly_income > 0`)도 더한다 | 기존 `shown_when` 문법(-413)에 연산 둘만 늘어난다. 거르는 구현은 -309 |
| B. 문장으로만 둔다 | `shown_when_note: "온보딩 거주지가 공고 시·군과 같을 때"` | 기계가 못 읽어 -309가 다시 해석해야 한다 |

40번 답: 연속거주 시작일 2개는 A의 공고 지역 조건, 장애 칸(`disability_severity`·`is_severely_disabled_employment_act`·`resides_in_disability_facility`)은 「7-2 등록 장애인에 본인 포함」(`registered_disabled_relations CONTAINS_ANY SELF`) 조건을 단다. 질문의 `shown_when`은 칼럼의 `shown_when`과 같은 값이어야 하는 경우가 많아, 질문에만 있고 칼럼에는 없으면 칼럼에도 적는다(검사로 맞춤).

### D5. 칼럼 타입이 질문과 안 맞는 칼럼

| 칼럼 | 지금(카탈로그·DB) | 질문 | 처리 (추천) |
| --- | --- | --- | --- |
| `district_residence_periods`(공고 전용) | INT 개월 | LIST 기간 목록(Q21-6, 시작일·종료일) | 카탈로그를 LIST(항목 칸 `start_date`·`end_date`)로 바꾼다. 공고 전용 답은 JSON이라 DB 변경 없음 |
| `joblink_identity_type`·`redevelopment_priority_rank`(공고 전용) | ENUM, 선택지 없음 | 하나 고르기 | 엑셀 선택지로 코드·문구를 정한다(DB 변경 없음) |
| `non_housing_residence_type`·`vulnerable_housing_type` | ENUM, 선택지 없음(-447이 미정으로 둠) | 하나 고르기 | 엑셀 선택지로 코드·문구를 정한다. DB CHECK는 걸지 않는다(-447 원칙: 값 확정 뒤 새 파일) |
| `national_merit_mpva_rank` | ENUM·varchar | 숫자(순위) | 카탈로그를 INT로, DB를 `integer`로 바꾸는 마이그레이션(값은 아직 비어 있음) |
| `long_jeonse_minus_exception` | ENUM·varchar | 예/아니오 | 카탈로그를 BOOL로, DB를 `boolean`으로 바꾸는 마이그레이션 |

다른 안은 「질문을 칼럼 타입에 맞춘다」(순위를 코드로 고르게 하는 등)인데 화면(Figma)과 달라져 고르지 않았다. 마이그레이션 두 칼럼은 BE `ProfileCatalog`·`MemberProfileMigrationTest`와 함께 고친다.

## 질문 정의 모양 (D1 A 기준)

```json
{
  "code": "Q02-1",
  "field_keys": ["workplace_sido", "workplace_sigungu"],
  "label": "소득근거지",
  "title": "소득이 발생하는 근무지는 어느 시·도인가요?",
  "reason": "판정 조건을 확인할 때 사용해요.",
  "term_help": null,
  "target": "SELF",
  "save_scope": "PROFILE",
  "allow_unknown": true,
  "check_guide": "재직증명서",
  "input_type": "REGION",
  "fields": [
    {"key": "workplace_sido", "label": "시·도", "region_level": "SIDO"},
    {"key": "workplace_sigungu", "label": "시·군·구", "region_level": "SIGUNGU"}
  ],
  "shown_when": {"column": "applicant_monthly_income", "op": "GT", "value": 0},
  "gate": null,
  "pending": null
}
```

- `input_type`: `DATE`·`NUMBER`·`YES_NO`·`SINGLE_CHOICE`·`MULTI_CHOICE`·`REGION`·`LIST`·`AMOUNT`(명세 A23 표). 엑셀 T8 「자녀별 확인」은 입력 형식이 아니라 대상이 자녀인 `YES_NO`·`DATE`다.
- `fields[]`: 칸마다 라벨·단위·예시·지역 단계·빠른 값. 선택지는 적지 않고 칼럼 `value.options`·`option_labels`를 쓴다(중복 방지). 예/아니오·날짜 칸 하나짜리 질문은 `fields`를 생략하면 `field_keys`로 칸 하나를 만든다.
- `gate`: 선행 질문만 `{"opens_on": [true], "dependents": ["Q06-1"]}`. 뒤 질문은 `gate_of`로 선행 코드를 가리킨다. 칼럼 있는 선행(Q10-2 → Q10-3 `["RECIPIENT"]`)도 같다.
- 선행 …p 12개: `field_keys: []`, 저장하지 않는다(명세 「…p는 판정에 쓰지 않는 거쳐 가는 값」). Q11-1p는 결격 칼럼(`is_currently_public_rental_tenant` 등)과 잇지 않는다(티켓 13번).
- 자리 표시자는 `{공고 시·군}`·`{시·도}`·`{공고 지역}`·`{부모}`·`{세대원}`만 쓴다(검사). BE가 실제 값으로 바꾼다(티켓 20번).
- `target`: 카탈로그 칼럼의 `subject`를 그대로 쓰고 사람별로 쪼개지 않는다(티켓 16번). 칼럼 없는 질문은 엑셀 대상자에서. `HOUSEHOLD`는 세대 전체.
- 2-4 검토 후보 7개 질문은 넣지 않는다(티켓 33번). 33-1(`dependent_siblings`는 인원 수 하나로 묻는다)은 2-4를 묻기로 할 때의 모양이라 질문 정의는 만들지 않고 카탈로그 `note`에 적는다.
- `catalog_version` 1.0.2 → 1.1.0(질문 목록이 생김).

## 검사 (`catalog/checks.py`, 테스트)

- 질문 `code` 중복 없음, `field_keys`의 칼럼이 카탈로그에 있고 분류가 ON_DEMAND·NOTICE_SPECIFIC(검토 후보·결격·계산·절차·기업이면 실패).
- 2절(2-1·2-2·2-3)·3절 칼럼마다 질문이 있거나 「질문 없음」 목록(사유와 함께)에 있다.
- 입력 형식 ↔ 칼럼 타입: DATE↔DATE, NUMBER↔INT, YES_NO↔BOOL, SINGLE_CHOICE↔ENUM(선택지 있음), MULTI_CHOICE↔ENUM_LIST, REGION↔STRING(이름이 `_sido`·`_sigungu`), LIST↔LIST, AMOUNT↔LONG. 칼럼 둘 이상이면 REGION만.
- 선행: `dependents`가 있는 질문이고 그 질문의 `gate_of`가 이 선행이다. `opens_on`은 예/아니오면 불, 선택이면 그 칼럼 선택지 코드.
- `pending` 질문만 `field_keys`가 비어도 된다(선행 …p 제외). 자리 표시자는 허용 목록만.
- 저장 범위: NOTICE_SPECIFIC 칼럼 ↔ `NOTICE_ONLY`, 나머지 ↔ `PROFILE`.
- BE 복사본 동기(기존 `test_column_catalog.py`). BE `ColumnCatalogFileReader`는 모르는 칸을 무시하므로 `questions[]`를 더해도 읽기는 그대로다(확인 테스트).

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/catalog/models.py`: `CatalogQuestion`·`QuestionField`·`QuestionGate`·`InputType`·`SaveScope`, `ConditionOp`에 `GT`·`EQ_NOTICE_REGION`, `ColumnCatalog.questions`.
- `ai/src/oinkoink_ai/catalog/checks.py`: 위 「검사」.
- `ai/src/oinkoink_ai/catalog/column_catalog.json`: `questions[]` 113개, D4 칼럼 `shown_when`, D5 칼럼 타입·선택지, `catalog_version` 1.1.0.
- `ai/scripts/`(또는 scratchpad, 커밋하지 않음): 엑셀·FE 목록 → `questions[]` 초안을 만드는 일회용 변환 스크립트. 결과를 손으로 확인·보정한다. 스크립트를 저장소에 둘지는 열린 질문.
- `ai/tests/catalog/test_column_catalog.py`(+ 새 질문 시험): 검사가 실제로 실패를 잡는지(LIST ↔ 정수 등) 단위 시험.
- `backend/src/main/resources/catalog/column-catalog.json`: `export`로 다시 만듦.
- D5 BE: `backend/src/main/resources/db/migration/V<시각>__change_profile_question_types.sql`(두 칼럼 타입 변경), BE `ProfileCatalog`가 타입을 읽는 곳·`MemberProfileMigrationTest`.
- 문서: `ai/src/oinkoink_ai/catalog/README.md`(질문 목록 절), 명세 사본 A22 「카탈로그 담당 칸 출처」 메모, 계획서·결과 문서. 노션 카탈로그·명세 「BE 확인 필요」 2·3·6·13·16·20·33·40번 답 초안(노션 수정은 지영).

## 검증 — 단계 → 확인 방법

- 모델·검사 → `ai/`에서 `pytest tests/catalog`, 일부러 틀린 질문으로 실패 확인.
- 전체 → `ai/`에서 `pytest`, `ruff check`, `ruff format --check`.
- BE → `backend/`에서 `./gradlew build`(복사본 읽기, D5 마이그레이션·`MemberProfileMigrationTest`).
- 내용 → 질문 113개 대응표(코드 ↔ 엑셀 행 ↔ 칼럼)를 결과 문서에 남기고, 원본끼리 다른 값 목록을 적는다. FE `mockCatalog.json`과 코드·선행 관계가 같은지 스크립트로 대조.

## 하지 않을 것

- 추가 질문 API(A22·A23, -309)와 표시 조건을 실제로 거르는 코드.
- 사람별 소득·자산 칸과 Q22 `field_keys`(-456), 2-4 분류 되돌리기(-447).
- 새 코드 칼럼의 DB 허용 값 CHECK(D5의 두 ENUM). 값 확정 뒤 새 파일.
- FE 화면 변경(-201, 알림만).

## 열린 질문

- D1~D5 선택. 추천은 모두 A(D5는 표의 처리).
- 엑셀·FE 목록 → 질문 정의 변환 스크립트를 저장소(`ai/scripts/`)에 남길지, 일회용으로 쓰고 결과만 커밋할지. 추천: 일회용(원본 엑셀이 저장소 밖이라 다시 돌릴 수 없다).
