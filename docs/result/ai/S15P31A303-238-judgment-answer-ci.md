# S15P31A303-238 — 판정 엔진 정답 테스트 CI 연동

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-238
- 브랜치: `ci/S15P31A303-238-judgment-answer-ci`
- 계획서: [S15P31A303-238-judgment-answer-ci.md](../../plan/ai/S15P31A303-238-judgment-answer-ci.md)
- 한 줄 요약: 정답 파일을 더하기만 하면 CI `ai-test`가 돌리고, 틀리면 케이스·경로·칸·정답/결과를 한 줄씩 보여 주며, `schema_version`이 엔진과 다르면 건너뛰지 않고 실패하게 했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/tests/judgment/test_cases.py` | `test_cases_exist`: 케이스 12개 이름을 그대로 비교하던 것을 "1차 12건이 빠지지 않음 + 모든 이름이 `CASE_NAME` 규칙"으로 바꿈 |
| `ai/tests/judgment/test_engine.py` | `test_judge_matches_answers`: schema_version 검사, 칸별 차이를 모아 한 번에 실패. 도움 함수 `list_diffs`·`list_track_diffs` 추가 |
| `ai/tests/fixtures/judgment_cases/README.md` | 「검사」 절: 실행 명령을 `tests/judgment` 전체로, 파일 이름 규칙·CI 연동·실패 메시지 모양·schema_version 실패를 적음 |

`.gitlab-ci.yml`과 엔진 코드는 바꾸지 않았다. `ai-test`가 이미 `uv run pytest` 전체를 돌리고, `test_engine.py`가 `glob("*.json")`으로 케이스를 모은다.

## 3. 코드

### 파일만 더하면 도는 구성

`test_engine.py`·`test_evaluate.py`·`test_cases.py`의 케이스별 테스트는 이미 폴더의 JSON을 모두 모았다. 막고 있던 것은 `test_cases_exist`의 이름 목록 하나였다. 그래서 그 목록을 "최소한 있어야 할 1차 케이스"로만 쓰고(부분집합 비교), 나머지는 이름 모양(`U4-<두 자리>[R]`, `MT-<두 자리>`)만 본다. 이름 규칙은 오타 파일(`X-01.json` 같은 것)이 섞이는 것을 막는다.

### 차이 표시

`list_diffs(path, answer, actual)`는 dict는 키별, 같은 길이 목록은 순서별로 내려가며 다른 잎만 `경로: 정답 X, 결과 Y` 줄로 모은다. 길이가 다른 목록은 내려갈 수 없어 통째로 싣는다.

- 경로의 조건은 비교 칸(`CONDITION_KEYS`)에 `rule_id`가 없어 번호만 나온다. 그래서 `list_track_diffs`가 조건을 순서대로 비교하되 줄에는 정답 조건의 규칙 id를 단다: `U4-07 / AT-M08-youth-general.conditions[R-M08-03].result: 정답 'NOT_MET', 결과 'MET'`. 조건 수가 다르면 양쪽 규칙 id 목록을 보인다.
- 경로 id 목록이 다르면 경로별 비교를 하지 않고 목록만 보인다(짝이 안 맞는 경로끼리 비교한 줄은 오히려 헷갈린다).
- 비교하는 칸은 바꾸지 않았다. 전에는 `==`로 보던 `notice`·`fields_to_ask`·경로 칸·`judged`(엔진 버전 제외)를 같은 범위로 `model_dump()`해서 비교한다.
- `pytest.fail(..., pytrace=False)`로 차이 줄만 보인다. CI 기본 출력(`-vv` 없음)에서도 잘리지 않는다.

### schema_version

운영 경로는 `gate.py`가 `bundle.head.schema_version != SCHEMA_VERSION`을 막지만, 정답 테스트는 `judge()`를 바로 부른다. 그래서 바탕 샘플 + patch의 `notice_version[0].schema_version`을 엔진의 `SCHEMA_VERSION`과 비교하고, 다르면 판정을 돌리기 전에 `pytest.fail`한다. `skip`을 쓰지 않아 스키마를 올리고 정답을 안 고치면 CI가 멈춘다.

## 4. 검증 결과

로컬 uv를 0.12.5 → 0.13.5로 올렸다(`uv self update 0.13.5`, 11/03 사용자 허락). 모두 `ai/`에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/judgment -q` | 185 passed |
| `uv run ruff check .` / `uv run ruff format --check .` | 통과 / 164 files already formatted |
| `uv run pytest -q` (CI `ai-test`와 같은 명령) | 916 passed, 35 skipped. skip은 `TEST_DATABASE_URL`이 없는 DB 테스트(`tests/conftest.py`) |
| 정답 조건 칸 임시 변경(U4-07 R-M08-03 `MET` → `NOT_MET`) | `U4-07 / AT-M08-youth-general.conditions[R-M08-03].result: 정답 'NOT_MET', 결과 'MET'` 한 줄로 실패. 되돌림 |
| 정답 경로 칸 임시 변경(U4-07 경로 `result`) | `U4-07 / AT-M08-youth-general.result: 정답 'INELIGIBLE', 결과 'NEEDS_INPUT'`로 실패. 되돌림 |
| 제주 샘플 `schema_version` 임시 변경(1.5 → 1.4) | `U4-01: schema_version 1.4 ≠ 엔진 1.5`로 **실패**(skip 아님). 되돌림 |
| `U4-01.json`을 `U4-99.json`으로 임시 복사 | `test_cases_exist` 통과. `X-01.json` 복사 시 `assert ['X-01'] == []`로 실패. 둘 다 지움 |
| 최신 `origin/develop`(918b8d2, -275 가점 포함)에 이 변경을 얹은 임시 작업 폴더에서 `ruff check`·`ruff format --check`·`pytest tests/judgment` | 통과 / 166 files already formatted / 191 passed. 임시 폴더는 지움 |

- 생략·실행 불가 항목과 이유: DB 테스트 35건은 로컬에 `TEST_DATABASE_URL`이 없어 건너뜀(이번 변경과 무관). MR 파이프라인 `ai-test`는 push 전이라 아직 확인하지 않음.
- 최신 기준 브랜치 반영 여부: 브랜치는 아직 4a9d08e 기준이다. develop에 -275가 같은 테스트 파일(`test_cases.py`·`test_engine.py`·README)을 고쳐 들어왔지만 겹치는 줄은 없고, 위 임시 확인에서 깨끗이 얹히고 통과했다. 커밋 뒤 `git rebase origin/develop`을 하고 `pytest tests/judgment`를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: **"1차 10개 통과 → 31개 통과"의 31개**. 나머지 21건 정답은 -231(심재현, 해야 할 일)이 쓴다. 이번에는 지금 있는 12건(U4 10 + MT 2)만 통과를 확인했다. -231이 정답을 더하면 코드 수정 없이 돈다. Jira 238 완료는 -231 머지 뒤 CI 통과를 보고 처리한다(11/03 사용자 확인).
- 남은 작업·위험:
  - -231 정답이 엔진과 다르면 그때 CI가 실패한다. 엔진·정답 중 어느 쪽을 고칠지는 그 티켓에서 정한다.
  - `build_case_input`이 세 테스트 파일에 중복돼 있다(계획서의 하지 않을 것). patch 규칙을 바꾸면 세 곳을 같이 고쳐야 한다.
- 전달 상태: 미커밋·미push·MR 없음. 커밋·push/MR은 각각 허락이 필요하다.
