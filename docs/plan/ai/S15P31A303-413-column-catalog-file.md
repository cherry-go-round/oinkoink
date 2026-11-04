# S15P31A303-413 — 컬럼 카탈로그를 버전 붙은 데이터 파일로 옮기기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-413
- 브랜치: `feat/S15P31A303-413-column-catalog-file`
- 크기: 큼(추출·엔진·BE가 함께 읽는 공통 계약 파일)
- 완료 기준:
  - [ ] 200개 칼럼이 분류·속성·노출 조건과 함께 버전 붙은 파일 하나에 있고, 절별 개수가 확정본과 같다
  - [ ] 파일을 읽는 모듈과 검사 테스트 통과
  - [ ] `columns.py` 임시 컬럼 → 카탈로그 식별자 대응표와 카탈로그에 없는 컬럼 목록
  - [ ] BE 내보내기 방법이 정해져 프로필 표·-309·-281이 같은 판을 쓸 수 있다
  - [ ] 노션과 어긋나는 곳·빠진 속성 목록 공유
  - [ ] 리뷰와 develop Merge

## 왜 필요한가

- 지금 칼럼 목록은 `ai/src/oinkoink_ai/extract/columns.py`의 임시 목록 44개(본인 27·세대원 17, 파생 1)다. 이 목록은 추출(`convert.py`·`prompts.py`)만 읽는다. 엔진은 규칙에 적힌 이름을 그대로 쓰고, BE는 개발용 프로필 파일(`minsu.json`)의 키를 쓴다.
- 11/04 노션 「컬럼 카탈로그 상세 정리본」 확정본(200개)이 기준이 됐다. B1 결정으로 **DB 칼럼 이름도 카탈로그 컬럼명과 같다.** 그래서 추출·엔진·BE 질문·BE 프로필 표가 같은 목록 하나를 읽어야 이름이 어긋나지 않는다.
- 이 파일을 기다리는 티켓: -414(엔진 입력 키), -392(결격 분류), -416(계산 재료), -281(B1 프로필 표·칼럼 대응 테스트), -309(질문 목록, 노출 조건으로 후속 상태 다시 계산), -415(추출 지시).

## 결정할 것 — 선택지와 추천

### D1. 파일 형식

| 형식 | 장점 | 단점 |
| --- | --- | --- |
| **JSON (추천)** | Python 표준 라이브러리와 Java(Jackson)가 바로 읽는다. 저장소에 이미 `ai/schema/*.json` 계약 파일이 있다 | 주석을 못 단다(설명은 `note` 칸으로) |
| TOML | 주석을 달 수 있고 사람이 고치기 쉽다. Python 3.12 `tomllib`로 읽는다 | Java는 라이브러리를 더해야 한다. 칼럼 하나의 속성이 깊으면 장황하다 |
| YAML | 읽기 쉽다 | PyYAML 의존성이 새로 생긴다. 들여쓰기 실수로 값이 바뀐다 |
| CSV | 엑셀로 고친다 | 선택지 목록·노출 조건 같은 중첩 값을 담기 어렵다 |

추천 이유: 두 언어가 추가 의존성 없이 읽고, 기존 계약 파일과 같은 방식이다.

### D2. 파일 위치와 BE에 넘기는 방법

먼저 고정 조건이 있다. AI 이미지에는 `ai/src`만 들어가므로 엔진이 읽을 원본은 패키지 안(`ai/src/oinkoink_ai/catalog/`)에 둬야 한다. BE 이미지는 `backend/`만 빌드하므로 빌드할 때 `../ai`를 읽을 수 없다.

| 방법 | 장점 | 단점 |
| --- | --- | --- |
| **A. ai 원본 + BE `resources`에 복사본, 내보내기 명령, ai 테스트가 같은지 확인 (추천)** | BE 실행·테스트가 AI 서버 없이 읽는다. 기존 `schema/export.py`(모델 → JSON 파일, 테스트로 같은지 확인)와 같은 방식이다 | 파일이 두 곳에 있다. BE 복사본만 고치면 ai 테스트가 돌 때까지 모른다(CI는 바뀐 파트만 돈다) |
| B. ai-api에 카탈로그 조회 API | 파일이 한 곳 | BE 시작·테스트에 AI 서버가 필요하다. 지금 없는 API다 |
| C. Flyway 시드로 카탈로그 표 | SQL로 조회 | JSON·SQL 두 곳을 버전 관리한다. 바뀔 때마다 마이그레이션이 필요하다 |
| D. Gradle이 빌드할 때 `../ai`에서 복사 | 파일이 한 곳 | BE Docker 빌드 범위가 `backend/`라 이미지 빌드가 실패한다 |

A의 단점은 이렇게 줄인다. 복사본 맨 위에 `"generated_from": "ai/src/oinkoink_ai/catalog/column_catalog.json"`을 넣어 직접 고치지 말라고 알린다.

### D3. 노출 조건을 적는 형식

노출 조건은 「이 질문은 앞 질문이 무엇일 때 보이는가」를 뜻한다. BE 저장 서비스(Java, 온보딩은 -281·추가 질문은 -309)가 이 조건으로 후속 상태를 다시 계산하고, 엔진(Python)도 읽을 수 있다.

| 형식 | 예 | 판단 |
| --- | --- | --- |
| **구조 JSON (추천)** | `{"any": [{"column": "has_co_registered_members", "op": "EQ", "value": true}, {"column": "is_married_or_engaged", "op": "EQ", "value": true}]}` | 두 언어 모두 파서 없이 읽는다. 연산자를 몇 개로 묶어 검사할 수 있다 |
| 문자열 식 | `"has_co_registered_members == true OR is_married_or_engaged == true"` | 사람이 읽기 쉽지만 Java·Python 양쪽에 식 파서가 필요하다 |
| 추출 조건식(`schema/expr.py`) 재사용 | `{"op": "OR", "args": [...]}` 형태 | 엔진 평가기를 쓸 수 있지만 피연산자 13종이라 무겁고, Java 저장 서비스엔 과하다 |

연산자는 확정본 온보딩에 필요한 것만 둔다.

| 연산자 | 쓰는 곳 |
| --- | --- |
| `EQ` | 「3-1 = 네」 등 |
| `CONTAINS_ANY` | 「1-4-1에서 『그 외 사람』 말고 다른 관계를 하나 이상 선택」 |
| `NOT_AFTER_TODAY` | 「출생한 자녀일 때만」(태아면 NOT_APPLICABLE) |

묶을 때는 `all`·`any`를 쓴다.

### D4. 카탈로그에 없는 값

확정본에는 2절(필요할 때 받는 90개)의 타입·선택지·후속 노출 조건(예: `is_national_merit` 아니요 → `national_merit_category`)이 없다. 결격 칼럼의 안내 고정 문구와 칼럼별 조건 영향(자격·순위·가점…)도 없다.

| 방법 | 판단 |
| --- | --- |
| **제안값을 넣고 칼럼마다 `unconfirmed`에 그 속성 이름을 적는다 (추천)** | BE 프로필 표 DDL(-281)이 바로 쓸 수 있다. 제안값은 B1 인계서와 같은 이름 규칙이다(`is_*` → BOOL, `*_date` → DATE 등). 확정 전임이 파일에 남아 「AI가 임의로 확정하지 않는다」(카탈로그 원칙)와 맞다 |
| 비워 둔다 | 정확하지만 BE 프로필 표·저장 작업이 작성자 답을 기다린다 |

결격 안내 문구와 조건 영향은 제안값도 넣지 않고 비워 둔다. 문장·판정 의미라 작성자가 정한다.

## 파일 모양

```json
{
  "catalog_version": "1.0.0",
  "source": "노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본(온보딩 8단계 최종안 v2)",
  "columns": [
    {
      "key": "spouse_monthly_income",
      "name": "배우자 세전 월평균 소득",
      "category": "ONBOARDING",
      "section": "3/8",
      "subject": "SPOUSE",
      "value": {"type": "LONG", "unit": "KRW"},
      "storage": {"table": "member_profile_basic", "column": "spouse_monthly_income"},
      "question": {"number": "3-1-3", "label": "배우자 세전 월평균 소득"},
      "skip": "ALLOWED",
      "shown_when": {"column": "spouse_has_income", "op": "EQ", "value": true},
      "as_of_date": true,
      "unconfirmed": []
    }
  ]
}
```

| 칸 | 뜻 | 값 |
| --- | --- | --- |
| `key` | 카탈로그 컬럼명 | `children[].child_birth_date` 같은 목록 하위 이름도 그대로 |
| `name` | 한국어 이름 | 카탈로그 문구 |
| `category` | 분류 9종 | `ONBOARDING`·`ON_DEMAND`·`NOTICE_SPECIFIC`·`DISQUALIFICATION`·`DERIVED`·`WORKPLACE_DERIVED`·`PROCEDURE`·`COMPANY`·`REVIEW_CANDIDATE` |
| `section`·`group` | 절과 절 안 묶음 | `3/8`, `2-2`·`보훈`, `5-1` |
| `subject` | 정보 대상 | `SELF`·`SPOUSE`·`PARENT`·`CHILD`·`HOUSEHOLD_MEMBER`(이름 접두어 `spouse_`·`parents_`·`children[]`·`household_members` 규칙으로 정하고 결과 문서에 목록) |
| `value` | 타입·단위·선택지 | `DATE`·`BOOL`·`LONG`·`INT`·`STRING`·`ENUM_LIST`·`MAP`·`LIST`, `options`(코드 목록), `map_keys` |
| `storage` | B1 저장 위치 | 표·칼럼. 저장하지 않으면 `null` |
| `question`·`skip` | 질문 번호·문구, 넘어가기 | `ALLOWED`·`NOT_ALLOWED`·`PER_FIELD`(8-1-1 칸별로 비우기) |
| `shown_when` | 노출 조건(D3) | `null`이면 항상 보이거나 묻지 않음 |
| `special_answers` | 특수 답 | 「소득 없음」 = 0 ANSWERED, 7-1 「해당 없음」 = 빈 목록 NOT_APPLICABLE, 7-2 「없음」 = 빈 목록 ANSWERED, 예비부부 → `marriage_date` NOT_APPLICABLE |
| `as_of_date` | 입력일 칼럼이 필요한지 | 소득·자산·자동차 4개 |
| `derived_from` | 계산 칼럼의 재료·식 | 온보딩에서 내려온 8개만 식이 있고, 나머지 28개·근무지 2개는 재료 미정 |
| `guide_text` | 결격 안내 고정 문구 | 확정본에 없어 `null` |
| `unconfirmed` | 제안값인 속성 이름 | 예: `["value", "shown_when"]` |

자동 판정 여부(포함·제외·검토 중)는 분류에서 정해지므로 칸을 두지 않고 모델의 계산 속성으로 둔다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/catalog/column_catalog.json`(새 파일): 200개. 노션 확정본(첨부 md)을 일회용 변환 스크립트(작업 폴더, 커밋 안 함)로 옮긴 뒤 노출 조건·특수 답·저장 위치를 채운다.
- `ai/src/oinkoink_ai/catalog/models.py`(새 파일): Pydantic 모델 `ColumnCatalog`·`CatalogColumn`·`ValueSpec`·`Storage`·`ShownWhen`과 코드 목록(`StrEnum`). 모르는 칸은 거절한다(`schema/`와 같은 `extra="forbid"`).
- `ai/src/oinkoink_ai/catalog/checks.py`(새 파일): `list_catalog_problems(catalog) -> list[str]`.
  - 식별자 중복
  - 계산 재료·노출 조건이 카탈로그에 있는 칼럼만 쓰는지
  - 노출 조건 값이 그 칼럼의 선택지·타입과 맞는지
  - 선택지는 `ENUM_LIST`에만 있는지
  - 저장 표가 B1 표 5개 중 하나인지
  - 저장 칼럼 이름 = `key`인지(B1 예외: `co_registered_counts`, 자녀·세대원 칼럼)
- `ai/src/oinkoink_ai/catalog/__init__.py`(새 파일): `get_column_catalog()` — 패키지 안 파일을 읽어 모델로 바꾸고, 문제가 있으면 예외를 낸다. 한 번 읽으면 캐시한다.
- `ai/src/oinkoink_ai/catalog/export.py`(새 파일, D2=A): BE 복사본을 쓴다. `uv run python -m oinkoink_ai.catalog.export`.
- `backend/src/main/resources/catalog/column-catalog.json`(새 파일, D2=A): 복사본. BE 코드는 바꾸지 않는다.
- `ai/src/oinkoink_ai/catalog/README.md`(새 파일):
  - 두는 것·두지 않는 것
  - 고치는 순서: 노션 → JSON → export → 버전
  - 버전 규칙: 아래 「버전 규칙」
  - `columns.py` 44개 → 카탈로그 대응표: 같은 뜻·이름 바뀜·모양 바뀜·카탈로그에 없음
- `ai/tests/catalog/test_column_catalog.py`(새 파일): 아래 검증 항목.
- `ai/README.md`: 폴더 구조에 `catalog/` 한 줄.

### 버전 규칙(티켓 해야 할 일 6)

- 칼럼을 더하거나 빼거나 속성을 바꾸면 `catalog_version`을 올린다.
  - 칼럼 추가·삭제·이름 변경은 가운데 자리를 올린다.
  - 속성만 바꾸면 끝자리를 올린다.
- 엔진이 카탈로그를 읽게 된 뒤(-414·-392)에는 판정에 영향을 주는 변경이면 `ENGINE_VERSION`도 함께 올린다. BE 판정 기록 재사용 키에 엔진 버전이 들어가므로 기존 기록 재사용이 풀린다.
- 추출 지시가 카탈로그를 읽게 된 뒤(-415)의 재추출 판단은 -415에서 정한다.

## 검증 — 단계 → 확인 방법

- 절별 개수 → `test_column_catalog.py`. 아래 개수와 같은지 확인한다.
  - 온보딩 32
  - 필요 시 90(2-1 25 · 2-2 49 · 2-3 9 · 2-4 7)
  - 공고 전용 10
  - 결격 9
  - 계산·절차·제외 59(5-1 36 · 5-2 2 · 5-3 13 · 5-4 8)
- B1 표별 개수 → 같은 테스트.
  - basic 29 · extra 29 · checklist 49 · household_person 8
  - `notice_specific_response` 10
  - 저장 안 함 75(검토 후보 7 + 68)
- 문제 0건 → `list_catalog_problems(get_column_catalog()) == []`. 일부러 틀린 카탈로그로 각 검사가 걸리는지도 확인한다.
- 대표 값 → 테스트로 확인한다.
  - `welfare_qualifications` 선택지 7개
  - `spouse_monthly_income` 노출 조건
  - `household_member_owns_house`의 `any` 조건
  - 계산 8개의 재료
- 원본과 대조 → 첨부 md의 컬럼명 목록과 JSON `key` 목록을 스크립트로 비교한다. 빠진 것·더 있는 것이 0이면 된다(작업 폴더, 결과 문서에 기록).
- BE 복사본 → 복사본이 원본과 같은지 테스트(`schema/test_export.py`와 같은 방식).
- 전체 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest` 각 1회.
- BE → 코드 변경이 없고 리소스 파일 하나만 더하므로 로컬 BE 검사는 생략하고 이유를 적는다(CI `be-*` job은 돈다).

## 하지 않을 것

- `extract/columns.py`·추출 지시·검증을 카탈로그로 바꾸기(-415·-339). `columns.py`는 그대로 둔다.
- 엔진 입력 키 전환(-414), 결격 분류·`check_guides`(-392), 계산식 구현(-416).
- B1 DDL·저장 서비스(-281·-309), BE 코드에서 복사본 읽기(-446).
- 재추출, 노션 문서 수정, 카탈로그에 없는 값 확정(제안값은 `unconfirmed`로 표시만).

## 열린 질문

1. D1~D4 선택. 추천은 JSON / A(ai 원본 + BE 복사본) / 구조 JSON / 제안값 + `unconfirmed` 표시.
2. (11/04 합의) -415 역할 나눔: 카탈로그 파일과 `columns.py` 대응표는 -413, 추출 지시 교체는 -415.
3. 빠진 속성·어긋남 목록(2절 타입·선택지·후속 노출 조건, 결격 안내 문구, 칼럼별 조건 영향, `household_members` 하위 칸 이름, 계산 재료, 상위 문서가 188개판인 것)은 결과 문서에 정리한다. 카탈로그 작성자에게는 지영님이 전달한다.
