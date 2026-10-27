# S15P31A303-222 — 샘플 추출 JSON 3건 작성 (제주 청년매입·행복주택·청년 전세임대)

## 1. 머리말

- 티켓: [S15P31A303-222](https://ssafy.atlassian.net/browse/S15P31A303-222)
- 브랜치: `docs/S15P31A303-222-sample-extraction-json`
- 계획서: [S15P31A303-222-sample-extraction-json.md](../../plan/ai/S15P31A303-222-sample-extraction-json.md)
- 한 줄 요약: 공고 3건을 원문에서 직접 읽어 스키마 ver1.1 형식의 샘플 JSON을 만들었다. 근거 조항은 실제 Upstage 파싱 결과를 썼고, 형식·참조·숫자를 검사하는 테스트를 더했다.

## 2. 구조

| 경로 | 내용 |
| --- | --- |
| `ai/tests/fixtures/extraction_samples/jeju-youth-purchase.json` | LH 제주 청년 매입임대(호별형). 규칙 18, 세대범위 2, 값참조표 2, 서류요건 5, 일정 6 등 |
| `ai/tests/fixtures/extraction_samples/happy-housing.json` | SH 2026년 2차 행복주택(단지형). 경로 10, 규칙 20(대학생·청년 일반공급), 공급 배정 4, 임대조건 4, 일정 7 등 |
| `ai/tests/fixtures/extraction_samples/youth-jeonse.json` | LH 2026 청년 전세임대(물색형). 규칙 8, 지역 모집단위 3, 지원한도·금리 값참조표, 서류요건 5 등 |
| `ai/tests/fixtures/extraction_samples/README.md` | 원문 공고, 담은 범위·뺀 것, 임시로 쓴 컬럼·표현, 검사 방법 |
| `ai/tests/test_extraction_samples.py` | 152 모델 전까지 쓰는 최소 검사(21개 테스트 중 샘플 검사 20개) |

## 3. 코드

**샘플 JSON**
- 공고 버전 1개를 한 파일에 담는다. 최상위 키는 스키마 4.3 객체 이름, 값은 행 배열이다.
- 값(조건·금액·날짜·순위)은 원문을 읽고 정했다. PoC LLM 추출 결과는 쓰지 않았다. 평가 계획의 "정답은 LLM 추출 결과를 복사하지 않는다" 원칙을 따랐다.
- 근거 조항(`clause`)은 실제 파싱 결과에서 가져왔다. 근거로 쓴 조항만 넣었다.
  - 제주 공고문 29쪽, 제주 Q&A(HWPX), 청년 전세임대 공고문 11쪽, 청년 전세임대 Q&A(HWP)를 Upstage로 새로 파싱했다. 56쪽이 과금됐다.
  - SH는 전에 파싱한 64쪽 결과를 썼다.
  - 파싱 결과와 생성 스크립트는 저장소 밖(`shim/`)에 있다.
- 59 4.5 예시와 맞춘 것:
  - 제주 2순위 `R-M08-09`: 본인+부모 소득 합 ≤ 100% 표, 총자산 345,000,000, 자동차(최대) 45,420,000
  - SH 청년 소득 `R-SH428-03`: 해당 세대 소득 합 ≤ 100% 표
  - id 접두사(`NV-M08-1`, `AR-M08-youth-general`, `HS-M08-self-parents`, `LT-M08-income100` 등)
- 일부러 넣은 경우:
  - `self_check` 규칙: 제주 외국인, SH 사회초년생, 청년 전세임대 대학 소재지
  - `fact_source = public_record` 규칙: 소득·자산·주택
  - 한정자(`quantify`): 부모 무주택 배점, 수급자 부모
  - 순위 3 = `not(1순위 ∨ 2순위)`
  - 서류요건의 `points_selected` 조건과 `supports_rule_ids`
- 원문에서 확인한 조항 충돌이 없어 `conflict_group`은 쓰지 않았다.

**검사(`test_extraction_samples.py`)**
- 필수 필드, 값 목록(4.2), 조건식 문법(4.4)을 검사한다. PoC `validate_condition`을 옮기고 서류 상태 참조를 더했다.
- 객체 간 참조, `natural_key` 중복, 숫자가 근거 원문에 있는지를 검사한다. 천원·만원·백만원·억은 환산 후보까지 넣는다.
- 제주 완료 기준도 검사한다.
- 처음 돌렸을 때 샘플 오류 3종을 잡았고 모두 고쳤다.
  - 빈 지역 목록 `in`
  - 1순위 규칙 3개의 `natural_key` 중복
  - "12회 이상 24회 미만"을 `between 12~23`으로 써서 원문에 없는 23이 생김

**스키마에 없는 것을 임시로 쓴 곳**(README에도 적음, 153에서 정함)
- U1 컬럼 이름: 사용자 21개, 세대원 12개
- 시군구 값 `"경기도 의정부시"` 형식
- 신청일 기준일 `{"user": "application_date"}`
- 값참조표 `unit`과 2축 셀 키 `"a|b"`
- `relation: "step_parent"`
- Q&A(HWP·HWPX)의 `page_index`는 Upstage가 나눈 쪽

## 4. 검증 결과

`uv` 설치 버전(0.12.5)이 `pyproject.toml`의 `required-version ==0.13.5`와 달라, `uvx --from uv==0.13.5 uv run …`으로 실행했다. 설치된 uv는 바꾸지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/test_extraction_samples.py` (ai) | 20 passed |
| `uv run pytest` (ai 전체) | 21 passed |
| `uv run ruff check .` (ai) | All checks passed |
| `uv run ruff format --check .` (ai) | 17 files already formatted (새 테스트 파일은 `ruff format`으로 정리) |
| 숫자 원문 대조 | 테스트가 규칙 상수·값참조표 셀이 근거 조항 원문에 있는지 자동으로 확인(통과). 날짜 상수(출생일 범위 등)는 사람이 원문과 대조 |
| 제주 완료 기준 | 청년 경로 1개, `assign_rank` 1·2·3, `income_asset` 규칙, 모든 규칙에 `base_date` (테스트 통과) |

- 생략·실행 불가:
  - U4 민수 A·B·C 손 대입은 하지 않았다. U4 테스트 케이스가 이 작업 범위에 없다(계획서 "구현 중 바뀐 범위").
  - 152 모델 검사는 모델이 아직 없다.
- 최신 기준 브랜치 반영: `git fetch origin` 후 `origin/develop`(34ed85c)과 브랜치 기준이 같음을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - "152 모델이 나오면 모델 검사 통과": 모델이 아직 없다.
  - "파일 위치를 BE·FE와 공유": 머지 후 공유한다.
- 남은 작업·위험:
  - SH 샘플은 대학생·청년 일반공급 규칙만 있다. 다른 경로로 엔진을 시험하려면 규칙을 더 써야 한다.
  - 컬럼 이름과 임시 표현은 U1·153 결정에 따라 바뀐다. 바뀌면 샘플과 테스트를 같이 고친다.
  - 샘플은 가짜 입력이다. 평가셋 정답으로 쓰지 않는다.
- 전달 상태: 미커밋·미push·MR 없음. 커밋·push·MR은 각각 승인 후 진행한다.
