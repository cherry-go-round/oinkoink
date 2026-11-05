# S15P31A303-416 — 판정 엔진 계산 칼럼 계산과 재료 칼럼 물을 칸

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-416
- 브랜치: `feat/S15P31A303-416-derived-columns`
- 계획서: [S15P31A303-416-derived-columns.md](../../plan/ai/S15P31A303-416-derived-columns.md)
- 한 줄 요약: 엔진이 계산 칼럼을 재료 칼럼으로 계산하고 재료만 묻는다. 목록 포함 비교(`contains`)를 더해 일반매입 평가가 14/14로 합격했다. 엔진 0.6.2다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/derived.py`(새 파일) | 계산 칼럼 16개의 식, 계산하지 않는 22개, `read_user_field` |
| `ai/src/oinkoink_ai/judgment/operands.py` | `user` 칸을 `read_user_field`로 읽음 |
| `ai/src/oinkoink_ai/judgment/context.py` | 자녀 행의 `is_fetus`, 태아 행의 주택·소득·자산·자동차 |
| `ai/src/oinkoink_ai/judgment/values.py` | `to_date`를 옮김(순환 참조 방지) |
| `ai/src/oinkoink_ai/schema/expr.py`, `ai/schema/extraction-result-1.5.schema.json` | `ContainsNode` |
| `ai/src/oinkoink_ai/judgment/evaluate.py` | `contains` 계산 |
| `ai/src/oinkoink_ai/judgment/legacy_fields.py` | `income_base_*` → 근무지 칸, 본인 교육·주거급여·장애 → `contains` |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 0.6.1 → 0.6.2 |
| `ai/src/oinkoink_ai/catalog/README.md` | 계산 칼럼 처리 절 |
| `ai/tests/judgment/test_derived.py`(새 파일), `test_legacy_fields.py`, `test_engine.py` | 칼럼별 계산·상태, `contains`, 바꿔 읽기, 태아 |
| `ai/tests/fixtures/judgment_cases/`(10건) | 물을 칸 |
| `ai/eval/cases/`(77건) | 요청에 `welfare_qualifications`, `registered_disabled_relations` |

## 3. 코드

- **계산 칼럼 38개:** 계산 16개, 세대범위로 판정 8개, 재료 없음 14개다. 시험이 카탈로그 38개가 빠짐없이 정해졌는지 본다.
- **요청 값 우선:** 요청에 값이나 상태가 있으면 그것을 쓴다. BE는 계산 칼럼을 보내지 않고 시험 요청만 넣어 두었다.
- **`contains`:** `{"contains": 피연산자, "any_of": [코드…]}`. 빈 목록은 NOT_MET, 미입력은 NEEDS_INPUT, 모름은 NEEDS_REVIEW, 해당 없음은 NOT_APPLICABLE, 목록이 아니면 판정 불가다. 더하는 노드라 `SCHEMA_VERSION`을 올리지 않았다. 올리면 공개 차수가 모두 판정 불가가 된다.
- **7-1 「해당 없음」:** `welfare_qualifications`가 해당 없음이면 빈 목록으로 보고 수급 칸은 false다.
- **`household_size`:** 인원 칸으로 세어 온보딩 세대원 행과 두 번 세지 않고, 따로 사는 가족은 넣지 않는다. 자녀는 태아를 포함한다. 추출은 세대범위의 `derived`로 쓰므로, 이 칼럼은 `is_living_alone` 등에서만 쓰인다.
- **세대원 수급 옛 칸:** 바꿔 읽지 않았다(계획서 열린 질문 3). 그래서 청년매입·청년전세는 재추출 전까지 그대로다.

### 정답·평가셋

- **판정 정답 10건:** 물을 칸만 바꿨다. 스크립트로 차이를 먼저 보고, 늘어난 칸이 아래 둘뿐일 때만 고치게 했다.
  - `registered_disabled_relations`: 장애 배점이 판정 불가에서 계산으로 바뀌어, 요청에 없으면 묻는다.
  - `workplace_sigungu`: 소득근거지를 근무지로 읽어 묻는다.
- **평가셋 77건:** 온보딩 재료 두 칸을 넣었다. 값은 S15P31A303-414 전 평가셋의 옛 칸에서 옮겼다(복지 12건, 장애 2건). 정답은 바꾸지 않았다. 세대원 수급 8건은 옮길 칸이 없다.

### 함수 네이밍

- `read_user_field`, `_compute_*`, `_read_list`, `_read_flag`, `_apply_list`, `_check_contains`는 [함수 네이밍](../../conventions/ai/function-naming.md)을 따랐다.

## 4. 검증 결과

GMS·Upstage를 부르지 않았다. 0크레딧이다. 서버와 DB는 바꾸지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(`ai/`) | 1198 passed, 38 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `./gradlew test --tests '*Judgment*'`(`backend/`) | BUILD SUCCESSFUL |

평가 전후(`shim/2026-11-04/408-run/open-now`, 저장된 추출, develop `561bb73` 0.6.1과 비교). 잘못된 지원 가능은 전후 모두 0이다.

| 상품 | 전 | 후 |
| --- | --- | --- |
| 일반매입 | 11/14 불합격 | **14/14 합격** |
| 국민임대 | 12/12 합격 | 12/12 합격 |
| 든든주택 | 8/13 불합격 | 8/13 불합격 |
| 청년전세 | 4/10 불합격 | 4/10 불합격 |
| 청년매입 | 7/13 불합격 | 7/13 불합격 |
| 행복주택 | 12/27 불합격 | 12/27 불합격(물을 칸 일치 23 → 13) |

- 행복주택의 물을 칸 일치가 준 것은 소득근거지로 `workplace_sigungu`를 묻기 때문이다. 정답 파일의 물을 칸은 고치지 않았다.
- 생략·실행 불가 항목과 이유:
  - **DB 테스트:** 로컬 PostgreSQL이 없어 건너뛰었다.
  - **`contains`를 쓰는 새 규칙:** 추출 지시 전이라 LLM 출력으로는 보지 못했다. S15P31A303-415 표본에서 본다.
  - **실제 판정 API:** 배포 전이라 보지 못했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`d63750e`) 위로 옮겼다. 평가의 전 값은 `561bb73` 기준이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge, 이름·모양의 S15P31A303-415 지시 반영.
- 남은 작업·위험:
  - **S15P31A303-415:** 목록 칸 3개를 칼럼 목록에 넣고, 수급·장애 지시를 `contains`로 고치고, 재료 없는 14개를 뺀다.
  - **일반매입 판정 개방:** 평가는 합격했지만 저장된 추출 기준이다. 다시 여는 일은 따로 정한다.
  - **청년매입·청년전세:** 세대원 수급과 부모 생존·이혼이 남아 재추출과 결정이 필요하다.
  - **제안한 식 8개:** 카탈로그에 식이 없어 엔진에 두었다. 지영님·은진님 확인이 필요하다. 특히 `is_single_parent`다.
  - **재료 없는 14개:** 카탈로그 작성자에게 목록을 공유해야 한다.
  - **근무지 칸 설명:** 사업장 소재지 포함 여부를 카탈로그 README에 적었다. 질문 문구도 맞는지 확인이 필요하다.
