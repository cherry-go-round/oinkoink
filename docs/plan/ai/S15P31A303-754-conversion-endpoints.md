# S15P31A303-754 — [AI][NTC] 임대 조건 보증금 전환 끝점을 증액·감액 방향별로 추출

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-754 (뒤 작업: S15P31A303-755 BE)
- 브랜치: `feat/S15P31A303-754-conversion-endpoints` (`origin/develop` e8f62e7c 기준)
- 크기: 보통(추출 스키마 칸 추가·지시문·재추출 모양, BE 계약은 -755)
- 완료 기준:
  - [ ] 임대 조건 스키마·추출 프롬프트가 증액 끝점과 감액 끝점(보증금·월임대료)을 나눠 담는다
  - [ ] N-LH-2015122300020958 16A에서 증액 26,080,000 / 감액 4,080,000이 각 칸에 들어간다(로컬 추출 확인 → 11/13 변경: 배포 뒤 서버 `reextract`로 확인)
  - [ ] BE 영향과 재추출 대상·비용을 계획서에 적는다(이 문서)
  - [ ] AI 테스트가 통과한다

## 왜 필요한가

LH 행복주택처럼 「최대 전환 시」 표에 행마다 증액·감액 금액이 함께 있는 공고가 있다. 예를 들어 16A 행은 「증액 +5,000,000 시 26,080,000 / 64,590」, 「감액 −17,000,000 시 4,080,000 / 139,170」이다. 그런데 임대 조건에는 끝점 칸이 하나(`max_conversion_deposit`·`max_conversion_rent`)뿐이다.

전환 규칙은 이런 공고에서 두 방향 모두 `limit.kind = TABLE`이다(지시문: 비율 문장 없이 표뿐이면 TABLE). 그래서 BE는 끝점 하나를 양쪽에 쓰게 되고, 반대 방향은 음수 한도가 되어 A18이 `RULE_INCOMPLETE`로 끝난다.

11/13 서버 DB(읽기, 현재 버전 기준) 확인 결과:
- 감액 한도가 `TABLE`인 공고는 28건이다(LH 26, GH 1 등). 증액 한도 `TABLE`은 30건이다.
- 이 28건에서 값이 있는 임대 조건 323행의 끝점 칸은 증액 끝점 64행, 감액 끝점 175행, 비어 있음 84행이다.
- 같은 공고 안에서도 행마다 어느 쪽을 넣었는지 섞여 있다. 칸 이름(「최대 전환 시」)만으로는 어느 끝점인지 정해지지 않기 때문이다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/schema/models.py`(`RentCondition`)
  - 감액 끝점 `min_conversion_deposit`·`min_conversion_rent`(int | None)를 더한다.
  - 설명에 `max_conversion_*`는 보증금을 가장 많이 올린 때(증액 끝점), `min_conversion_*`는 가장 많이 내린 때(감액 끝점)라고 적는다.
  - 칸 이름은 열린 질문 1.
- `ai/src/oinkoink_ai/extract/llm_models.py`(`LLMRentCondition`): 같은 두 칸(문자열)을 더한다.
- `ai/src/oinkoink_ai/extract/prompts.py`
  - 데이터 지시 `rent_conditions`에 한 줄을 더한다. 「최대 전환 시」 표나 문장에 증액(보증금↑·월임대료↓)과 감액(보증금↓·월임대료↑) 금액이 함께 있으면, 증액 쪽 끝 금액은 `max_conversion_*`, 감액 쪽 끝 금액은 `min_conversion_*`에 쓴다. 한쪽만 있으면 그쪽 칸만 쓰고, 증감액(+5,000,000)이 아니라 전환한 뒤의 보증금·월임대료를 쓴다.
  - `PROMPT_VERSION`을 올리고 머리말 이력에 `754-v1` 한 줄을 남긴다.
- `ai/src/oinkoink_ai/extract/convert_data.py`: 새 칸을 정수로 옮긴다.
  - 방향이 뒤집힌 값은 서로 바꾼다. 「증액 끝 보증금 < 기본 보증금」이면 감액 쪽으로 보고, 반대도 같다. 칸 설명을 지키지 못한 LLM 출력을 흡수하려는 것이다.
- `ai/src/oinkoink_ai/validate/checks.py`: ③ 금액 근거 확인에 새 칸 두 개를 더한다(근거 원문에 그 숫자가 있는지).
- `ai/src/oinkoink_ai/evaluation/extraction_check.py`: 비교 칸에 새 칸을 더한다.
- `ai/src/oinkoink_ai/validate/shapes.py`: 재추출 모양 `conversion_endpoint_split`을 더한다.
  - 조건: 그 공고의 전환 규칙에 한도가 `TABLE`인 방향이 있는데, 임대 조건 행에 그 방향 끝점이 없다.
  - 그 임대 조건이 나온 데이터 묶음만 다시 부른다(`reextract-plan`이 쓴다).
- 저장: `rental_terms`는 `payload_json`에 칸을 그대로 담아서(`store/rows.py`) 저장 코드는 바꾸지 않는다.
- 테스트: `ai/tests/extract/`(변환·방향 바꾸기), `ai/tests/validate/`(모양·금액 근거), 바뀐 LLM 출력 고정본(`tests/fixtures/llm_outputs/*.json`에 새 칸 `""`).

## BE 영향 (-755에서 한다)

- `NoticeQueryRepository.RentCondition.amounts`에서 새 칸을 읽는다.
- `DepositConversionService`가 증액 규칙에는 `max_*`, 감액 규칙에는 `min_*`를 넘긴다.
- 새 칸이 없는 옛 행은 끝점 하나를 기본 보증금과 비교해 방향을 정한다.
- 한 방향을 확정하지 못해도 다른 방향을 보여 준다(명세 A18 규칙 변경).
- A17 `maxConversion` 옆에 감액 끝점을 내린다.
- -755가 먼저 배포되면 재추출 전에도 끝점이 하나 있는 행(239행)은 그 방향 막대가 보인다.

## 재추출 대상·비용

- 대상은 위 28건(감액 한도 `TABLE`)이고, 증액만 `TABLE`인 공고까지 넣으면 최대 30건이다. 정확한 목록은 배포 뒤 서버에서 `reextract-plan --shape conversion_endpoint_split`으로 뽑는다.
- 부르는 묶음은 임대 조건이 나온 데이터 묶음만이다. 규칙·서류·전환 기준 묶음은 재생한다.
- 예상 크레딧: 구현 뒤 `reextract-plan` 출력(묶음 수·글자 수·어림 크레딧)으로 숫자를 내서, 돌리기 전에 승인받는다. GMS로 부르고(공고당 `--credit-limit` 기본 20000), 서버 실행·적재는 재현님이 한다.
- 로컬 확인(완료 기준 2): 11/13 변경. 묶음 원문·처리 기록이 서버 S3에만 있어 로컬에서 그 묶음을 다시 만들 수 없다(다시 만들려면 Upstage 파싱부터 해야 한다). 배포 뒤 재현님이 서버에서 이 공고만 `reextract-plan --ids NV-LH-2015122300020958-1 --shape conversion_endpoint_split`(0크레딧, 어림 크레딧 출력) → 승인 → `reextract --plan - --apply`로 확인한다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `cd ai && uv run pytest`(실제 명령은 `ai/README.md`·CI를 확인해 쓴다), `ruff`·타입 검사가 있으면 함께 돌린다.
- 지시문 → 고정 LLM 출력에 새 칸이 비어도 변환·검증이 통과하는지 확인한다.
- 로컬 추출 → N-LH-2015122300020958의 임대 조건 묶음을 다시 불러 16A 행이 `max=26,080,000/64,590`, `min=4,080,000/139,170`인지 본다(승인 뒤).
- 재추출 모양 → 저장된 결과 고정본에서 `conversion_endpoint_split`이 이 공고의 임대 조건 묶음을 고르는지 본다.

## 하지 않을 것

- BE 계산·A17/A18 계약 변경(-755)
- 서버 재추출·적재 실행(재현님, 승인 뒤)
- 전환 규칙(`conversion_rule`) 모양 변경. `TABLE`은 그대로 두고 끝점만 임대 조건에 나눠 담는다.
- 주택형 공통 ID(예원님 질문 2, 발표 뒤 논의)

## 열린 질문

1. 감액 끝점 칸 이름을 `min_conversion_deposit`·`min_conversion_rent`로 할까요?
   - 추천: 그렇게 합니다. 기존 `max_*`를 그대로 두면 BE·명세의 `maxConversion` 이름이 깨지지 않습니다.
   - 대안은 `increase_*`/`decrease_*`로 둘 다 새로 짓는 것이지만, BE·FE 이름까지 바꿔야 합니다.
