# S15P31A303-447 — 코드 칼럼 선택지 정하기와 DB 허용 값 CHECK

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-447
- 브랜치: `feat/S15P31A303-447-code-column-options` (develop `b7fd483`에서 분리, -446 머지 포함)
- 크기: 큼(카탈로그 공통 계약 + BE 읽기 코드 + DB 마이그레이션)
- 완료 기준(티켓 원문):
  - [ ] 코드 칼럼마다 선택지 초안(코드·화면 문구)이 카탈로그에 있다(11/05 수정: 근거는 카탈로그에 두지 않는다, D3)
  - [ ] 확인 결과가 반영되고, 확인된 칼럼은 `unconfirmed`에서 빠진다(확인: 지영, 11/05 결정)
  - [ ] 확인된 칼럼에 DB 허용 값 CHECK가 걸리고 마이그레이션 테스트가 통과한다(허용 밖 코드 → 거부)
  - [ ] BE 복사본이 원본과 같다(테스트)
  - [ ] 리뷰와 develop Merge

## 왜 필요한가

「정해진 값 중 하나만 들어가는 칸」(코드 칼럼) 중 확정본에 선택지가 없는 것이 19개다. 그래서 세 가지가 막혀 있다.

- 추가 질문(-309)이 화면에 선택지를 띄우지 못한다.
- 판정 엔진(-416 계산, 추출 -415)이 규칙과 비교할 코드를 모른다.
- DB가 오타 값을 막지 못한다. -281은 이 칼럼을 `varchar(128)`·`text[]`로만 만들었다.

온보딩 코드 칼럼 3개는 선택지가 확정돼 DB CHECK(`ck_mpb__…_codes`)와 BE 검사가 모두 걸려 있다. 나머지도 같은 상태로 만든다.

## 지금 상태(develop `b7fd483`에서 확인)

| 항목 | 상태 |
| --- | --- |
| 카탈로그 | `catalog_version` 1.0.1. 19개 모두 `value.options` 없음, `unconfirmed`에 `value` |
| BE 읽기(-446 `ColumnCatalogFileReader`) | `ENUM_LIST`의 `options`만 허용 코드(`ProfileField.codes`)로 읽는다. `ENUM`(코드 하나)은 `TEXT`로 읽고 선택지를 버린다. 모르는 JSON 칸은 무시한다(`FAIL_ON_UNKNOWN_PROPERTIES` 끔) |
| BE 검사(`OnboardingProfile`) | 허용 코드 검사는 목록 값(`CODES`)에만 한다. 2절 저장 경로는 아직 없다(-309) |
| DB | 프로필 표 17개 칼럼(티켓 제목의 16개 + 2-4 `parents_family_status`)에 값-상태 CHECK만 있고 허용 값 CHECK는 없다. 공고 전용 2개는 `notice_specific_response.answers_json` 안이라 칼럼이 아니다 |

### 대상 19개(D6 뒤 18개, DB CHECK 대상 16개)

| # | 칼럼 | 고르는 수 | 표 |
| --- | --- | --- | --- |
| 1 | `disability_severity` 장애 정도 | 하나 | extra |
| 2 | `spouse_disability_type` 배우자 장애 유형 | 하나 | extra |
| 3 | `parents_recipient_status` 부모 수급·차상위·한부모 자격 | 여러 | extra |
| 4 | `parents_recipient_benefit_types` 부모 급여 종류 | 여러 | extra |
| 5 | `subscription_account_type` 청약통장 종류 | 하나 | extra |
| 6 | `rental_move_reason` 감점 배제 사유 | 하나 | extra |
| 7 | `long_jeonse_minus_exception` 재당첨 감점 예외 | 하나 | extra |
| 8 | `university_school_type` 대학 유형 | 하나 | extra |
| 9 | `last_school_type` 최종 졸업·중퇴 학교 유형 | 하나 | extra |
| 10 | `parents_family_status` 부모 생존·혼인 관계 | 하나 | extra(D6에서 대상 제외) |
| 11 | `national_merit_category` 국가유공자 등 구분 | 하나 | checklist |
| 12 | `national_merit_injury_grade` 상이·장해 등급 | 하나 | checklist |
| 13 | `national_merit_mpva_rank` 보훈부 통보 순위 | 하나 | checklist |
| 14 | `minor_head_exception_type` 미성년 세대주 예외 | 하나 | checklist |
| 15 | `non_housing_residence_type` 비주택 거주 유형 | 하나 | checklist |
| 16 | `vulnerable_housing_type` 주거취약 거처 유형 | 하나 | checklist |
| 17 | `long_term_care_grade` 노인장기요양 등급 | 하나 | checklist |
| 18 | `joblink_identity_type` 일자리연계형 신분요건 | 하나 | 공고 전용 |
| 19 | `redevelopment_priority_rank` 냉천지구 우선공급 순위 | 하나 | 공고 전용 |

## 결정할 것 — 선택지와 추천

### D1. 화면 문구를 어디에 두나

코드(`SEVERE`)만으로는 화면에 띄울 문구(「심한 장애」)가 없다.

| 방법 | 판단 |
| --- | --- |
| **A. `value`에 `option_labels`(코드 → 문구)를 더한다 (추천)** | `options`는 지금처럼 코드 목록이라 온보딩 3개·BE 읽기 코드가 그대로다. BE는 모르는 칸을 무시하므로 깨지지 않는다. -309가 문구를 바로 쓴다 |
| B. `options`를 `[{code, label}]` 객체 목록으로 바꾼다 | 한곳에 모이지만 모델·BE 읽기·온보딩 3개·테스트를 모두 바꿔야 한다 |
| C. JSON에는 코드만, 문구는 README 표에 | 사람은 읽기 좋지만 -309가 문구를 쓸 수 없다 |

- 검사를 하나 더한다: `option_labels`의 키가 `options`와 같아야 한다.
- 온보딩 3개의 문구는 이번에 넣지 않는다(FE에 이미 있다, 범위 밖).
- (11/05 수정) 처음에는 근거 칸 `option_source`도 두려 했으나 뺐다. D3 참고.

### D2. 「코드 하나」(15개)도 BE가 허용 코드를 검사하게 할까

지금 BE는 `ENUM`의 선택지를 버린다. 그래서 카탈로그에 선택지를 채워도 BE에는 닿지 않는다.

| 방법 | 판단 |
| --- | --- |
| **A. 읽기 코드가 `ENUM`의 `options`도 `ProfileField.codes`로 읽고, 값 하나짜리도 허용 코드를 검사한다 (추천)** | 선택지 → BE 검사 연결이 이번에 끝난다. -309는 저장 경로만 붙이면 된다. 지금 2절 저장 경로가 없어서 당장 바뀌는 동작은 없다 |
| B. 그대로 두고 -309에서 연결한다 | 이번 범위는 작아진다. 하지만 -309가 읽기 코드까지 손대야 한다 |

- A의 모양: 타입은 `TEXT` 그대로 두고 `codes`만 채운다. 새 타입을 만들지 않는다.
- 값 하나짜리 검사는 `OnboardingProfile`의 목록 검사와 같은 규칙을 쓰는 작은 분기로 둔다.

### D3. 근거는 어디서 오나 — 결정(11/05, 지영)

**근거는 카탈로그에 미리 저장하지 않는다.** 사용자가 공고를 열었을 때, 그 공고의 공고문에서 나온 근거를 보여 준다. 이 흐름은 AI 쪽에 이미 있다.

- 추출이 공고문에서 규칙을 만들 때 규칙마다 근거 조항을 단다(`Rule.evidence_clause_ids` → `source_evidence`).
- 판정 결과의 조건·가점·순위와 물을 칸도 근거를 단다.
  - 조건·가점·순위: `evidence_clause_ids`
  - 물을 칸: `AskField.for_rule_ids` → 규칙의 근거
- BE는 이 근거를 A7(`/me/assessments/{assessmentId}/evidences`)·A8(`/notices/{noticeId}/evidences`)로 보여 준다.
- 그래서 추가 질문(-309)의 근거도 「이 질문을 부른 규칙의 근거 조항」이다. 카탈로그 칸이 아니다.

카탈로그는 선택지 코드·문구만 정한다. 공고 규칙이 같은 코드로 비교해야 하므로, 추출(-415)은 공고문 구분을 이 코드로 옮긴다.

- 선택지 구분을 정할 때 개발 DB의 공고 9건 원문을 참고했다(`ssh oinkoink-dev`, 읽기 전용). 법령은 쓰지 않았다.
- 구분을 정할 공고문 내용이 없는 칼럼은 선택지를 비우고 결과 문서에 따로 모은다.

(처음 계획: 근거를 칸 `option_source`에 저장한다. 11/05 지영님이 바로잡아 위처럼 바꿨다.)

### D4. MR을 어떻게 나누나

DB CHECK는 확인 뒤에만 건다(티켓 결정). 확인은 지영님이 직접 한다(11/05 결정). 그래서 ① 초안을 올린 뒤 바로 확인하고 ②로 이어 갈 수 있다.

| 방법 | 판단 |
| --- | --- |
| A. MR 두 개: ① 초안·문구 + BE 검사 연결, ② 확인 반영 + CHECK 마이그레이션 | ①이 먼저 머지되면 -309·-416이 초안 코드로 진행할 수 있다. ②는 DB 변경이라 DB 담당(가은님) 리뷰를 따로 받기 쉽다 |
| **B. 확인까지 마치고 MR 하나 (11/05 지영 결정으로 바꿈)** | 이력은 한 번이지만 확인이 끝날 때까지 -309·-416이 기다린다 |

(11/05 수정) 처음에는 A로 정해 MR !192를 ① 초안으로 올렸다. 지영님이 「나눌 필요 없이 한 번에」로 바꿨다. 그래서 !192 브랜치에 확인 반영과 CHECK 마이그레이션 커밋을 이어서 올린다. 카탈로그 버전은 아직 머지 전이라 1.0.2 그대로 둔다.

### D5. 선택지 「해당 없음」 — 결정(11/05, 지영, 둘 다 A)

Jira 본문 「(11/05 추가)」(FE 추가 질문 API 초안 -417, 노션 「BE 확인 필요」 22번)에서 온 것이다.

엔진은 응답 상태마다 조건을 다르게 계산한다(-270 D5, -414).

- `ANSWERED`면 조건이 NOT_MET(안 맞음)으로 계산된다.
- `NOT_APPLICABLE`이면 그 조건을 빼고 판정한다. D5는 이것을 「규칙이 가리키는 대상이 없을 때」(예: 자녀 없음 → 자녀 나이 조건)로만 쓴다.
- 선택지 「해당 없음」은 대상(나·부모)은 있는데 그 속성이 없다는 답이다. 그래서 `NOT_APPLICABLE`로 두면 「예외 없는 미성년 세대주는 신청 불가」나 「과거 계약 감점」이 빠진다.

**응답 상태**

| 방법 | 판단 |
| --- | --- |
| **A. `ANSWERED` (결정)** | 하나 고르는 칼럼은 코드 `NONE`, 여러 개 고르는 칼럼은 빈 목록. 필수·감점 규칙이 맞게 계산된다. 온보딩 7-2 「없음」과 같다 |
| B. `NOT_APPLICABLE` | Jira 초안 추천이었으나 위 문제로 쓰지 않는다 |
| C. 칼럼마다 따로 | 대상 칼럼 5개가 모두 「대상은 있고 속성이 없음」이라 A와 같아진다 |

- 하나 고르는 칼럼은 DB가 「`ANSWERED`면 값이 있다」를 검사해서 빈 값으로 저장할 수 없다. 그래서 `NONE`은 허용 코드이고 MR ②의 CHECK에도 들어간다.

**표시·exclusive 위치**

| 방법 | 판단 |
| --- | --- |
| **A. 카탈로그 기존 칸 (결정)** | 하나 고르는 칼럼은 `options`에 `NONE`(문구 「해당 없음」), 여러 개 고르는 칼럼은 `special_answers`에 `{label: 해당 없음, value: [], state: ANSWERED}`. 새 칸이 필요 없다 |
| B. `options`를 객체로 바꿔 `answerState`·`exclusive`를 붙인다 | D1에서 피한 구조 변경이다 |
| C. 질문 정의(-454)에만 둔다 | `NONE` 코드·빈 목록 규칙은 저장 규칙이라 BE 저장(-309)이 질문 정의까지 읽게 된다 |

- `exclusive`는 칸을 두지 않는다. 특수 답은 값 전체를 정하므로 다른 선택지와 같이 고를 수 없다. -454가 A22 `options[]`를 만들 때 특수 답은 `exclusive: true`, 일반 선택지는 `false`로 내린다.
- 대상 칼럼은 5개다.
  - 빈 목록: `parents_recipient_status`(Q10-2)
  - `NONE`: `rental_move_reason`·`national_merit_injury_grade`·`minor_head_exception_type`·`long_term_care_grade`
- 나머지는 앞 질문이 거르거나 선택지 안에 이미 있다(`BOTH_LIVING`·`OTHER` 등). 선택지를 비운 6개는 채울 때 같이 정한다.
- 검사를 하나 더한다: 코드 칼럼의 특수 답 값은 선택지 코드 안에 있어야 한다.

### D6. 2-4 7개를 검토 후보로 되돌리기 — 결정(11/05, 지영)

노션 「BE 확인 필요」 33번. -446 D2에서 2-4 7개를 「필요할 때 받는 정보」(`ON_DEMAND`)로 옮겼으나 되돌린다. 노션 카탈로그는 아직 「검토 후보」라 표시를 맞춘다. 이 티켓에서 `catalog_version`을 올릴 때 같이 한다.

- 대상 7개: `rent_to_income_ratio`·`dependent_siblings`·`household_income_recognized_amount`·`income_work_period`·`parents_family_status`·`is_private_rental_lessee`·`household_real_estate_value`.
- 분류만 `ON_DEMAND` → `REVIEW_CANDIDATE`로 바꾼다. 필요할 때 받는 정보는 90 → 83개가 된다.
- DB 칼럼(-281 `member_profile_extra`)은 지우지 않는다. 그래서 7개의 저장 위치·타입은 카탈로그에 남긴다.
  - 지금 검사는 「묻지 않는 칼럼인데 저장 위치가 있다」를 오류로 본다. 검토 후보는 저장 위치를 가질 수 있게 고친다.
  - BE 칼럼 명단(`ProfileCatalog`)은 저장 위치로 만들어지므로 114개 그대로다. `ColumnCatalogFileReaderTest`가 확인한다.
- 절 대응(`SECTIONS_BY_CATEGORY`)의 `ON_DEMAND`는 -446 전처럼 2-1~2-3으로 되돌린다. 2-4는 검토 후보만 쓴다.
- `parents_family_status`는 묻지 않게 되므로 이번 선택지·DB CHECK 대상에서 뺀다.
  - 대상은 19 → 18개, DB CHECK는 17 → 16개가 된다.
  - 카탈로그의 선택지 초안(8개 코드)은 지우고, 결과 문서에 남겨 다시 물을 때 쓴다.
  - 묻지 않는 칼럼에 허용 코드를 남기면 BE가 쓰지 않는 검사를 들고 있게 된다.
- `dependent_siblings`는 정수(인원 수) 그대로 둔다. 묻게 되면 숫자 하나로 묻는다(-454).

## 할 일 — 파일 단위

### MR ① 초안

- `ai/src/oinkoink_ai/catalog/models.py`: `ValueSpec.option_labels: dict[str, str] | None`.
- `ai/src/oinkoink_ai/catalog/checks.py`:
  - `option_labels` 키 = `options`(같은 순서)인지
  - 코드가 대문자 SNAKE_CASE이고 겹치지 않는지
  - 코드 칼럼의 특수 답 값이 선택지 코드 안에 있는지(D5)
- `ai/src/oinkoink_ai/catalog/column_catalog.json`:
  - 19개에 `options`·`option_labels`를 채운다. 코드는 대문자 SNAKE_CASE다.
  - (구현 중 변경 11/05) 공고문에서 구분을 찾은 12개(D6 뒤 11개)와, 등급 이름이 정해진 `long_term_care_grade`만 채운다. 구분을 정할 공고문 내용이 없는 6개는 선택지를 비운다. 코드를 지어내지 않기 위해서다. 결과 문서에 따로 남긴다.
  - (D5) 「해당 없음」: 4개 칼럼에 코드 `NONE`, `parents_recipient_status`에 빈 목록 특수 답(`ANSWERED`, `unconfirmed`에 `special_answers`).
  - (D6) 2-4 7개의 분류를 `REVIEW_CANDIDATE`로 되돌리고, `parents_family_status`의 선택지를 지운다.
- `ai/src/oinkoink_ai/catalog/checks.py`(D6): 검토 후보는 저장 위치를 가질 수 있다. `ON_DEMAND` 절은 2-1~2-3.
- `ai/src/oinkoink_ai/catalog/models.py`(D6): `Category` 주석을 되돌린다.
  - `unconfirmed`의 `value`는 그대로 둔다.
  - `catalog_version` 1.0.1 → 1.0.2(속성만 바뀜, README 규칙).
- `ai/src/oinkoink_ai/catalog/README.md`: 새 칸 설명, 선택지 규칙, 선택지를 비운 칼럼 표. 코드·문구 전체 표는 결과 문서에 둔다(JSON과 중복을 피함).
- `backend/src/main/resources/catalog/column-catalog.json`: export로 다시 만든다.
- `backend/.../member/infrastructure/catalog/ColumnCatalogFileReader.java`: `ENUM`의 `options`도 `codes`로 읽는다(D2 A).
- `backend/.../member/domain/profile/OnboardingProfile.java`: 값 하나짜리 코드도 `codes`가 있으면 검사한다.
- 테스트:
  - `ai/tests/catalog/test_column_catalog.py`: 새 검사, 선택지를 채운 칼럼과 비운 칼럼 목록
  - `ColumnCatalogFileReaderTest`: `ENUM` 선택지가 `codes`로 들어오는지
  - `OnboardingProfileTest`: 값 하나짜리 허용 밖 코드 거부
- `docs/result/ai/S15P31A303-447-code-column-options.md`: 결과 문서와 확인 목록(칼럼별 코드·문구, 선택지를 비운 칼럼 따로).

### 확인 반영(지영님 확인 뒤, 같은 MR !192에 이어서)

(11/05) 지영님이 선택지 12개와 같이 정할 4가지(`OTHER`류 둠, 유족 코드 안 더함, 상이 1~7급만, 부모 `SINGLE_PARENT` 둠)를 추천안대로 확정했다. 마이그레이션 파일은 `V202611051105__add_profile_code_checks.sql`이다.

- `column_catalog.json`: 확인된 칼럼의 `unconfirmed`에서 `value`를 빼고(특수 답도 확인되면 `special_answers`도 뺀다), 확인 결과대로 고친다. 버전은 1.0.2 그대로 두고 BE 복사본을 다시 만든다.
- `test_column_catalog.py`: 「2절은 모두 `unconfirmed: value`」 검사를 「확인된 코드 칼럼은 빠진다」로 고친다.
- CHECK 대상: 선택지가 있는 프로필 표 칼럼 12개. 비운 4개(`long_jeonse_minus_exception`·`national_merit_mpva_rank`·`non_housing_residence_type`·`vulnerable_housing_type`)와 공고 전용 2개는 걸지 않는다.
- `backend/src/main/resources/db/migration/V<yyyyMMddHHmm>__add_profile_code_checks.sql`:
  - 확인된 프로필 표 칼럼에만 허용 값 CHECK를 건다.
    - 값 하나: `CHECK (col IN (…))`
    - 목록: `CHECK (col <@ ARRAY[…]::text[])`
  - 이름은 `ck_mpe__<칼럼>_codes`·`ck_mpc__<칼럼>_codes`로 하고, `COMMENT ON`을 단다(온보딩 3개와 같은 모양).
- `MemberProfileMigrationTest`: 칼럼마다 허용 밖 코드 → 거부, 허용 코드 → 저장.
- 결과 문서 갱신.

## 검증 — 단계 → 확인 방법

- 카탈로그 → `uv run pytest tests/catalog`. 새 검사, 선택지를 채운 칼럼·비운 칼럼, 버전·BE 복사본 일치.
- ai 전체 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`.
- BE → `.\gradlew.bat build`(checkstyle·NullAway·test, Docker 필요). 읽기 코드·검사 단위 테스트와, ②에서는 마이그레이션 테스트(Testcontainers)를 확인한다.
- 선택지 → 결과 문서의 칼럼별 코드·문구를 지영님이 확인한다. 선택지를 비운 칼럼은 이유와 함께 따로 남는지 본다.
- 근거 칸 → 카탈로그·BE 복사본에 근거 칸이 없는지 본다(D3).
- 2-4 되돌리기(D6) → 카탈로그 테스트(검토 후보 7개 저장 위치, 필요할 때 받는 정보 83개)와 BE `ColumnCatalogFileReaderTest`(명단 114개·표별 개수 그대로).

## 하지 않을 것

- 추가 질문 저장 API·화면(-309). 이번에는 BE가 선택지를 읽고 검사하는 연결까지만 한다.
- 추출 지시를 새 코드로 바꾸기(-415), 엔진 계산(-416).
- 온보딩 3개의 문구·코드 변경.
- 확인 없이 DB CHECK 걸기.

## 열린 질문

1. (해결 11/05) 선택지 확인은 지영님이 직접 한다.
2. (해결 11/05) 근거는 카탈로그에 저장하지 않고, 공고를 열 때 그 공고 규칙의 근거 조항으로 보여 준다(D3).
3. (해결 11/05) D1·D2·D4 모두 A.
4. (해결 11/05) 선택지 「해당 없음」의 응답 상태와 표시 위치. D5 참고.
