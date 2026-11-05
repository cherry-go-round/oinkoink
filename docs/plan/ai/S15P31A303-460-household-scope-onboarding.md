# S15P31A303-460 — 세대범위 판정을 온보딩 세대 답과 세대원 행에 맞추기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-460
- 브랜치: `fix/S15P31A303-460-household-scope-onboarding`
- 완료 기준:
  - [ ] 티켓 사례 A·D·F가 MET으로 나오지 않는다(테스트)
  - [ ] 5-2 아니요·예·모름·미입력, 같은 등본·MANUAL 행, 배우자 사례 테스트 통과
  - [ ] 182 정답·엔진 테스트 통과, 평가셋 재실행에서 잘못된 지원 가능 0
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

엔진은 세대범위에 든 사람이 0명이면 「전원」 조건을 충족으로 본다. S15P31A303-402 뒤 실제 회원 요청에서는 「행이 아직 없음」과 「사람이 없음」이 같은 결과가 된다. 5-2 답(`household_member_owns_house`)도 엔진이 읽지 않는다. 잘못된 지원 가능이 나올 수 있다.

develop(`2eddf49`, 엔진 0.5.1)에서 직접 돌린 결과다. 범위는 본인·부모·계부모다.

| 상황 | 결과 |
| --- | --- |
| A. 세대원 행 없음, 5-2 예, 부모 2명 | MET(잘못됨) |
| B. 부모 행 있음, 주택 있음 | NOT_MET |
| C. 부모 행 있음, 주택 칸 없음 | NEEDS_INPUT |
| F. 계부모가 OTHER 행, 주택 있음 | MET(잘못됨) |

티켓 사례 D(판정 불가 칸, 행 없음)는 범위에 본인이 있으면 NEEDS_REVIEW로 재현되지 않았다. 본인이 읽혀서다. 본인 없는 범위(제주 `B07-01` 모양)로 시험에 넣는다.

## 설계

### 1. 5-2로 주택 칸 채우기

세대원 칸 `owns_house`를 읽을 때 그 사람의 값이 없으면 5-2 답으로 정한다. 사람의 답이 있으면(값·모름) 그 답이 먼저다.

| 5-2 | 같은 등본 행(`is_resident_together` = true), 답이 없는 배우자 |
| --- | --- |
| 아니요 | 주택 없음 |
| 예 | 사람별로 묻는다(지금과 같음) |
| 모름 | 모름 → NEEDS_REVIEW |
| 미입력 | 빠진 칸은 `household_member_owns_house` → 5-2를 묻는다 |

MANUAL 행(같은 등본 아님)과 같은 등본 여부를 모르는 행은 채우지 않고 사람별로 묻는다. 5-2가 해당 없음이면 함께 등록된 사람도 배우자도 없는 경우라 채울 대상이 없다.

### 2. 빈 세대범위: 없는 사람을 「포함 여부 모름」으로

세대범위의 사람을 고를 때 온보딩 답과 행을 맞춰 보고, 모자란 만큼 자리표시 사람을 `uncertain`에 더한다(모름 → NEEDS_REVIEW, 다시 묻지 않음). 기존 `_evaluate_quantify`·`_resolve_agg`가 이 목록을 이미 처리한다. 그래서 5-2 아니요로 주택을 알 수 있으면 「전원 무주택」은 막지 않고, 소득 합산은 막는다.

| 세대범위 관계 | 모자란 사람 |
| --- | --- |
| `PARENT` | `co_registered_counts`의 PARENT보다 같은 등본 행이 적은 수 |
| `HOUSEHOLD_MEMBER` | GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD 인원보다 행이 적은 수 |
| `HOUSEHOLD_MEMBER`·`OTHER` | `co_registered_relations`에 OTHER가 있는데 행이 없을 때 1자리 |
| 위 모두 | 1-4 또는 관계·인원이 「모름」일 때 1자리 |
| 부모 범위의 `PARENT` | 부모 행이 하나도 없을 때 1자리(아래) |
| `STEP_PARENT` | OTHER 행을 포함 여부 모름으로 둔다(사례 F) |

1-4가 「없음」이고 부모 범위가 아니면 자리표시를 만들지 않는다. 혼자 사는 회원(qx12 등)의 「세대 전원 무주택」은 지금처럼 본인만 보고 통과한다.

**부모 범위 판별(열린 질문 1):** 티켓의 「등본과 상관없는 부모 범위」를 관계로 가른다. 범위의 관계가 `SELF`·`PARENT`·`STEP_PARENT`뿐이면 부모 범위다. 구성원 조건이 없는 `PARENT`로는 가를 수 없다. 개발 DB 공개 차수의 세대구성원 범위(김제 `B01-01`, 익산 `B08-01`, 일반매입 `B03-01`)도 `PARENT`에 조건이 없기 때문이다. 조건 유무로 가르면 이 공고들에서 혼자 사는 회원이 모두 확인 필요가 된다.

### 3. 판정 불가 칸

구성원 조건이나 `where`·`agg.member`가 `UNSUPPORTED|` 칸을 읽으면 사람이 0명이어도 판정 불가다(사례 D). 행이 있으면 지금처럼 사람별로 계산한다.

### 4. 엔진 버전

`ENGINE_VERSION`을 올리고 BE `oinkoink.judgment.engine-version`을 같이 올린다. 계약 칸은 바꾸지 않는다. BE는 `person.facts`에 1-4·5-2 답과 `co_registered_counts`(관계 코드 MAP)를 이미 싣는다(`MemberProfileSnapshotReader`).

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/context.py`: `list_member_subjects`에서 5-2 답을 사람에 붙이고, `Subject.get_fact`가 `owns_house`를 읽을 때 쓴다.
- `ai/src/oinkoink_ai/judgment/household.py`: `list_scope_members`에 자리표시 사람, `STEP_PARENT`의 OTHER 행, 판정 불가 구성원 조건.
- `ai/src/oinkoink_ai/judgment/evaluate.py`, `ai/src/oinkoink_ai/judgment/operands.py`: 판정 불가 칸을 읽는 `where`·`agg`는 사람이 0명이어도 판정 불가.
- `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml`: 엔진 버전.
- `ai/tests/judgment/test_household_scope.py`(새 파일): 사례 A~F, 5-2 네 상태, 같은 등본·MANUAL·배우자, 인원 모름, OTHER, 부모 범위, 혼자 사는 회원.
- `ai/tests/fixtures/judgment_cases/`, `ai/tests/fixtures/judgment_api/`, `ai/eval/cases/`: 결과가 바뀌는 사례만 고치고, 왜 바뀌는지 결과 문서에 적는다.
- `ai/eval/README.md`: 평가 요청에 1-4 답을 넣는다는 설명.
- `docs/result/ai/S15P31A303-460-household-scope-onboarding.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

GMS·Upstage를 부르지 않는다. 0크레딧이다.

- 코드 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`.
- 정답 → 바꾸기 전 develop의 정답 결과와 비교해, 바뀐 조건이 모두 이 티켓 때문인지 스크립트로 본다.
- 평가셋 → `uv run python -m oinkoink_ai.evaluation`으로 전후 비교. 잘못된 지원 가능 0, 든든주택·국민임대가 합격을 유지하는지 본다. 공개 차수는 읽기만 한다.
- 혼자 사는 회원 → qx12 프로필 모양으로 김제·공주·익산·든든주택을 판정해 결과가 그대로인지 본다.
- BE → `backend/`에서 `./gradlew test --tests '*Judgment*'`로 버전 설정을 본다. Docker가 꺼져 있으면 실행 불가로 적는다.

## 하지 않을 것

- 세대원 행 만들기(S15P31A303-455), 사람별 소득·자산·자동차·주택 칸(S15P31A303-456), 계산 칼럼(S15P31A303-416), 추출 지시(S15P31A303-415).
- 판정 개방 변경과 개발 DB 쓰기.

## 배포

행이 없으면 채울 것이 없어 먼저 내도 안전하다. S15P31A303-455와 같이 또는 먼저 배포한다. 배포 뒤 455 전까지 함께 등록된 사람이 있는 회원은 세대 조건이 확인 필요로 바뀐다. 잘못된 통과를 막는 대신 생기는 변화라, 프론트에서 그 계정으로 확인하는 분께 먼저 알린다.

## 열린 질문

1. **부모 범위를 관계로 가를까요?** **추천: 관계가 `SELF`·`PARENT`·`STEP_PARENT`뿐이면 부모 범위로 봅니다.** 위 공개 차수에서 혼자 사는 회원을 막지 않습니다. 부모가 안 계신 회원은 부모 범위 공고에서 계속 확인 필요로 남습니다.
2. **1-4에 답이 없는 요청(온보딩 전)은 어떻게 할까요?** 지금은 칸이 없으면 사람이 없다고 봅니다. **추천: 1-4를 빠진 칸으로 내서 입력 필요로 둡니다.** 잘못된 통과를 막습니다. 정답·평가셋 요청에는 대부분 이 칸이 없어, 함께 고칩니다.
3. **5-2 아니요에 따로 사는 배우자도 포함할까요?** 티켓은 포함으로 보고, 5-2가 기혼이면 나오는 것(`shown_when`)이 근거입니다. 문구는 「본인 외 세대구성원 주택」이라 원문으로 확인이 필요하고, 저는 「온보딩 UX 최종안」을 읽지 못했습니다. **추천: 티켓대로 포함하고 은진님께 확인합니다.**

## 정한 것

- 위 1·2번은 추천안으로, 3번은 티켓대로 구현했다(11/05 재현님). 3번은 은진님 확인이 남았다.
- S15P31A303-392 머지 뒤 그 위로 옮기고 엔진을 0.6.1로 올렸다.
