# S15P31A303-624 — 판정 엔진이 프로필 시점별 값(fact_history)을 규칙 기준일로 골라 판정

## 1. 머리말

- 티켓: [S15P31A303-624](https://ssafy.atlassian.net/browse/S15P31A303-624) (관련: BE [S15P31A303-578](https://ssafy.atlassian.net/browse/S15P31A303-578), ADR 0020)
- 브랜치: `feat/S15P31A303-624-judgment-fact-history`
- 계획서: [S15P31A303-624-judgment-fact-history.md](../../plan/ai/S15P31A303-624-judgment-fact-history.md)
- 한 줄 요약: 판정 요청 `person.fact_history`를 받게 했다. 규칙은 그 규칙의 기준일 값을, 규칙 밖(경로 식별·서류·적용 대상)은 공고일 값을 골라 판정한다. 엔진 0.7.0, BE 기본값도 0.7.0으로 맞췄다. 이력이 없는 요청은 결과가 그대로다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/contract.py` | `FactHistoryEntry`(`from_` ↔ JSON `from`, `state`, `value`)를 새로 두고, `Person.fact_history: dict[str, list[FactHistoryEntry]] = {}`를 더했다. `Person` 주석에 칸 설명과 고르는 규칙을 적었다 |
| `ai/src/oinkoink_ai/judgment/fact_history.py` (새 파일) | `find_fact_entry`(행 고르기), `apply_fact_history`(한 날짜의 사람 스냅샷) |
| `ai/src/oinkoink_ai/judgment/context.py` | `JudgmentContext.fact_date`·`with_fact_date(day)`(날짜별 요청 캐시). `create()`는 공고일 맥락으로 시작한다. `apply_notice_answers`는 공고 답 칸을 `fact_history`에서 뺀다 |
| `ai/src/oinkoink_ai/judgment/evaluate.py` | `read_rule_fact_date(rule, ctx)`. `evaluate_rule`이 시작할 때 규칙 기준일 맥락으로 갈아 끼운다(가점 규칙도 같은 길을 지난다) |
| `ai/src/oinkoink_ai/judgment/display.py` | `build_display`가 규칙과 같은 날 맥락으로 재료(`user_value`·기준표 축 값)를 읽는다 |
| `ai/src/oinkoink_ai/judgment/engine.py` | `ENGINE_VERSION` 0.6.6 → 0.7.0 |
| `backend/src/main/resources/application.yml` | `engine-version` 기본값 0.6.5 → 0.7.0 |
| `infra/deploy/README.md` | 「백엔드 비밀값」 표에 `JUDGMENT_SEND_FACT_HISTORY` 줄(필수 아님, 엔진 0.7.0 배포 뒤 켬) |
| `ai/tests/judgment/test_fact_history.py` (새 파일) | 행 고르기·상태 4종·별칭, 완료 기준 사례 5종, 규칙 밖 공고일, 공고 답 우선, 이력 동치 검사(U4·MT 12건) |
| `ai/tests/api/test_judgments.py` | `fact_history`가 든 상세·묶음 요청이 422가 아니고 `from` 키를 읽는다 |

## 3. 코드

### 값을 갈아 끼우는 곳 하나 (계획서 설계 A)

엔진은 사람 값을 모두 `ctx.request.person`에서 읽는다. 본인 칸, 배우자 `spouse_*`, 같은 등본 묶음 `co_registered_*`, 5-2 주택 답, 계산 칼럼이 모두 그렇다. 그래서 값을 읽는 코드는 그대로 두었다. 대신 `with_fact_date(day)`가 **요청의 사람만 그날 값으로 바꾼 맥락**을 돌려준다.

- `fact_history`는 바꾸지 않고 둔다. 이미 갈아 끼운 맥락에서 다른 날로 다시 골라도 결과가 같다. 이력 칸은 고른 행이 값과 상태를 모두 정하기 때문이다.
- 날짜별 요청은 맥락끼리 나눠 쓰는 캐시(`_requests_by_fact_date`)에 둔다. 규칙이 수백 개여도 사본은 날짜 수만큼만 생긴다.
- **이력이 없으면 `fact_date`만 바꾸고 요청은 그대로 둔다.** 그래서 지금 요청(BE가 보내기를 끈 상태)은 값이 하나도 바뀌지 않는다.

### 어느 날 값을 읽나

| 읽는 곳 | 고르는 날 | 코드 |
| --- | --- | --- |
| 자격·순위·가점 규칙과 그 안의 세대범위·한정자 | 규칙 `base_date`: 신청일(`context`)은 판정일, 고정 날짜(`const`)는 그날, 공고일(`notice`)과 읽지 못한 기준일은 공고일 | `evaluate_rule` → `read_rule_fact_date` |
| 조건 표시 `display` | 그 규칙과 같은 날 | `build_display` |
| 경로 식별·식별 표시, 서류 선별, 적용 대상(`applies`) | 공고일 | `JudgmentContext.create` 기본 |

- 공고일이 확인 필요(추정)여도 그 날로 고른다(계획서 열린 질문 2). 그런 규칙은 `BASE_DATE_UNKNOWN`으로 덮이지만, 사용자 쪽 사유(빠짐·모름)는 그날 값으로 함께 보인다.

### 행 고르기 (`fact_history.py`)

- 기준일과 같거나 앞인 `from` 중 가장 늦은 행을 쓴다. 기준일이 첫 `from`보다 앞이면 첫 행을 쓴다. 행 순서에 기대지 않고 `from`으로 고른다.
- 고른 행의 상태로 칸을 다시 둔다. `ANSWERED`는 값, `UNKNOWN`은 모름, `NOT_APPLICABLE`은 해당 없음, `NOT_ANSWERED`는 키 없음(미입력)이다. 지금 값의 상태는 지운다.
- 공고 전용 답과 같은 칸이면 공고 답이 앞선다(-392 D3). 공고 답을 덮을 때 그 칸을 이력에서 빼서, 어느 기준일이든 공고 답을 읽는다.

### 계약

- `from`은 Python 예약어라 `from_` 필드 + 별칭으로 둔다. `schema/expr.py`처럼 이름·별칭 모두 받고, 별칭으로 내보낸다. 그래서 `model_dump()`로 다시 만든 요청에도 `from`이 그대로 남는다.
- `value`가 있는지는 상태와 함께 검사하지 않았다. `ANSWERED`인데 `value`가 없으면 `facts`의 `None`처럼 빠짐(입력 필요)이 된다. 엄격한 검사는 BE와 맞춰야 해서 이번에는 두지 않았다.

### 엔진 버전

- 계약에 칸이 늘어난 기능 추가라 0.6.6 → **0.7.0**으로 올렸다(계획서 열린 질문 3).
- BE 기본값은 -542 때 0.6.5에 머물러 있었다(엔진 0.6.6). 이번에 둘 다 0.7.0으로 맞췄다. 어긋나 있는 동안은 판정 기록을 재사용하지 못하고 매번 다시 판정했을 뿐, 틀린 결과를 재사용하지는 않았다(application.yml 주석).

### 이름 대조 (Python/FastAPI 함수 네이밍)

| 이름 | 규칙 | 판단 |
| --- | --- | --- |
| `find_fact_entry` | `find_…`는 없으면 `None` | 행이 없으면 `None` → 맞음 |
| `apply_fact_history` | 업무 동작은 구체 동사, 같은 꼴의 `apply_notice_answers`가 있음 | 맞음 |
| `with_fact_date` | 맥락을 바꾼 사본은 `with_member`·`with_unit`과 같은 꼴 | 맞음 |
| `read_rule_fact_date` | 값 읽기는 기존 `read_user_field`·`_read_base_date`와 같은 동사. 늘 날짜를 돌려줘 `find_`가 아님 | 맞음 |
| `FactHistoryEntry` | Pydantic 모델은 `PascalCase` 명사, `Model`·`Schema` 접미사 없음. BE DTO 이름과 같다 | 맞음 |

고칠 것은 없었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest tests/judgment/test_fact_history.py` | 25 passed. 사례 5종: 9/3 250만 → 10/15 300만(기준일 10/14 = 250만 충족, 10/15 = 300만 불충족, 조건 표시도 고른 값), 첫 `from` 앞 기준일 = 첫 값, 공고일 규칙 = 250만·신청일 규칙 = 300만(`TODAY_APPLY`), 값 → 모름(10/14 충족, 신청일 = 확인 필요·`USER_UNKNOWN`), 거주지 묶음(공고일 = 서울·31개월, 신청일 = 제주·0개월) |
| 같은 파일의 `test_history_equal_to_current_values_keeps_response` | U4·MT 정답 12건 모두, 지금 값과 같은 행 2개짜리 이력을 실어도 응답 JSON 전체가 같다 |
| `ai/`에서 `uv run pytest tests/api/test_judgments.py tests/judgment` | 387 passed. U4·MT 정답 JSON 테스트가 그대로 통과한다(이력 없는 요청) |
| `ai/`에서 `uv run pytest` | 1967 passed, 55 skipped(로컬 PostgreSQL이 필요한 기존 DB 테스트) |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .` | 통과(처음에 새 테스트의 줄 길이 4건·포맷 2파일이 걸려 고침) |
| `ai/`에서 `uv run python -m compileall -q src` | 통과 |
| `backend/`에서 `.\gradlew.bat build`(Docker 켬) | BUILD SUCCESSFUL. 테스트 1511건 실패 0(바뀐 것은 `engine-version` 기본값 한 줄) |
| `git diff --check`(새 파일 포함) | 통과 |

- 생략·실행 불가 항목과 이유:
  - **평가셋 실행기(`python -m oinkoink_ai.evaluation`)는 돌리지 않았다**(계획서 결정 (나)). 추출 결과 폴더(개발 DB 공개 차수)가 이 PC에 없다. 평가셋 사람 정보에는 `fact_history`가 없어서, 엔진은 이력 없는 길(요청을 그대로 둠)로만 지나간다. 그래서 판정 정답 JSON 테스트와 동치 검사로 갈음했다.
  - 개발 서버 판정 API와 BE 실제 요청(`JUDGMENT_SEND_FACT_HISTORY=true`)은 배포 뒤 확인한다(아래 남은 것).
- 최신 기준 브랜치 반영 여부: 작업 시작(`948c800b`) 뒤 develop에 -628·-631이 머지됐다(`d7da86a7`). 바뀐 파일은 `extract/bundles.py`·`floor_plan/gh_web.py`와 그 테스트·문서라 판정 코드와 겹치지 않는다. 미커밋 변경이 있어 stash하지 않았다. 커밋 뒤 `git rebase origin/develop`을 하고 AI 테스트를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 리뷰와 develop Merge, AI 개발 서버 배포 확인(사람)
  - 배포 뒤 가은님께 알리고, 개발 서버 `backend.env`에 `JUDGMENT_SEND_FACT_HISTORY=true`를 넣는다(**지영님**, 절차는 계획서 「배포 뒤 보내기 켜기」). 머지하면 `deploy-ai`·`deploy-backend`가 둘 다 돌므로 두 job이 모두 성공한 뒤에 넣는다. env 파일은 컨테이너를 만들 때만 읽으므로 `deploy-backend`를 Retry해 컨테이너를 새로 만든다
- 남은 작업·위험:
  - 「기준일이 전입일보다 앞이면 확인 필요」는 범위 밖이다(ADR 0020 한계). 10월 전입자가 9월 기준 공고를 보면, BE 첫 행이 가입일부터라 그 지역 거주로 보일 수 있다. 필요하면 후속 티켓으로 나눈다.
  - 세대원 행·인원 칸(`co_registered_counts`)은 현재 값이다. 옛 공고의 소득 기준표는 현재 인원으로 찾는다(BE가 현재 값만 둔다).
  - 판정 기록 재사용 키에 엔진 버전이 들어가서, 배포 뒤 첫 판정은 모두 다시 계산한다.
- 전달 상태: 커밋하지 않았다. 커밋·push·MR은 각각 허락을 받는다. 머지는 사람이 한다.
