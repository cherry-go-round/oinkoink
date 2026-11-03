# S15P31A303-386 — 판정 엔진 적용 대상 조건(applies)과 unit_attr

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-386
- 브랜치: `feat/S15P31A303-386-applies-unit-attr` (develop `f80b87d`에서 분리, 커밋 전 `af228be`로 올림)
- 계획서: [S15P31A303-386-applies-unit-attr.md](../../plan/ai/S15P31A303-386-applies-unit-attr.md)
- 한 줄 요약: 판정 엔진이 임대조건·일정 행의 `applies`를 낸다. 조건식이 있으면 조건식으로, 없으면 `RANK`·`INCOME` 키로 판단한다. 모집단위 칸(`unit_attr`)을 읽는 규칙은 모집단위마다 다시 계산해 n/m이 갈린다. A17 `appliesToMe`는 -299에서 연결해 둔 그대로 채워진다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/applies.py`(새) | `list_applies`: 조건식 → 키 해석(`RANK`·`INCOME`), `ALL`·그 밖 키는 싣지 않음 |
| `judgment/engine.py` | 모집단위별 계산(`_judge_units`·`_pick_unit`·`_list_unit_results`), 응답 `applies`, `ENGINE_VERSION` `0.3.0` |
| `judgment/context.py` | 판정 중인 모집단위(`current_unit`·`with_unit`·`find_recruit_unit`) |
| `judgment/operands.py` | `unit_attr` 피연산자 |
| `judgment/evaluate.py` | `uses_unit_attr` |
| `judgment/rank.py`·`points.py` | 기준 순위 `find_base_rank`를 가점에서 옮겨 함께 씀 |
| `ai/tests/judgment/test_applies.py`(새) | 순위 키·소득 키·조건식 우선·모르는 키, 모집단위별 결과·n/m·고른 모집단위·칸 값 없음 (7건) |
| `ai/tests/fixtures/judgment_cases/README.md` | 정답 칸 안내 |
| `backend/.../RentApplicabilityServiceTest` | 엔진이 낸 `applies` JSON → A17 해당 여부 |
| `backend/src/main/resources/application.yml` | `engine-version` 기본 `0.3.0` |
| 명세 A17 BE 구현 한 줄, 변경 이력 | 키 해석 규칙 |

## 3. 코드

계획서 열린 질문 1~5는 추천안대로 했다(11/03).

- **명세 재점검**: Drive 「FE-BE API 명세서(11/02)」(노션 11/02 16:23)는 지난 확인과 같다. A17 `condition.key`는 추출 `applies_if_key`이고 `appliesToMe`는 판정 기록 `applies`다.
- **키를 읽는 이유**: 추출 지시는 조건식을 만들지 않고 짧은 키만 쓴다(샘플 4건 모두 조건식 없음). 조건식이 생기면 조건식이 먼저다.
- **`RANK=…`**: 그 행 신청 구분의 기준 순위(-275 가점과 같은 함수: 고른 순위 → 예상 순위). 모르면 UNKNOWN + `rank`. 행에 신청 구분이 없으면 내 신청 구분(없으면 공고 대표)의 순위.
- **`INCOME=…`**: 본인 월소득 > 0이면 PRESENT, 0이면 NONE. 미입력·모름이면 UNKNOWN + `monthly_income`.
- **싣지 않는 행**: `ALL`, 사람 조건이 아닌 키(`CHANNEL`·`OWNER`), 값이 맞지 않는 키(`RANK=A`). A17은 `null`이다.
- **모집단위별 계산**: 그 신청 구분 규칙 중 하나라도 `unit_attr`를 읽으면 모집단위마다 규칙을 다시 평가·결합해 `units[]`를 낸다. 신청 구분 결과·조건·순위·가점·물을 칸은 고른 모집단위(`selected.recruit_unit`), 없으면 결과가 가장 좋은 모집단위로 계산한 것이다. `unit_attr` 규칙이 없으면 예전처럼 한 번만 계산한다(182 정답 그대로).
- **BE**: 코드는 바꾸지 않았다. -299 `RentApplicabilityService`가 이미 `applies`를 읽는다.

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- Java 본 코드 변경은 없다(설정 값 1줄). 테스트는 엔진 JSON을 그대로 문자열로 두어, 어떤 응답이 A17로 이어지는지 한눈에 보이게 했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/judgment -q` (`ai/`) | 성공. 198건(새 `test_applies.py` 7건 포함) |
| `uv run ruff check src tests`, `uv run ruff format --check src tests` (`ai/`) | 성공 |
| `uv run pytest -q` (`ai/` 전체, develop `af228be`로 올린 뒤) | 성공. 938건, 건너뜀 35 |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬) | 성공. checkstyle·NullAway 컴파일·테스트 316건(실패 0, 건너뜀 0). develop `af228be`로 올린 뒤 다시 실행: 338건(실패 0, 건너뜀 0) |
| 샘플 `applies` | 제주 U4-01(2순위): `RANK=1` FALSE·`RANK=2,3` TRUE, 1순위를 고르면 `RANK=1` TRUE, U4-02(순위 모름): 둘 다 UNKNOWN + `rank`. 행복주택 MT-01(본인 소득 280만): `INCOME=PRESENT` TRUE·`NONE` FALSE, 소득 0이면 반대, 미입력·모름이면 UNKNOWN + `monthly_income`. 신청 일정(`CHANNEL`)은 싣지 않음 |
| n/m | 행복주택 청년 경로에 테스트용 `unit_attr: name` 규칙: 모집단위 2곳 중 1곳만 지원 가능 → 1/2, 신청 구분 결과는 지원 가능. 다른 모집단위를 고르면 지원 불가 |
| A17까지 | 엔진이 낸 `applies` JSON을 `RentApplicabilityService`에 넣어 `appliesToMe`·`missingFields` 확인 |
| 공주 국민임대(-341) 실데이터 키 | 확인하지 못했다. 재현님 재적재 전이다 |
| 화면 실 API | 하지 않았다. 로그인 회원·프로필 저장(-281)과 배포가 필요하다 |

- 생략·실행 불가 항목과 이유: 공주 공고 키 확인·화면 실 API(위)
- 최신 기준 브랜치 반영 여부: 작업 중 develop에 -238(판정 정답 테스트)·-381(보증금 전환)이 들어와 `af228be`로 올렸다(정답 README·명세가 겹쳤지만 충돌 없음). 올린 뒤 판정 테스트·백엔드 빌드·AI 전체 테스트를 다시 돌렸다

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(전달 전)
- 남은 작업·위험:
  - 실제 공고에 `unit_attr` 규칙·조건식 `applies_if`가 아직 없어 테스트용 데이터로만 확인했다
  - 키 목록이 정해지지 않았다(명세 A17 추가 확인, AI 추출). 사람 조건 키가 새로 나오면 해석표에 더해야 한다
  - A16 일정 `condition`은 명세상 늘 `null`이라, 엔진이 일정 `applies`를 내도 화면에는 나오지 않는다
  - 엔진 버전이 `0.3.0`이 되어 개발 서버 `JUDGMENT_ENGINE_VERSION`을 따로 두었다면 맞춰야 한다
- 전달 상태: 미커밋, 미push, MR 없음.
