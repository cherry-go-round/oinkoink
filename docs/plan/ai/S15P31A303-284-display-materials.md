# S15P31A303-284 — 판정 응답 display 재료 보강(in·표 기준값·경로 식별 조건)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-284
- 브랜치: `feat/S15P31A303-284-display-materials`
- 완료 기준:
  - [ ] in·단일 비교·lookup 기준값의 display 재료가 응답에 나오고, 단위 테스트가 통과한다
  - [ ] NO_MATCH(유형 구분 조건 NOT_MET) 경로의 identification에 조건 재료가 나오고, 테스트가 통과한다
  - [ ] 바뀐 계약에 맞춰 182 정답 JSON·judgment_api fixture를 고치고, 기존 테스트가 통과한다
  - [ ] Java DTO(-274) 담당 석호에게 계약 변경을 알린다
  - [ ] 리뷰를 마치고 develop에 Merge한다

## 왜 필요한가

명세(`docs/api/notice-analysis-api.md` 3장·4장 `blockingConditions`·5장 `conditions`)는 BE가 판정 응답 display를 거의 그대로 `comparison`·`parts[]`로 옮긴다는 전제다. 지금 엔진은 `in` 조건의 기준값, 비교가 하나인 규칙의 `field`·`agg`, 기준표 출처(`ref`), NO_MATCH 신청 구분의 걸린 조건 재료를 내지 않아 -355(A1)·-251(A3)이 채울 값이 없다.

## 계약 변경 — 모두 칸 추가(기존 칸 이름·뜻은 그대로)

Java 판정 클라이언트는 모르는 칸을 무시한다(`JudgmentJsonMapper`의 `FAIL_ON_UNKNOWN_PROPERTIES` 끔). 그래서 이 변경으로 지금 BE가 깨지지 않고, 새 칸은 -355에서 Java DTO에 더해 읽는다.

| 모델 | 추가 칸 | 뜻 | 명세 대응 |
| --- | --- | --- | --- |
| `Threshold` | `ref: ThresholdRef \| None` | 기준값이 기준표에서 왔을 때 `{lookup_table_id, axes, source_label}`. `axes`는 축 이름 → 판정에 쓴 축 값(예: `{"household_size": 3}`). 기준표가 아니면 `null` | `threshold.ref` |
| `Display` | `field: str \| None`, `agg: "sum"\|"max"\|"min"\|None` | 비교가 하나인 규칙의 대표 비교 칸·집계. 비교가 여럿이면 지금처럼 `parts[]`에만 있고 이 둘은 `null` | `comparison.field`·`aggregate` |
| `Condition` | `topic_code: str` | 대상 항목 코드(명세 `itemCode`). `Rule.topic_code`가 생기면 그 값, 그전에는 `natural_key` 마지막 조각. `UNSUPPORTED` 규칙(`natural_key` = `UNSUPPORTED\|{조항 id}`)은 `OTHER_UNSUPPORTED`(-352 재현 답변) | `itemCode` |
| `Identification` | `display: Display \| None` | 유형 구분 조건(`type_condition`)의 재료. `subject_label`·`source_label`은 신청 구분 원문 표기(`ApplyTrack.source_label`), 나머지는 규칙 display와 같은 방식. 유형 구분 조건이 없으면 `null` | `blockingConditions[]` |

그리고 `in` 조건: 비교 하나든 `parts[]` 안이든 `threshold = {op: "in", value: [...], unit: null}`, `user_value`는 비교에 쓴 사용자 값.

`ENGINE_VERSION`은 올리지 않는다. 칸만 더하고 판정 결과는 그대로라, 재사용 키(-236)가 바뀌어 기존 판정 기록을 버릴 이유가 없다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/contract.py`: `ThresholdRef` 추가, `Threshold.ref`, `Display.field`·`agg`, `Identification.display`
- `ai/src/oinkoink_ai/judgment/display.py`
  - `InNode` 처리(단일·`parts[]`)
  - 단일 비교에 `field`·`agg` 채우기(`_build_part`의 칸 이름 읽기를 함께 씀)
  - 기준값 피연산자가 `LookupOperand`면 `ref` 채우기(축 값은 `resolve_operand`로 판정 때와 같게 계산, 표 이름은 `ctx.find_table(...).source_label`)
  - 유형 구분 조건용 display를 만드는 함수 추가(규칙 대신 조건식·신청 구분을 받음)
  - docstring 정정: "문장은 Java가 정해진 틀로 만든다" → "Java는 재료를 넘기고 FE가 문장을 만든다"
- `ai/src/oinkoink_ai/judgment/identify.py`: `Identification.display` 채우기
- `ai/tests/judgment/test_engine.py`: 단위 테스트 추가 — `in` 단일·`parts[]`, 단일 비교 `field`·`agg`, lookup `ref`(축 값·표 이름), NO_MATCH 신청 구분의 `identification.display`, 유형 구분 조건이 없으면 `null`. 기존 제주 샘플·인라인 번들 방식을 따른다
- `ai/tests/fixtures/judgment_cases/*.json`, `ai/tests/fixtures/judgment_api/*.expected.json`: display·identification은 정답 비교 칸이 아니라 지금은 고칠 것이 없을 것으로 본다. 테스트를 돌려 깨지는 게 있으면 그때 고친다
- `docs/plan/ai/S15P31A303-270-judgment-engine-design.md` D18: 같은 문구 정정 + 추가 칸 한 줄(설계 기록이 지금 계약과 어긋나지 않게)

## 검증 — 단계 → 확인 방법

- 새 재료 → `uv run pytest tests/judgment` 새 테스트 통과
- 기존 계약·정답 → `uv run pytest` 전체 통과(182 정답·judgment_api·DB 테스트 포함. DB 테스트가 환경 때문에 건너뛰어지면 그대로 기록)
- CI와 같은 검사 → `uv run ruff check .`, `uv run ruff format --check .`

## 하지 않을 것

- Java DTO·BE 응답 변경(-355·-251에서 새 칸을 읽는다)
- 만 나이 값, 가점 항목 만점·사유(-275)
- 노션 [183] 판정 계약 5.1의 문구 정정: 노션 문서라 저장소에서 고칠 수 없다. 고칠 문장을 결과 문서에 적어 드린다
- 추출 스키마 변경(`Rule.topic_code`·전환 대상 ID 등, 재현 담당)

## 열린 질문

11/02 사용자 확인: 1은 넣고 진행(범위 늘림), 2는 결정안대로 유형 구분 조건이 있으면 항상 채운다.

1. **`Condition.topic_code`를 이 티켓에 넣을까요?** 재현 님 답변(-352)대로 판정 응답 `Condition`에 `topic_code`를 실으면 -355·-251이 `natural_key`를 다시 자를 필요가 없어요. 지금 `Rule`에는 이 칸이 없어서(추출이 `Rule`에 칸을 더하는 건 재현 담당), 넣는다면 엔진은 `Rule.topic_code`가 생기면 그 값을, 없으면 `natural_key` 마지막 조각을 쓰게 할게요. 티켓의 "범위 밖: 화면용 대표 항목 코드(칸이 생긴 뒤 따로)"와 겹쳐서, 넣으려면 범위를 늘리는 거예요.
2. **`identification.display`를 언제 채울까요?** 결정안은 유형 구분 조건이 있으면 결과와 상관없이 항상 채우는 거예요(BE가 `NO_MATCH`일 때만 `blockingConditions`로 옮김). `NO_MATCH`일 때만 채우는 쪽도 가능해요.
