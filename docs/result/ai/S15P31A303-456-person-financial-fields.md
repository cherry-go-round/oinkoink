# S15P31A303-456 — 부모·배우자·세대원 사람별 소득·자산·자동차·주택 칸 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-456
- 브랜치: `feat/S15P31A303-456-person-financial-fields`(develop `f4460ef`에서 시작)
- 계획서: [S15P31A303-456-person-financial-fields.md](../../plan/ai/S15P31A303-456-person-financial-fields.md)(11/05 「추천안대로 확정」: D1 B, D2 같은 등본 여부, D3 묶음 질문, D4 회원 한 칸)
- 한 줄 요약: 추가 질문 Q22의 답을 저장할 칼럼 15개를 카탈로그 1.2.0과 DB에 더했다. 판정 엔진(0.6.3)은 같은 등본 부모·세대원의 합친 값을 「묶음 한 사람」으로 읽어서 세대범위 합계에 한 번만 더한다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 1.2.0. 칼럼 15개(아래 표). Q22 14개의 `field_keys`·`together`를 채우고 `pending`을 지움. Q22-11 제목을 묶음 문장으로 바꿈 |
| `ai/src/oinkoink_ai/catalog/models.py` | 질문 속성 `together`(`QuestionTogether`: `subject_id`·`field_keys`) |
| `ai/src/oinkoink_ai/catalog/checks.py` | `household_members[]` 세대원 행 칸의 저장 위치 검사, 그 칸을 부모·세대원 질문이 묻는지 검사, 묶음 칼럼 검사(존재·본인 표·대상·형식), 묶음 칼럼도 「질문 있음」으로 셈 |
| `ai/src/oinkoink_ai/catalog/README.md` | 추가 질문 절(묶음·사람별 규칙), 「세대원 17」 표, 버전 이력 1.2.0 |
| `backend/src/main/resources/catalog/column-catalog.json` | `export`로 다시 만든 BE 복사본 |
| `ai/src/oinkoink_ai/judgment/context.py` | 같은 등본 행의 묶음 사람(`Subject.together`), 묶음 값 읽기 규칙 |
| `ai/src/oinkoink_ai/judgment/household.py` | 세대범위가 묶음 행 중 일부만 넣으면 표시(`together_partial`) |
| `ai/src/oinkoink_ai/judgment/operands.py` | 합계(`agg`)에서 묶음 값은 묶음마다 한 번 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 0.6.2 → 0.6.3 |
| `backend/src/main/resources/db/migration/V202611052100__add_person_financial_fields.sql`(새로) | 세대원 행 4칸, `member_profile_extra` 11칸, 값-상태·0 이상·입력일·세대원 행만 CHECK, `COMMENT ON` |
| `backend/.../persistence/MemberProfileRepository.java` | 세대원 행 읽기(`PERSON_COLUMNS`)에 4칸, 금액 읽기와 입력일 |
| 시험 | AI `test_questions.py`·`test_column_catalog.py`·`test_evaluate.py`·`test_household_scope.py`, BE `MemberProfileMigrationTest`·`ColumnCatalogFileReaderTest`·`MemberProfileSnapshotReaderTest` |
| `docs/api/notice-analysis-api.md` | 「질문 = 사람마다 한 건」 확정, A22·A23 예시 `fieldKey`, 세대원 카드 절, 「구현 전 맞출 것」 5·32번 삭제, 11/05 변경 이력 |

새 칼럼:

| 칼럼 | 저장 | 대상 | 질문 |
| --- | --- | --- | --- |
| `household_members[].monthly_income`·`total_assets`·`car_value`(금액, 입력일)·`owns_house` | `member_household_person`(MEMBER 행) | 세대원 | 따로 사는 가족 한 분씩: Q22-1~4, Q22-8~11 |
| `co_registered_parents_monthly_income`·`_total_assets`·`_car_value`·`_owns_house` | `member_profile_extra` | 부모 | 같은 등본 부모 묶음: Q22-1~4 `together` |
| `co_registered_members_monthly_income`·`_total_assets`·`_car_value`·`_owns_house` | `member_profile_extra` | 세대원 | 같은 등본 세대원(부모 제외) 묶음: Q22-8~11 `together` |
| `spouse_total_assets`·`spouse_car_value` | `member_profile_extra` | 배우자 | Q22-6·Q22-7 |
| `supported_ascendant_owns_house` | `member_profile_extra` | 세대원 | Q22-12 |

## 3. 코드

### 카탈로그: 한 질문에 저장 칸 두 벌

Q22-1 「부모 월소득」은 같은 등본 부모에게는 「같이 사는 부모님」 한 번, 따로 사는 부모에게는 한 분씩 묻는다. 같은 질문이 대상에 따라 다른 칸에 저장되므로 `field_keys`(세대원 행)와 `together.field_keys`(본인 표 묶음)를 같이 둔다. A22(-309)는 묶음이면 `together.field_keys`, 따로 사는 가족이면 `field_keys`를 `fieldKey`로 내린다. 칸 속성(단위·「소득 없음」 빠른 값)은 `fields` 하나를 같이 쓴다.

- 세대원 행 칸의 칼럼 `subject`는 HOUSEHOLD_MEMBER이고, 따로 사는 부모 질문(PARENT)도 같은 칸을 쓴다. 그래서 대상 검사는 「세대원 행 칸은 부모·세대원 질문」으로 바꿨다. 묶음 칼럼은 `subject`를 질문 대상과 같게 했다(부모 묶음 PARENT).
- 주택 묶음 칼럼은 노출 조건에 「5-2 = 예」를 넣었다(배우자 `spouse_owns_house`와 같음). 세대원 행 `owns_house`는 사람마다 조건이 달라(같은 등본 여부) 조건식으로 적지 못하므로 `note`에 적었다(Jira 요구).

### 엔진: 묶음 한 사람

판정 요청은 지금처럼 본인 facts(묶음 칼럼 포함)와 세대원 행 `members[]`다. 계약은 바꾸지 않았다.

- 같은 등본 「예」인 PARENT 행은 부모 묶음, GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD 행은 세대원 묶음에 든다(D2). OTHER는 인원을 묻지 않아 묶지 않는다.
- 묶음에 든 행이 소득·자산·자동차·주택을 읽으면, 행에 답이 없을 때 묶음 칼럼을 읽는다. 행에 값·상태가 있으면 행이 먼저다(옛 요청·시험 요청 호환. 판정 정답 10건은 고치지 않고 통과한다).
- 합계: 묶음 값은 묶음마다 한 번만 더한다. 부모 둘이 같은 등본이면 `co_registered_parents_monthly_income` 하나다.
- 세대범위가 묶음 행 중 일부만 넣으면(예: 나이 조건) 묶음 값을 나눌 수 없어 판정 불가(확인 필요)다. 다만 값이 「모두 없음」(0원·주택 없음·해당 없음)이면 일부에게도 맞으므로 그대로 쓴다.
- 한정자(「세대원 전원 무주택」): 주택은 「묶음 중 가진 분 있음」이라 전원·하나라도에 그대로 맞다. 금액은 여러 사람의 합이라 한 사람 값이 아니므로, 묶음이 두 분 이상이고 0이 아니면 판정 불가다.
- 빠진 칸은 묶음 칼럼 이름 하나(`co_registered_parents_monthly_income`)로 나온다. 배우자가 `spouse_*` 본인 칸으로 나오는 것과 같다(계획서의 `parents-together.monthly_income` 꼴에서 바꿈, 계획서에 적음). 주택은 5-2 「아니요」면 없음, 「예」면 묶음 칸을 묻는다(-460 채우기를 묶음에 그대로 씀).
- 엔진 버전을 올렸다. 같은 등본 행의 빠진 칸 이름이 바뀌어(`1.owns_house` → `co_registered_parents_owns_house`) 같은 요청의 물을 칸이 달라지기 때문이다.

### BE

- 마이그레이션은 칼럼만 더한다. 상태 칼럼은 기본 `NOT_ANSWERED`라 기존 행은 그대로이고 입력 버전도 올리지 않는다.
- `ck_mhp__member_only`: 자녀 행에는 소득·자산·자동차·주택을 저장하지 못한다(태아 값은 엔진이 채운다, -416).
- 본인 표 11칸은 `ProfileCatalog`가 카탈로그 복사본으로 자동으로 읽는다. 세대원 행 4칸은 `PERSON_COLUMNS`에 더했다. 판정 요청 변환(`MemberProfileSnapshotReader`)은 고칠 것이 없었다(칸 이름 그대로 facts로 감).
- 답 저장(A23)·질문 조립(A22)은 -309다. 이 티켓은 칸과 읽기까지다.

### 함수 네이밍

`reads_together`, `read_together_total`, `_read_together_person`, `_build_together_subject`, `_find_together_group`, `_mark_partial_together`, `_read_scope_values`, `_list_together_problems`, `_list_question_keys`는 [함수 네이밍](../../conventions/ai/function-naming.md)을 따랐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`: `uv run pytest -q` | 성공. 1236 통과, 38 건너뜀(모두 `TEST_DATABASE_URL`이 필요한 DB 시험) |
| `ai/`: `uv run ruff check .`, `uv run ruff format --check .` | 성공 |
| `ai/`: `uv run python -m oinkoink_ai.catalog.export` 뒤 `test_backend_copy_matches_source` | 성공(복사본 동기) |
| `backend/`: `./gradlew build` | 성공. 시험 999개 실패 0(Testcontainers PostgreSQL에서 새 마이그레이션, `MemberProfileMigrationTest`·`ColumnCatalogFileReaderTest`·`MemberProfileSnapshotReaderTest`). 첫 실행은 checkstyle 줄 길이 2건으로 실패해 고친 뒤 다시 돌렸다 |

새 시험이 보는 것:

- 카탈로그: Q22 칼럼·묶음 대응, `pending` 없음, 묶음 칼럼 대상·형식이 틀리면 잡는지, 배우자 질문에 세대원 행 칸을 넣으면 잡는지, 개수(215개, 2-1 40개, extra 47·세대원 행 12).
- 엔진(`test_evaluate.py`): 같은 등본 부모 둘 + 묶음 값은 한 번 더함, 묶음 값이 비면 묶음 칸 하나만 물음, 따로 사는 부모 행 값 + 묶음 값, 세대범위가 일부만 넣으면 확인 필요(0원이면 그대로), 묶음 주택 4가지(5-2 아니요·예+빔·예+있음·예+없음), 한정자의 금액(두 분이면 판정 불가, 한 분이면 그 값), 행 값이 먼저.
- BE: 새 칼럼이 카탈로그와 표에 모두 있음, 자녀 행 금지·값-상태·음수·입력일 CHECK, 따로 사는 가족 행의 소득·모름·해당 없음·주택이 판정 요청 `members[]`로 감.

- 생략·실행 불가 항목과 이유:
  - **계획서 검증 1번(전체 공고에서 같은 등본 사람을 나이 등으로 가르는 조건 세기):** 하지 못했다. 저장소 표본 3건에는 그런 조건이 없다(같은 등본·생존·이혼뿐). 전체 공고의 추출 결과는 개발 DB에 있는데, 열린 질문 2번(조회 방법)의 답을 받지 못했다. 엔진은 그런 공고를 틀리게 내지 않고 확인 필요로 둔다.
  - **평가 스크립트(`ai/eval`) 전후 비교:** 저장된 추출 결과(`shim/`, 저장소 밖)가 이 컴퓨터에 없어 돌리지 못했다. 판정 정답 10건(`tests/judgment/test_cases.py`)은 고치지 않고 그대로 통과했다. 평가셋 77건은 `pytest`에서 모양 시험만 돈다.
  - **DB 시험(AI 쪽 38건):** 로컬 `TEST_DATABASE_URL`이 없어 건너뛰었다. BE 마이그레이션은 Testcontainers로 BE 빌드에서 본다.
  - **개발 서버:** 배포 전이라 보지 않았다.
- 최신 기준 브랜치 반영 여부: 구현 중 -416·-454가 develop에 머지돼, `origin/develop`(`f4460ef`)에서 브랜치를 다시 만들고 작업을 옮겼다(로컬 merge 커밋 두 개만 버림, push한 것 없음). 그 위에서 위 검사를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」. 「그 칸이 세대범위 합계에 쓰인다」는 엔진 시험으로 확인했지만, 실제 공고 추출로는 -309(답 저장)와 -415(추출 지시) 뒤에 본다.
- 남은 작업·위험:
  - **-309(A22·A23):** 묶음이면 `{코드}:parents-together`·`members-together`와 `together.field_keys`, 따로 사는 가족이면 `{코드}:{person_id}`와 `field_keys`. 엔진 물을 칸 `co_registered_*`(FIELD)는 `together.field_keys`로 질문을 찾고, `{person_id}.monthly_income`(MEMBER_FIELD)은 `field_keys`로 찾는다. 선행 Q22-3p·7p·10p 「아니요」면 뒤 칸을 해당 없음으로 저장한다. 같은 등본 묶음 질문은 묶음에 든 행이 있을 때만 낸다.
  - **-415(추출 지시):** `supported_ascendant_owns_house`(노부모부양 특별공급 「직계존속과 그 배우자 무주택」)를 쓰게 한다. 계산 칼럼 `senior_parent_homeless_status`의 재료로 쓸지도 정한다(-416 재료 없음 목록).
  - **나이 등으로 가르는 공고:** 그런 공고가 많으면 묶음 대신 사람별(A안)을 다시 생각한다. 개발 DB에서 세어 보는 일이 남았다.
  - **FE(은진님, -201):** 목업은 출처(ONBOARDING/MANUAL)로 묶음을 가르는데 확정 기준은 같은 등본 여부다(A22 `subjects[]`를 그대로 쓰면 화면은 바꿀 것이 없다). 같은 등본 세대원도 5-2 「예」면 Q22-11을 묶음으로 묻는다(목업에는 없음). `fieldKey`는 `co_registered_parents_monthly_income` 꼴이다.
  - **노션(지영):** 명세 원본(Drive 사본은 FE -201 반영 전)과 카탈로그 문서(1.2.0 칼럼 15개)를 고친다. 「BE 확인 필요」 5·32번을 지운다.
  - **BE 화면 이름:** `AskFieldLabeler`(옛 칸 목록)에 새 칸 이름이 없어 키를 그대로 쓴다. 질문 문구로 바꾸는 일은 -309다.
  - 알릴 것(초안):
    - 은진님: 「Q22 저장 칸을 정했어요. 같은 등본 부모·세대원은 묶음(`parents-together`·`members-together`)이고, 따로 사는 가족(같은 등본 「아니요」)만 한 분씩이에요. 묶음 기준은 출처가 아니라 같은 등본 여부예요. 같은 등본 세대원도 5-2가 「예」면 Q22-11을 묶음으로 물어요(제목 「같이 사는 다른 세대원 중 주택을 가진 분이 있나요?」). fieldKey는 카탈로그 식별자(`co_registered_parents_monthly_income`, `household_members[].monthly_income`)예요.」
    - 석호님·가은님(BE): 「카탈로그 1.2.0이에요. 마이그레이션 `V202611052100`이 세대원 행에 소득·자산·자동차·주택 4칸, `member_profile_extra`에 11칸을 더해요(칼럼만 추가). 엔진은 0.6.3이에요.」
    - 재현님: 「엔진 0.6.3에서 같은 등본 부모·세대원은 본인 칸 `co_registered_*` 묶음 값으로 합계에 한 번 들어가요. 세대범위가 같은 등본 사람 중 일부만 넣으면 확인 필요예요. 추출 지시에 `supported_ascendant_owns_house`(노부모부양) 반영을 -415에서 봐 주세요.」
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다. 머지는 사람이 한다.
