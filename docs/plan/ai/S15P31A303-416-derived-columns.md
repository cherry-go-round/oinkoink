# S15P31A303-416 — 판정 엔진 계산 칼럼 계산과 재료 칼럼 물을 칸

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-416
- 브랜치: `feat/S15P31A303-416-derived-columns`
- 완료 기준(세대 합계 8개를 뺀 11/05 결정 기준):
  - [ ] 계산 칼럼 30개마다 계산·값 없음 처리 테스트 통과(재료가 없는 칼럼은 확인 필요)
  - [ ] 계산 칼럼이 필요한 규칙의 물을 칸에는 재료 칼럼만 나온다
  - [ ] 세대 합계 계산 칼럼 8개가 카탈로그 README에 「세대범위로 판정」으로 적혀 있고, 이 칼럼을 읽는 규칙은 묻지 않고 확인 필요로 나온다
  - [ ] 자녀 행의 `is_fetus` 계산, 옛 칸 `income_base_*` 바꿔 읽기 테스트 통과
  - [ ] 목록 포함 비교 테스트(코드 있음·없음·빈 목록·모름·해당 없음·미입력) 통과, 이름·모양을 S15P31A303-415 지시에 반영
  - [ ] 182 정답·엔진 테스트 통과, 청년매입·일반매입 평가 전후 결과를 결과 문서에 남긴다
  - [ ] 재료가 카탈로그에 없는 칼럼 목록 공유, 리뷰와 develop Merge

## 왜 필요한가

카탈로그 원칙은 「계산할 수 있는 값은 다시 묻지 않는다」이다. 지금 엔진은 계산 칼럼을 요청 값으로만 읽어, BE가 저장값만 보내면 답할 수 없는 칸을 묻게 된다. 목록 칸 비교도 없어 수급·장애 조건을 표현하지 못한다. S15P31A303-415가 새 이름으로 재추출하려면 이 티켓이 먼저 들어와야 한다.

## 설계

### 1. 계산 칼럼 30개를 세 묶음으로

카탈로그에 계산식이 있는 칼럼은 8개뿐이다. 나머지는 재료가 있으면 식을 제안하고(열린 질문 1), 없으면 계산하지 않는다.

| 묶음 | 칼럼 | 식 |
| --- | --- | --- |
| 카탈로그 식 8 | `has_dual_income` | 본인·배우자 소득 > 0 |
| | `household_size` | 본인 + 배우자 + 인원 + 자녀 |
| | `children[].is_fetus` | 출생일이 판정일 뒤 |
| | `subscription_join_period_months` | 가입일부터 판정일까지 개월 |
| | `recipient_benefit_types` | `welfare_qualifications`의 급여 코드 |
| | `is_near_poor`, `is_single_parent_support_target` | `welfare_qualifications`에 코드 있음 |
| | `household_has_registered_disabled` | `registered_disabled_relations`가 비어 있지 않음 |
| 식 제안 8 | `workplace_in_housing_region` | 근무지가 그 모집단위(없으면 공고 모집단위 중 하나)의 지역 안 |
| | `is_basic_livelihood_recipient` | 생계·의료·주거 코드 중 하나 |
| | `is_single_parent` | 미혼이고 자녀 있음 |
| | `is_expecting_marriage` | `is_engaged` |
| | `is_pregnant` | 자녀 행에 태아 있음 |
| | `lives_with_parents` | `co_registered_relations`에 PARENT |
| | `is_living_alone` | `household_size` = 1 |
| | `spouse_registered_separately` | 기혼인데 `co_registered_relations`에 SPOUSE 없음 |
| 재료 없음 14 | `is_senior_parent_support`, `senior_parent_birth_date`, `senior_parent_is_household_head`, `senior_parent_homeless_status`, `youth_type`, `household_head_relationship`, `is_permanent_rental_contract_holder`, `spouse_has_subscription_account`, `is_senior_or_disabled_for_barrier_free`, `is_current_lh_tenant_in_same_type`, `has_existing_public_rental_contract`, `previous_same_type_contract_count`, `prior_happy_housing_residence_months`, `industrial_complex_workplace_sigungu` | 계산하지 않음. 묻지 않고 확인 필요 |

세대 합계 8개(`household_monthly_income` 등)도 계산하지 않고 묻지 않으며 확인 필요다.

### 2. 값 읽기

`user` 칸을 읽을 때 칼럼이 계산 칼럼이면 계산한다. 요청에 값이 있으면 그 값을 먼저 쓴다. BE는 계산 칼럼을 보내지 않고, 정답·평가 요청만 넣어 두었기 때문이다(시험 데이터 변경을 줄인다).

| 재료 상태 | 결과 |
| --- | --- |
| 값 있음 | 계산 |
| 미입력 | NEEDS_INPUT, 빠진 칸은 재료 칼럼 → 물을 칸에 재료만 나오고 같은 재료는 한 번만 나온다 |
| 모름 | NEEDS_REVIEW |
| 해당 없음 | 식이 정한 값. 미혼이면 `spouse_monthly_income` 해당 없음 → `has_dual_income` false. 7-1 「해당 없음」 → 수급 false |

### 3. 목록 포함 비교

조건식에 노드 하나를 더한다.

```json
{"contains": {"user": "recipient_benefit_types"}, "any_of": ["EDUCATION", "HOUSING"]}
```

- 뜻: 목록 칸에 코드가 하나라도 있으면 참. 「모두」는 `all`로 묶는다. 카탈로그 노출 조건의 `CONTAINS_ANY`와 같은 뜻이다.
- 빈 목록은 거짓, 미입력은 NEEDS_INPUT, 모름은 NEEDS_REVIEW, 해당 없음은 NOT_APPLICABLE, 목록이 아니면 판정 불가다.
- 더하는 노드라 저장된 규칙을 그대로 읽는다. `SCHEMA_VERSION`을 올리면 공개 차수가 전부 판정 불가가 되므로 올리지 않는다. BE·FE는 조건식을 파싱하지 않는다(코드 검색으로 확인).
- S15P31A303-415: 목록 칸 3개(`recipient_benefit_types`, `parents_recipient_status`, `registered_disabled_relations`)를 칼럼 목록에 넣고, 수급·장애 지시와 선택지 검사를 이 노드에 맞춘다. 415 브랜치에서 한다.

### 4. 옛 칸 바꿔 읽기(`legacy_fields.py`)

- `income_base_sido`·`income_base_sigungu` → `workplace_sido`·`workplace_sigungu`.
- 본인 `is_education_benefit`·`is_housing_benefit` → `recipient_benefit_types` 포함 비교. 본인 `is_disabled` → `registered_disabled_relations`에 SELF. 일반매입이 걸린 칸이다.
- 세대원 수급(`is_basic_livelihood` 등)은 바꾸지 않는다(열린 질문 3).

### 5. 태아

자녀 행의 `is_fetus`를 출생일로 계산해 세대원 칸으로 읽는다. 태아 행의 주택·소득·자산·자동차는 없음으로 읽는다. 태아는 `is_resident_together`가 해당 없음이라 S15P31A303-460의 5-2 채우기를 받지 못해, 없는 답을 묻게 되기 때문이다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/derived.py`(새 파일): 계산 칼럼 표(재료·식), 계산하지 않는 칼럼.
- `ai/src/oinkoink_ai/judgment/operands.py`: `user` 칸을 계산 칼럼으로 읽기.
- `ai/src/oinkoink_ai/judgment/context.py`: 자녀 행의 태아 칸.
- `ai/src/oinkoink_ai/schema/expr.py`, `ai/src/oinkoink_ai/judgment/evaluate.py`, `ai/src/oinkoink_ai/judgment/display.py`: `contains` 노드.
- `ai/src/oinkoink_ai/judgment/legacy_fields.py`: 4절.
- `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml`: 엔진 버전.
- `ai/src/oinkoink_ai/catalog/README.md`: 세대 합계 8개는 「세대범위로 판정, 계산하지 않음」, 재료 없는 칼럼 목록. 근무지에 사업장 소재지 포함.
- `ai/tests/judgment/test_derived.py`(새 파일), `ai/tests/judgment/test_evaluate.py`, `ai/tests/judgment/test_legacy_fields.py`, `ai/tests/schema/`: 칼럼별 계산·상태, `contains`, 바꿔 읽기, 태아.
- `docs/result/ai/S15P31A303-416-derived-columns.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

GMS·Upstage를 부르지 않는다. 0크레딧이다.

- 코드 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`.
- 계산 칼럼 → 카탈로그의 DERIVED 칼럼이 세 묶음과 세대 합계 8개에 빠짐없이 들어 있는지 테스트로 본다.
- 물을 칸 → 계산 칼럼을 읽는 규칙에 재료 칼럼만 나오고 중복이 없는지 본다.
- 평가 → 전후 비교. 잘못된 지원 가능 0, 일반매입 경로 일치(지금 11/14)가 오르는지 본다. 청년매입·청년전세는 세대원 수급 때문에 재추출 전에는 그대로일 수 있다.
- 프로필 → `shim/2026-11-05/460-profiles`의 가상 프로필에 수급·한부모·장애·태아를 더해 돌린다.
- BE → `backend/`에서 `./gradlew test --tests '*Judgment*'`. 실제 요청 모양(`welfare_qualifications` 빈 목록과 해당 없음)은 `MemberProfileSnapshotReader`와 맞춰 본다.

## 하지 않을 것

- 세대 합계 계산, 5-2 채우기와 빈 세대범위(S15P31A303-460), 사람별 칸(S15P31A303-456), 세대원 행(S15P31A303-455).
- 추출 지시 수정(S15P31A303-415), 변환층 지우기(S15P31A303-461).
- 재호출과 DB 쓰기. 판정을 다시 여는 일은 평가 뒤 따로 정한다.

## 선후 관계

S15P31A303-460 머지 뒤 그 위로 옮긴다(지금 develop 기준, `context.py`가 겹친다). S15P31A303-455·S15P31A303-456을 기다리지 않는다. `household_size`는 인원 칸으로 세어 455 행과 두 번 세지 않게 시험에 넣는다.

## 열린 질문

1. **식 제안 8개를 이대로 쓸까요?** 카탈로그에 식이 없습니다. 특히 `is_single_parent`는 「미혼이고 자녀 있음」으로 제안합니다. 지원대상 한부모는 `is_single_parent_support_target`이 따로 있기 때문입니다. **추천: 이대로 쓰고 카탈로그에 식을 적습니다.**
2. **재료 없는 14개를 칼럼 지시에서 뺄까요?** 지금은 S15P31A303-415 지시에 키만 나갑니다. 쓰면 그 규칙은 항상 확인 필요입니다. **추천: 415에서 빼고 미등록으로 보냅니다.** 결과는 같고, 원문에 맞는 칸이 없다는 기록이 남습니다.
3. **세대원 수급 옛 칸을 바꿔 읽을까요?** 청년매입·청년전세가 걸려 있습니다. 세대원별 조건을 `parents_recipient_status` 한 값으로 읽어도 뜻이 같은지 원문 대조가 필요하고, 모양이 크게 바뀝니다. **추천: 바꿔 읽지 않고 415 재추출로 풉니다.** 두 상품은 재추출 전까지 판정을 닫아 둡니다.
4. **부모 생존·이혼을 어떻게 할까요?** 세대원 행을 「있는 행은 살아 있는 부모」로 보는 안이 있습니다. 이혼·분가 전 동거는 여전히 표현할 수 없습니다. **추천: 이 티켓에서 정하지 않고, 판정 불가로 둔 채 지영님·은진님과 정합니다.**
5. **크기를 나눌까요?** SP 3에 항목이 많습니다. **추천: 나누지 않고 계산 칼럼·`contains`·옛 칸을 커밋으로 나눕니다.** 2일을 넘을 것 같으면 그때 `contains`를 따로 뺍니다.

## 정한 것

- 위 1~4번은 추천안으로 구현했다(11/05 재현님). 제안한 식 8개는 지영님·은진님 확인이 남았다.
- 5번: 나누지 않았다. 고친 파일이 겹쳐 커밋도 코드 하나로 묶는다.
