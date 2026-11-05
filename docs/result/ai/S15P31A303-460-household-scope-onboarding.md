# S15P31A303-460 — 세대범위 판정을 온보딩 세대 답과 세대원 행에 맞추기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-460
- 브랜치: `fix/S15P31A303-460-household-scope-onboarding`
- 계획서: [S15P31A303-460-household-scope-onboarding.md](../../plan/ai/S15P31A303-460-household-scope-onboarding.md)
- 한 줄 요약: 온보딩에서 답한 사람의 행이 없으면 「전원」 조건을 통과시키지 않고, 5-2 답으로 세대원 주택을 채워 다시 묻지 않는다. 엔진 0.6.1이다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/context.py` | `Subject.house_fallback`, `read_household_house`. 같은 등본 행과 배우자의 주택을 5-2 답으로 정함 |
| `ai/src/oinkoink_ai/judgment/household.py` | 행이 없는 사람을 자리표시로 `uncertain`에 더함, `STEP_PARENT`의 OTHER 행, 판정 불가 구성원 조건 |
| `ai/src/oinkoink_ai/judgment/evaluate.py`, `operands.py` | 판정 불가 칸을 읽으면 사람이 0명이어도 판정 불가 |
| `ai/src/oinkoink_ai/judgment/display.py` | 자리표시 사람을 화면 재료(`member_ids`)에서 뺌 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 0.6.0 → 0.6.1 |
| `ai/tests/judgment/test_household_scope.py`(새 파일) | 사례 A~F, 5-2 상태별, 같은 등본·따로 사는 가족·배우자, 인원 모름, OTHER, 부모 범위, 혼자 사는 회원 |
| `ai/tests/judgment/test_evaluate.py` | 빈 범위 시험 기대값, 시험 요청에 1-4 답 |
| `ai/tests/fixtures/judgment_cases/`, `judgment_api/`, `ai/eval/cases/`(93건) | 요청에 `has_co_registered_members: false` |

판정 계약 칸은 바꾸지 않았다. BE는 1-4·5-2 답과 인원을 `person.facts`에 이미 싣는다.

## 3. 코드

- **5-2 채우기:** 사람의 답이 없을 때만 쓴다. 아니요 → 없음, 예 → 사람별로 묻기, 모름 → 확인 필요, 미입력 → 5-2를 묻기다. 같은 등본 행과 답이 없는 배우자에만 쓴다. 따로 사는 가족은 사람별로 묻는다.
- **빈 범위:** 온보딩 답보다 행이 모자라면 자리표시 사람을 `uncertain`에 넣는다. 기존 한정자·합계 처리를 그대로 쓴다. 그래서 5-2 아니요면 「전원 무주택」은 통과하고, 주택이 아닌 칸을 보는 조건과 합산은 확인 필요가 된다.
- **부모 범위:** 관계가 `SELF`·`PARENT`·`STEP_PARENT`뿐이면 등본과 상관없이 부모를 보는 범위로 본다. 부모 행이 없으면 확인 필요다. 구성원 조건이 같은 등본만 보면 제외한다. 세대구성원 범위(김제·익산 모양)는 막지 않는다.
- **1-4 답 없음:** 빠진 칸 `has_co_registered_members`로 입력 필요다(온보딩 전 요청).
- **판정 불가 칸:** 처음에는 사람 수와 상관없이 막았더니 행이 있는 정답(U4-02·U4-03)까지 바뀌었다. 티켓 사례 D는 행이 없을 때의 문제라, 사람이 0명일 때만 막도록 좁혔다. 행이 있으면 지금까지처럼 사람별로 계산한다.
- **시험 데이터:** 요청에 1-4 답이 없으면 입력 필요가 되므로, 시험 요청 93건에 1-4 「없음」을 넣었다. 행이 있는 사례는 행을 그대로 읽으므로 결과가 바뀌지 않는다.

### 함수 네이밍

- `read_household_house`, `reads_unsupported_field`, `is_unlisted`, `_list_unlisted_people`, `_count_unlisted`, `_needs_parent_row`는 [함수 네이밍](../../conventions/ai/function-naming.md)을 따랐다.

## 4. 검증 결과

GMS·Upstage를 부르지 않았다. 0크레딧이다. 서버와 DB는 바꾸지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(`ai/`, S15P31A303-392 위) | 1143 passed, 38 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 판정 정답(U4·MT) | 기대값을 바꾸지 않고 통과 |
| `./gradlew test --tests '*Judgment*'`(`backend/`) | BUILD SUCCESSFUL |
| 평가 전후(`shim/2026-11-04/408-run/open-now`, 저장된 추출, develop `dea5a38` 0.6.0과 비교) | 6개 상품 합격 여부와 통계가 모두 같음. 잘못된 지원 가능 0 |

사례별 결과(`judgment/test_household_scope.py`):

| 사례 | 전 | 후 |
| --- | --- | --- |
| A. 행 없음, 5-2 예, 부모 2명 | MET | NEEDS_REVIEW |
| D. 판정 불가 칸, 행 없음(본인 없는 범위) | MET | NEEDS_REVIEW |
| F. 계부모가 OTHER 행, 주택 있음 | MET | NEEDS_REVIEW |

가상 프로필 14개(서버 공개 차수 든든·김제·공주·익산, 읽기만 함, 392 위에서 전후 비교):

- 탈락해야 할 프로필이 지원 가능으로 나온 경우는 없다.
- 5-2 아니요면 세대원·배우자 주택을 묻지 않는다. 신혼 맞벌이 프로필은 든든주택에서 입력 필요 → 지원 가능이 된다.
- 1-4가 없는 프로필은 네 공고 모두 1-4를 묻는다.
- 혼자 사는 프로필은 경로 결과가 전과 같다.

- 생략·실행 불가 항목과 이유:
  - **DB 테스트:** 로컬 PostgreSQL이 없어 건너뛰었다.
  - **실제 판정 API:** 배포 전이라 서버에서 돌리지 않았다. BE가 싣는 칸은 코드와 `MemberProfileSnapshotReader` 테스트로만 확인했다.
  - **평가 불합격 상품:** 든든주택은 S15P31A303-392로 경로 8/13이 됐다(이 티켓과 무관, develop만으로 같음). 일반매입·청년전세·청년매입·행복주택도 전처럼 불합격이다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`dea5a38`) 위로 옮겼다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge.
- 남은 작업·위험:
  - **든든주택 판정 개방:** S15P31A303-392로 평가가 불합격이 됐다. 판정이 열려 있다면 닫을지 지영님과 정한다.
  - **배포 영향:** S15P31A303-455 전까지 함께 등록된 사람이 있는 회원은 세대 조건이 확인 필요로 바뀐다.
  - **부모 범위:** 부모가 안 계신 회원은 부모 범위 공고에서 계속 확인 필요로 남는다. 따로 사는 부모를 카드로 더하지 않는 사람도 같다.
  - **OTHER 행과 `HOUSEHOLD_MEMBER` 범위:** 따로 등록한 OTHER 행은 이 범위에 들지 않는다. 같은 등본 OTHER는 행이 안 만들어져 자리표시로 처리된다.
  - **5-2와 따로 사는 배우자:** 티켓대로 포함했다. 5-2가 같은 등본만 묻는다면 잘못된 지원 가능이 될 수 있다(위 신혼 프로필). 문구 확인은 은진님께 요청이 필요하다.
  - **`UNSUPPORTED|`:** S15P31A303-461이 접두어 처리를 지울 때 이 티켓의 처리도 함께 본다.
