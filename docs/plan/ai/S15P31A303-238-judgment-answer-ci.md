# S15P31A303-238 — 판정 엔진 정답 테스트 CI 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-238
- 브랜치: `ci/S15P31A303-238-judgment-answer-ci`
- 완료 기준:
  - [ ] 정답 JSON 기반 파라미터화 엔진 테스트
  - [ ] CI ai 테스트 단계 포함
  - [ ] 1차 10개 통과 → 31개 통과
  - [ ] 실패 시 케이스·값 차이 표시

티켓 라벨은 BE지만 10/29 수정으로 작업 위치가 `ai/`(ai CI)로 바뀌었다. 그래서 계획서를 `ai` 파트에 둔다.

## 왜 필요한가

판정 엔진이 바뀔 때 정답 JSON과 다른 결과가 나오면 CI에서 바로 잡아야 한다. 확인해 보니 큰 틀은 -272에서 이미 만들어져 있다. 남은 것은 아래 "남은 틈"이다.

| 티켓 할 일 | 지금 상태 |
| --- | --- |
| 1. 정답 JSON → 엔진 입력, 정답 칸 비교 파라미터화 테스트 | 있음. `ai/tests/judgment/test_engine.py`의 `test_judge_matches_answers`가 `judge()` 응답을 README의 정답 칸으로 비교한다. 케이스 id가 pytest 이름이다 |
| 2. 파일만 늘려도 테스트 코드 수정 없이 돌기 | **틈**. `test_engine`·`test_evaluate`는 `glob("*.json")`이라 괜찮다. 그런데 `test_cases.py`의 `test_cases_exist`가 케이스 12개 이름을 코드에 박아 두어서, 파일을 더하면 이 테스트가 실패한다 |
| 3. CI ai 테스트 단계, 실패 시 케이스·틀린 값 표시 | CI는 있다(`.gitlab-ci.yml` `ai-test`: `uv run pytest`). **틈**. 실패하면 케이스 id와 경로 id는 보이지만 어느 칸이 어떻게 틀렸는지는 pytest의 긴 dict 비교에 묻힌다. CI 기본 출력(`-vv` 없음)에서는 비교가 잘려 보인다 |
| 4. `schema_version`이 안 맞는 정답 파일은 건너뛰지 않고 실패 | **틈**. 운영 경로는 `gate.py`가 `SCHEMA_VERSION`을 확인하지만, 정답 테스트는 `judge()`를 직접 불러 그 확인을 거치지 않는다. `test_cases.py`도 정답 안의 값끼리만 맞춰 본다 |

## 할 일 — 파일 단위

- `ai/tests/judgment/test_cases.py`: `test_cases_exist`를 이름 목록 비교에서 규칙 검사로 바꾼다.
  - 1차 U4 10건과 MT 2건이 빠지지 않았는지(부분집합) 확인한다.
  - 모든 파일 이름이 `U4-<번호>[R]` 또는 `MT-<번호>` 모양인지 확인한다.
  - 이렇게 하면 -231이 파일을 더해도 코드를 고치지 않는다.
- `ai/tests/judgment/test_engine.py`:
  - **schema_version 검사**: 케이스마다 바탕 샘플+patch의 `notice_version.schema_version`이 `oinkoink_ai.schema.SCHEMA_VERSION`과 같은지 본다. 다르면 `pytest.fail("<case_id>: schema_version 1.4 ≠ 엔진 1.5")`로 실패한다. `skip`은 쓰지 않는다.
  - **차이 표시**: `test_judge_matches_answers`가 칸별 차이를 모아 한 번에 실패시킨다. 형식은 `U4-07 / AT-M08-youth-general.conditions[R-M08-03].result: 정답 'NOT_MET', 결과 'MET'` 같은 줄이다. 비교하는 칸은 지금과 같고, 메시지만 바꾼다. 차이를 모으는 작은 함수를 이 파일 안에 둔다(테스트 파일끼리 import하지 않는 구성이다).
- `ai/tests/fixtures/judgment_cases/README.md` "검사" 절: 238 연동 내용(실패 메시지 모양, schema_version 실패, 파일만 더하면 됨)으로 고친다. "31건 CI 연동은 238이다" 문장도 고친다.
- `.gitlab-ci.yml`: 바꾸지 않는다. `ai-test`가 이미 `uv run pytest` 전체를 돌린다.

## 검증 — 단계 → 확인 방법

- `ai/`에서 `uv run pytest tests/judgment` → 지금 12건과 단위 케이스가 모두 통과
- 실패 표시 확인: 정답 JSON 한 칸을 임시로 바꿔 실행하고, 메시지에 케이스·경로·칸·정답/결과가 한 줄로 나오는지 본다. 확인 뒤 되돌리고 커밋하지 않는다
- schema_version 확인: 바탕 샘플 버전을 임시로 바꿔 실패(skip 아님)하는지 보고 되돌린다
- 파일 추가 확인: 1차 케이스를 다른 이름(예: `U4-99`)으로 임시 복사해서 `test_cases_exist`가 통과하는지 보고 지운다
- `uv run ruff check`·`uv run ruff format --check`(ai 검사 명령은 pyproject·CI 설정에서 확인해서 실행) → 통과
- CI: push 뒤 MR 파이프라인 `ai-test` 통과 확인(push는 별도 허락)

## 하지 않을 것

- 2차 21건 정답 JSON 작성: -231(심재현, 해야 할 일) 범위
- 엔진 코드 수정. 정답과 다른 결과가 나오면 고치지 않고 알린다
- 비교 칸 변경. README의 "정답으로 보는 칸"을 그대로 따른다
- `test_cases.py`·`test_evaluate.py`·`test_engine.py`에 중복된 `build_case_input`을 하나로 합치기(별도 리팩터링)
- CI 잡 구성 변경

## 열린 질문

11/03 사용자 확인: 1은 추천안(31개 기준은 결과 문서에 미충족으로 남기고 -231 뒤 완료 처리), 2는 `uv self update 0.13.5` 실행.

1. **"31개 통과" 완료 기준**: -231이 아직 해야 할 일이라서 이번에는 지금 있는 12건(U4 10 + MT 2)만 통과를 확인한다. 이 기준은 결과 문서에 미충족으로 남기고, Jira 완료는 -231 정답이 들어온 뒤 CI 통과를 보고 처리한다(추천). 아니면 -231 뒤로 238 자체를 미룬다.
2. **로컬 uv 버전**: 이 PC의 uv는 0.12.5이고, 프로젝트는 `required-version = "==0.13.5"`라서 `uv run`이 실행되지 않는다. 로컬 검증을 하려면 `uv self update 0.13.5`가 필요하다. 이건 PC 전역 도구를 바꾸는 일이라 직접 해 주거나 허락해 주면 실행한다. 안 하면 로컬 검증은 생략하고 CI 결과로만 확인한다.
