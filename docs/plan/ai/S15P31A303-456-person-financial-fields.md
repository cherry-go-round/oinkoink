# S15P31A303-456 — 부모·배우자·세대원 사람별 소득·자산·자동차·주택 칸 추가

> **기준:** 이 계획은 아직 머지되지 않은 -416(`feat/S15P31A303-416-derived-columns`)과 -454(MR !221, `feat/S15P31A303-454-question-catalog`)를 develop(`ea9d4c9`) 위에 merge한 상태를 바탕으로 썼다. 두 브랜치가 리뷰에서 바뀌면 계획을 다시 본다.
>
> **11/05 구현 중:** 두 브랜치가 develop에 머지됐다(`f4460ef`). -454는 rebase로 커밋 id만 바뀌었고 내용은 README 절 순서뿐이라 계획에 영향이 없다. 이 브랜치는 `origin/develop`(`f4460ef`)에서 다시 시작했다.

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-456
- 브랜치: `feat/S15P31A303-456-person-financial-fields`(develop `f4460ef`에서, push 안 함)
- 주 파트: ai(카탈로그·판정 엔진). 영향: backend(마이그레이션·세대원 행 읽기), 명세(`docs/api/notice-analysis-api.md`)
- 완료 기준:
  - [ ] 사람별 소득·자산·자동차·주택 칸이 카탈로그 파일과 DB에 있다. BE 복사본 동기 테스트와 마이그레이션 테스트가 통과한다
  - [ ] 그 칸이 세대범위 합계에 쓰인다(11/05 추가: 「-416 재료 없음 목록에서 빠진다」를 이렇게 본다)
  - [ ] 리뷰와 develop Merge(사람이 한다)

## 왜 필요한가

추가 질문 Q22(부모·배우자·세대원의 소득·자산·자동차·주택)는 -454에서 질문 14개로 들어갔지만 답을 저장할 칸이 없어서 `pending: S15P31A303-456`으로 막혀 있다. 판정 엔진은 이미 세대원 행의 `monthly_income`·`total_assets`·`car_value`·`owns_house`와 배우자 `spouse_*` 칸을 세대범위로 합칠 준비가 되어 있다(`judgment/context.py`·`operands.py`). 칸이 없으니 BE가 값을 보낼 수 없고, 부모·세대 소득·자산이 자격 요건인 공고는 늘 「정보 필요」로 남는다.

## 지금 상태 (읽은 것)

| 무엇 | 지금 | 이 티켓에서 |
| --- | --- | --- |
| 세대원 행 `member_household_person` | 생년월일·같은 등본·자녀 전용 칸만 있다. 온보딩 인원만큼 MEMBER 행(`origin: ONBOARDING`)이 생기고, 따로 사는 가족은 `MANUAL`(-455, ADR 0012) | 소득·자산·자동차·주택 칸을 더한다 |
| 배우자 | 본인 표 `spouse_monthly_income`(온보딩)·`spouse_owns_house`(2-1). 자산·자동차 칸 없음 | `spouse_total_assets`·`spouse_car_value`를 더한다 |
| 엔진 | 세대원 칸 이름 `monthly_income` 등을 행 facts에서 읽고, 같은 등본 행·배우자의 주택은 5-2 답으로 채운다(-460). 합계 계산 칼럼 8개는 계산하지 않고 세대범위로 합친다(-416) | 같은 등본 묶음 값을 읽는다(D1) |
| 카탈로그 1.1.0 | Q22 14개가 `field_keys: []`, `pending`. 제목은 「같이 사는 부모님의 … 두 분이면 합쳐서」(묶음), `separate_title`은 한 사람 | `field_keys`를 채우고 `pending`을 지운다 |
| FE -201·명세 초안 | 같은 등본 부모는 몇 분이든 한 건(`Q22-1:parents-together`), 같은 등본 세대원(부모 제외)도 한 건(`Q22-8:members-together`), 따로 사는 가족만 한 분씩. 「ID와 저장 위치는 -456에서 확정」. FE 목업(`mockCatalog.ts`)이 이미 이 모양 | 확정한다 |

## 결정할 것

> **11/05 확정:** 지영님이 「추천안대로 확정」했다. D1 B, D2 같은 등본 여부, D3 묶음 질문, D4 회원 한 칸, 작은 결정은 기본값이다.

용어: **묶음 값**은 같은 등본 부모 여러 분의 소득을 「합쳐서 한 번」 받은 값이다. **세대범위**는 공고가 「이 항목은 누구까지 합친다」고 정한 사람 범위다(추출 결과 `household_scope`). **가상 사람**은 엔진 안에서만 쓰는 사람 하나로, DB 행이 아니다.

### D1. 같은 등본 부모·세대원의 값을 어디에 두나 (명세 「BE 확인 필요」 5번)

| 방식 | 장점 | 단점 |
| --- | --- | --- |
| A. 사람별만. 같은 등본 부모도 행마다 따로 묻는다(`Q22-1:{memberId}`) | 엔진을 고치지 않는다. 나이 등으로 세대원 일부만 넣는 공고도 정확하다 | 부모 두 분이면 질문이 두 배다. 사용자가 부모 소득을 나눠 알기 어렵다. FE 목업·명세·카탈로그 제목을 사람별로 다시 고친다 |
| **B. 묶음 값은 본인 표 칼럼, 따로 사는 가족은 행 칼럼(추천)** | FE·명세 초안과 카탈로그 제목 그대로다. 질문이 적다. 공고도 대개 「부모 합산」으로 본다 | 엔진에 「묶음 가상 사람」 처리를 더한다. 세대범위가 같은 등본 부모 중 일부만 넣으면 나눌 수 없어 확인 필요다 |
| C. 묶음 값을 「부모 1」 행에 넣고 나머지 행은 비움 | 엔진을 고치지 않는다 | 행의 값이 그 사람 값이 아니게 된다. 일부만 넣는 공고에서 틀린 결과를 조용히 낸다(잘못된 지원 가능 위험) |

**추천: B.** FE가 이미 묶음 모양으로 화면을 만들었고, 질문 문구도 그렇게 확정됐다(-454). 엔진 변경은 세대범위를 고르는 한 곳(`household.py`)에 모인다. 일부만 넣는 공고는 틀린 값을 내지 않고 확인 필요로 남긴다. 저장소 표본 3건(`happy-housing`·`jeju-youth-purchase`)의 세대범위 구성원 조건은 같은 등본·생존·이혼뿐이라, 같은 등본 사람을 나이로 가르는 경우가 없다. 전체 공고 확인은 「검증」 1번에서 한다(결과가 다르면 A로 바꿀지 다시 묻는다).

B의 모양:

- 행 칼럼(`member_household_person`, MEMBER 행만): `monthly_income`·`total_assets`·`car_value`·`owns_house`. 따로 사는 가족(같은 등본 「아니요」)이 쓴다.
- 묶음 칼럼(`member_profile_extra`, 회원 한 칸):
  - 같은 등본 부모: `co_registered_parents_monthly_income`·`co_registered_parents_total_assets`·`co_registered_parents_car_value`·`co_registered_parents_owns_house`
  - 같은 등본 세대원(부모 제외): `co_registered_members_monthly_income`·`co_registered_members_total_assets`·`co_registered_members_car_value`·`co_registered_members_owns_house`
- 배우자(`member_profile_extra`): `spouse_total_assets`·`spouse_car_value`
- 질문 ID: 묶음은 `{코드}:parents-together`·`{코드}:members-together`, 사람별은 `{코드}:{person_id}`(명세 초안 그대로).
- 엔진: 세대범위를 고를 때, 같은 등본 행(관계 PARENT / 그 밖의 세대원)을 묶음 가상 사람 하나(`member_id`가 `parents-together`·`members-together`)로 바꾼다.
  - 묶음의 같은 등본 행이 **모두** 범위에 들면 가상 사람 하나로 합계·한정자를 계산한다. 가상 사람의 칸은 묶음 칼럼이고, 주택은 5-2 답으로 채우는 규칙(-460)을 그대로 쓴다.
  - **일부만** 들면 묶음 값을 나눌 수 없으므로 「포함 여부 모름」(확인 필요)이다.
  - 묶음 값이 비면 빠진 칸은 묶음 칼럼 이름(`co_registered_parents_monthly_income`) 하나로 나온다. 배우자가 `spouse_*` 본인 칸으로 나오는 것(-414 D3)과 같은 방식이다. 물을 칸은 `FIELD`이고, A22(-309)는 카탈로그 `together.field_keys`로 `Q22-1:parents-together`를 찾는다. (구현 중 바꿈: 처음 계획은 `parents-together.monthly_income` 꼴 `MEMBER_FIELD`였다. 본인 표 칼럼이라 본인 칸 이름이 맞다.)
  - 한정자(「세대원 전원 무주택」 등)에서 주택은 「묶음 중 가진 분 있음」이라 그대로 쓴다. 금액은 여러 사람의 합이라 한 사람 값이 아니므로, 묶음이 두 분 이상이면 0·해당 없음이 아닐 때 판정 불가다.
  - 행에 직접 값·상태가 있으면 행 값이 먼저다(옛 요청·시험 요청 호환).
  - 인원·생년월일·같은 등본 같은 사람 칸은 지금처럼 행마다 읽는다(가상 사람은 소득·자산·자동차·주택만 맡는다).

### D2. 「같은 등본 묶음」을 무엇으로 가르나

| 방식 | 장점 | 단점 |
| --- | --- | --- |
| **같은 등본 여부 `is_resident_together = true`(추천)** | 엔진이 받는 값이라 판정 요청 계약을 바꾸지 않는다. -460의 주택 채우기와 같은 기준이다 | FE 목업은 출처(ONBOARDING/MANUAL)로 가른다. A24로 더한 가족을 「같은 등본 예」로 저장하면 묶음에 든다 |
| 출처 `origin = ONBOARDING` | FE 목업과 같다 | 엔진은 출처를 모른다. 판정 요청 `members[]`에 칸을 더해야 한다(계약 변경) |

**추천: 같은 등본 여부.** 온보딩 행은 같은 등본이 늘 「예」라서 보통은 두 방식이 같다. 다른 경우는 A24로 같은 등본 가족을 더했을 때뿐이고, 그 사람도 등본상 같은 세대라 묶음에 드는 쪽이 공고 뜻과 맞다. FE는 BE가 내려 주는 `subjects[]`를 그대로 쓰므로 화면을 바꾸지 않는다(목업 설명만 맞춘다).

### D3. 같은 등본 세대원(부모 제외)의 주택 Q22-11

| 방식 | 장점 | 단점 |
| --- | --- | --- |
| **5-2 「예」일 때 묶음 질문으로 묻는다(`Q22-11:members-together`)(추천)** | Jira 11/05 결정(「같은 등본 세대원은 5-2가 「예」일 때만 묻는다」)과 맞다. 부모 묶음 Q22-4와 같은 모양이다 | FE 초안(「이 묶음에는 Q22-11이 없다」)과 다르다. 묶음용 제목이 필요하다 |
| 묻지 않는다. 5-2 「예」면 정보 필요(FE 초안) | 질문이 하나 적다 | 5-2 「예」인 사람은 같은 등본 세대원 무주택 조건을 끝내 판정하지 못한다 |

**추천: 묶음 질문으로 묻는다.** 5-2 「아니요」면 엔진이 없음으로 채워 묻지 않고(-460), 「예」일 때만 누가 가졌는지 묻는다. 묶음 제목은 Q22-4를 따라 「같이 사는 다른 세대원 중 주택을 가진 분이 있나요?」로 두고, 지금 제목(`{세대원} 명의의 주택이 있나요?`)은 따로 사는 가족용 `separate_title`로 옮긴다. 5-2 조건은 카탈로그 칸 설명(`note`)에 적는다(Jira 요구).

### D4. Q22-12 「부양하는 직계존속과 그 배우자 명의의 주택」 (명세 「BE 확인 필요」 32번)

| 방식 | 장점 | 단점 |
| --- | --- | --- |
| **회원 한 칸 `supported_ascendant_owns_house`(추천)** | 질문 하나 = 칸 하나라 단순하다. 직계존속의 배우자가 등본에 없어도 받을 수 있다(노부모부양 특별공급은 피부양자의 배우자도 무주택이어야 한다) | 사람별 주택(Q22-4·Q22-11)과 일부 겹친다. 추출이 이 칸을 쓰게 하는 일은 -415다 |
| 사람별로 받는다(Q22-4·Q22-11을 다시 쓰고 Q22-12를 뺀다) | 칸이 늘지 않는다 | 등본에 없는 직계존속의 배우자를 받을 행이 없다. 「부양하는」 직계존속이 누구인지 정하지 못한다 |

**추천: 회원 한 칸.** `member_profile_extra`의 BOOL, 대상은 질문과 같은 HOUSEHOLD_MEMBER(-454 결정)다. 계산 칼럼 `senior_parent_homeless_status`(재료 없음, -416)의 재료로 쓸 수 있지만 그 식을 넣는 일은 이 티켓에서 하지 않는다(「하지 않을 것」).

### 작은 결정 (기본값으로 진행, 다르게 원하면 말해 주세요)

- **금액 입력일:** 새 금액 칸(사람별·묶음·배우자)에 온보딩 금액 칸처럼 입력일 `{칸}_as_of`를 둔다(카탈로그 `as_of_date: true`). 지금 판정에 쓰지는 않지만 칸 모양을 온보딩과 같게 둔다.
- **자동차 선행 Q22-3p·Q22-7p·Q22-10p:** 칼럼 없는 선행이라 저장하지 않는다(-454). 「아니요」면 서버가 자동차가액을 해당 없음으로 저장하고, 엔진 합계는 해당 없음인 사람을 뺀다(지금 규칙, 0과 같다).
- **카탈로그 버전:** 칼럼 추가라 1.1.0 → **1.2.0**. **엔진 버전:** 세대범위 계산이 바뀌므로 0.6.2 → **0.6.3**(BE 설정 `oinkoink.judgment.engine-version`도).
- **자녀 행:** 새 칸은 MEMBER 행만 쓴다(CHECK). 태아 값은 지금처럼 엔진이 채운다(-416).

## 할 일 — 파일 단위

### 카탈로그 (ai)

- `ai/src/oinkoink_ai/catalog/column_catalog.json`: `catalog_version` 1.2.0.
  - 칼럼 추가(ON_DEMAND, 2-1, `unconfirmed: ["value"]`):
    - 사람별: `household_members[].monthly_income`·`[].total_assets`·`[].car_value`(LONG 원, `as_of_date`)·`[].owns_house`(BOOL). `storage: {table: member_household_person, column: …, person_type: MEMBER}`
    - 묶음 8개, 배우자 2개(`spouse_total_assets`·`spouse_car_value`), `supported_ascendant_owns_house`. `storage: {table: member_profile_extra, column: …}`
  - 주택 칸 `note`에 5-2 조건(같은 등본은 5-2 「예」일 때만 묻고 「아니요」면 엔진이 없음으로 채움, 따로 사는 가족은 늘 물음). `spouse_owns_house`의 지금 노출 조건과 같은 뜻이다.
  - Q22 14개: `field_keys`를 채우고 `pending`·`pending_field`를 지운다(단위·빠른 값은 칼럼과 `fields[]`로). 묶음 칼럼을 가리키는 새 속성(아래 `together`)을 둔다. Q22-11 묶음 제목(D3).
- `ai/src/oinkoink_ai/catalog/models.py`: 질문에 `together`(같은 등본 묶음의 `subject_id`·`field_keys`)를 더한다. `field_keys`는 따로 사는 가족(행 칼럼), `together.field_keys`는 묶음(본인 표 칼럼)이다. 배우자 질문은 `together` 없이 `field_keys`만.
- `ai/src/oinkoink_ai/catalog/checks.py`: `household_members[]` 칼럼은 PARENT·HOUSEHOLD_MEMBER 질문 모두 가리킬 수 있게 대상 검사를 고친다. `together` 칼럼의 존재·타입·입력 형식 검사, `together`가 PARENT·HOUSEHOLD_MEMBER 질문에만 있는지.
- `ai/src/oinkoink_ai/catalog/README.md`: 추가 질문 절(개수 「칼럼 대기 Q22 14」 → 0, 묶음·사람별 규칙), 「세대원 17」 표의 `monthly_income`·`total_asset`·`car_value`·`owns_house` 행, 버전 이력 1.2.0.
- `backend/src/main/resources/catalog/column-catalog.json`: `uv run python -m oinkoink_ai.catalog.export`로 다시 만든다.
- `ai/tests/catalog/test_questions.py`·`test_column_catalog.py`: `pending` 없음, Q22 칼럼 대응, `together` 검사가 잘못된 칼럼을 잡는지, 버전 기대값.

### 판정 엔진 (ai)

- `ai/src/oinkoink_ai/judgment/household.py`: `list_scope_members`에서 같은 등본 행을 묶음 가상 사람으로 바꾼다(D1·D2). 모두 들면 하나, 일부만 들면 「포함 여부 모름」.
- `ai/src/oinkoink_ai/judgment/context.py`: 묶음 가상 사람 만들기(본인 facts의 `co_registered_parents_*`·`co_registered_members_*`를 세대원 칸 이름으로 읽음, 주택은 5-2 채우기 규칙). 칸 이름표는 `parents-together.monthly_income` 꼴.
- `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml`: 엔진 0.6.3.
- `ai/tests/judgment/`(새 시험 또는 `test_household.py`): 부모 둘 같은 등본 + 묶음 값 → 합계에 한 번, 묶음 값 비면 `parents-together.*` 물을 칸, 따로 사는 부모는 행 값, 세대범위가 부모 일부만 넣으면 확인 필요, 5-2 「아니요」면 묶음 주택 없음, 배우자 자산·자동차가 합계에 듦. 판정 정답 10건·평가셋은 물을 칸 차이를 먼저 보고 늘어난 칸이 이 변경 때문인 것만 고친다(-416 방식).

### BE (backend)

- `backend/src/main/resources/db/migration/V<시각>__add_person_financial_fields.sql`(새로):
  - `member_household_person`: 4칸 + `_state`(기본 `NOT_ANSWERED`) + 금액 `_as_of`. 값-상태 일치 CHECK, 금액 0 이상 CHECK, 입력일 CHECK, MEMBER 행만 값이 있는 CHECK. `COMMENT ON`.
  - `member_profile_extra`: 배우자 2칸·묶음 8칸·`supported_ascendant_owns_house` + `_state`·`_as_of`. 같은 CHECK·`COMMENT ON`.
- `backend/src/main/java/com/oinkoink/domain/member/infrastructure/persistence/MemberProfileRepository.java`: `PERSON_COLUMNS`에 4칸(LONG 읽기 추가). 세대원 행 값이 판정 요청 `members[].facts`로 그대로 간다(`MemberProfileSnapshotReader`는 고칠 것 없음, 확인만).
- `ProfileCatalog`: 본인 표 새 칼럼은 복사본으로 자동으로 읽는다. 시험으로 확인한다.
- 시험: `MemberProfileMigrationTest`(새 칼럼·CHECK), `ColumnCatalogFileReaderTest`, `MemberProfileSnapshotReaderTest`(세대원 행 소득 → `members[].facts.monthly_income`), `HouseholdIntegrationTest`(인원을 줄이면 지운 행의 답도 사라짐, 지금 동작 확인).

### 문서

- `docs/api/notice-analysis-api.md`: 「질문 = 사람마다 한 건」 절의 묶음 규칙 확정(D1~D3), 「BE 확인 필요」 5·32번 지우기, 세대원 카드 절 「사람별 주택 … 저장 칸은 아직 없다(확인 5번)」 고치기, 11/05 변경 이력 줄.
- 결과 문서 `docs/result/ai/S15P31A303-456-person-financial-fields.md`.
- 노션 카탈로그 문서·명세 원본은 지영님이 고친다(결과 문서에 고칠 곳을 적는다).

## 명세 재점검

Drive 사본 「FE-BE API 명세서(11/02)」(`1KgGx5qF…`)과 저장소 사본(`docs/api/notice-analysis-api.md`)을 대조했다.

| 항목 | Drive 사본 | 저장소 사본 | 이 계획 |
| --- | --- | --- | --- |
| A22 예시 질문 ID | `Q22-1:member-1`, 제목 「부모 1의 …」 | `Q22-1:parents-together`, 「같이 사는 부모님의 …」 | 저장소 사본(묶음)을 따른다. Drive 사본은 FE -201 반영 전이라 노션 갱신이 필요하다 |
| 「BE 확인 필요」 5번 | 사람별 칸만 | 묶음 값의 저장 위치·ID, 나이로 가르는 공고 확인까지 | D1·D2·검증 1번 |
| 32번 Q22-12 | 사람별 / 회원 한 칸 | 같음 | D4 |
| 세대원 카드 `relation` | PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD·OTHER | 같음 | 묶음 「세대원(부모 제외)」은 PARENT가 아닌 같은 등본 행 |
| A23 `subjectId` | `member-1` | `parents-together` | 묶음은 `parents-together`·`members-together`, 사람별은 `person_id` 문자열 |
| A26 세대원 삭제 | 그 사람의 답을 지운다 | 같음 | 행 칸이라 행과 함께 지워진다. 묶음 값은 회원 한 칸이라 남는다(같은 등본 행은 A26으로 지우지 못함) |
| A22·A23 모양 | — | 「모양은 그대로」 | 바꾸지 않는다. 구현은 -309 |

명세에서 이 티켓이 바꾸는 API 모양은 없다. 질문 ID 규칙과 저장 위치만 확정한다.

## 검증 — 단계 → 확인 방법

1. 전체 공고의 세대원 나누기 확인(D1 전제) → 개발 DB의 추출 결과에서 `household_scope.members[].condition` 중 PARENT·HOUSEHOLD_MEMBER에 같은 등본·생존·이혼 말고 다른 조건(나이 등)이 있는지 읽기 전용으로 센다. 있으면 그 공고 목록을 보여 주고 D1을 다시 묻는다.
2. 카탈로그 → `ai/`: `uv run pytest tests/catalog`, `uv run python -m oinkoink_ai.catalog.export` 뒤 복사본 동기 시험 통과.
3. 엔진 → `ai/`: `uv run pytest`(전체), `uv run ruff check .`, `uv run ruff format --check .`. 판정 정답 10건·평가셋의 물을 칸 차이를 스크립트로 먼저 본다.
4. BE → `backend/`: `./gradlew build`(마이그레이션·`MemberProfileMigrationTest`·`ColumnCatalogFileReaderTest`·`MemberProfileSnapshotReaderTest` 포함).
5. 시작 전·커밋 전 `git fetch origin` 뒤 -416·-454 브랜치가 바뀌었는지 본다. 바뀌었으면 다시 merge하고 계획 영향을 알린다.

## 하지 않을 것

- 합계 계산 칼럼 계산(-416에서 세대범위로 합치기로 함), `senior_parent_homeless_status` 등 재료 없는 계산 칼럼의 식.
- 추가 질문 A22·A23 구현과 답 저장(-309). 묶음 질문 ID 조립, 선행 「아니요」 때 뒤 칸 상태 저장도 -309.
- 세대원 행 만들기·A24~A27(-455), 질문 정의 자체(-454). FE 화면 변경(-201, FE 담당).
- 추출 지시가 새 칸을 쓰게 하는 일(-415).
- push·MR(별도 허락).

## 열린 질문

1. D1~D4를 추천안(B·같은 등본 여부·Q22-11 묶음 질문·회원 한 칸)으로 정해도 될까요?
2. 검증 1번(전체 공고 세대원 나누기 확인)을 개발 DB에서 읽기 전용 조회로 해도 될까요? 접근이 어려우면 재현님께 추출 결과 집계를 부탁할지 정해 주세요.
3. 작은 결정(금액 입력일 칸, 버전 1.2.0·0.6.3)을 기본값대로 가도 될까요?
