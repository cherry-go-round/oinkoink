# S15P31A303-284 — 판정 응답 display 재료 보강(in·표 기준값·경로 식별 조건)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-284
- 브랜치: `feat/S15P31A303-284-display-materials` (develop `59bf996`에서 분리)
- 계획서: [S15P31A303-284-display-materials.md](../../plan/ai/S15P31A303-284-display-materials.md)
- 한 줄 요약: 판정 응답에 FE 문장 재료를 더 실었다. 포함(`in`) 조건의 기준값, 비교가 하나인 규칙의 칸·집계, 기준표 출처(`threshold.ref`), 대상 항목 코드(`Condition.topic_code`), 유형 구분 조건의 재료(`identification.display`)다. 모두 칸 추가이고 판정 결과는 바뀌지 않는다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/contract.py` | `ThresholdRef` 추가. `Threshold.ref`, `Display.field`·`agg`, `Identification.display`, `Condition.topic_code` 추가. `Identification`은 `Display`를 쓰려고 `Display` 아래로 옮김 |
| `ai/src/oinkoink_ai/judgment/display.py` | `in` 처리, 단일 비교 `field`·`agg`, `ref`, `topic_code`, 유형 구분 조건 재료(`build_track_display`). 모듈 설명의 "문장은 Java가 만든다"를 "FE가 만든다"로 정정 |
| `ai/src/oinkoink_ai/judgment/identify.py` | `Identification.display` 채움 |
| `ai/tests/judgment/test_engine.py` | 단위 테스트 6건 추가, 기존 기대값 2건에 `ref: None`. MT 정답 비교에서 `identification.display`를 뺌 |
| `ai/tests/fixtures/judgment_cases/README.md` | 정답이 아닌 칸에 `topic_code`·MT `identification.display` 추가 |
| `docs/plan/ai/S15P31A303-270-judgment-engine-design.md` | D18 문구 정정과 추가 칸 |

계약에 더한 칸:

| 칸 | 값 |
| --- | --- |
| `Threshold.ref` | 기준값이 기준표에서 왔으면 `{lookup_table_id, axes, source_label}`. `axes`는 판정에 쓴 축 값(예: `{"household_size": 3}`). 아니면 `null` |
| `Display.field`·`agg` | 비교가 하나인 규칙의 사실 칸·집계. 비교가 여럿이면 `null`이고 `parts[]`에 있다 |
| `Condition.topic_code` | 대상 항목 코드. `natural_key` 마지막 조각, `UNSUPPORTED` 자리 규칙은 `OTHER_UNSUPPORTED` |
| `Identification.display` | 유형 구분 조건의 재료. `subject_label`·`source_label`은 신청 경로 원문 표기, `target`은 `SELF`, `base_date`는 공고일. 유형 구분 조건이 없으면 `null` |
| `in` 조건 | `threshold = {op: "in", value: [...], unit: null, ref: null}` |

## 3. 코드

- **칸만 더했다.** Java 판정 클라이언트는 모르는 칸을 무시한다(`JudgmentJsonMapper`의 `FAIL_ON_UNKNOWN_PROPERTIES` 끔). 그래서 지금 BE는 그대로 돌고, 새 칸은 -355·-251에서 Java DTO에 더해 읽는다. `Condition.topic_code`는 기본값 `None`이다. 엔진은 항상 채우지만, 칸이 없던 저장 응답·정답 JSON도 계약 모델을 통과해야 한다.
- **`ENGINE_VERSION`은 그대로 0.1.0이다.** 판정 결과가 같으니 재사용 키(-236)를 바꿔 기존 판정 기록을 버릴 이유가 없다.
- **사용자 값 쪽 찾기를 한 곳으로 모았다(`_find_user_operand`).** 단일 비교의 `field`와 `parts[]`의 `field`가 같은 규칙(기준값이 왼쪽이면 오른쪽이 사용자 값)으로 나오게 했다.
- **`ref` 축 값은 판정 때와 같은 방식으로 계산한다**(`resolve_operand`). 모르면 `null`이다. 제주 샘플 소득 비교는 `{"household_size": 3}`(본인 + 부모 2명)이다.
- **`topic_code`는 추출이 칸을 둘 때까지 임시다.** 재현 답변(-352)대로 추출이 `Rule.topic_code`를 두면 그 값을 쓰도록 바꿔야 한다. `_find_topic_code` 한 곳만 고치면 된다.
- **`identification.display`는 결과와 상관없이 채운다**(계획서 열린 질문 2). NO_MATCH일 때 `blockingConditions`로 옮기는 건 BE가 한다.
- **MT 정답 비교에서 `identification.display`를 뺐다.** 조건 `display`처럼 정답 칸이 아니라 단위 케이스로 본다. 그래서 182 정답 JSON과 judgment_api fixture는 고칠 것이 없었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` (`ai/`) | 통과 |
| `uv run ruff format --check .` (`ai/`) | 통과(152 files already formatted) |
| `uv run pytest -q` (`ai/`) | 723 passed, 33 skipped. 새 단위 테스트 6건 포함 |

- 생략·실행 불가: 33건은 `TEST_DATABASE_URL`이 없어 건너뛰었다(로컬 Docker PostgreSQL 필요한 DB 테스트, `tests/api/test_judgments_db.py`·`test_batches.py`·`tests/store/test_bundle_store_db.py` 등). 이번 변경은 DB 저장 모양을 바꾸지 않는다.
- 최신 기준 브랜치 반영: develop `59bf996`에서 분리했고 그 뒤 develop 변화는 커밋 전에 다시 확인한다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] Java DTO(-274) 담당 석호에게 계약 변경 알림: 하지 않았다. 새 칸은 -355에서 지영이 Java DTO에 더할 예정이라, 석호에게 알릴지는 사용자가 정한다.
- [ ] 리뷰·develop Merge: 아직이다.

그 밖:

- 노션 [183] 판정 계약 5.1의 "문장은 Java가 만든다"는 저장소 밖이라 고치지 않았다. 고칠 문장: "엔진은 재료만 내고, Java는 재료를 넘기며 FE가 문장을 만든다."
- `topic_code`는 `natural_key` 마지막 조각이라, 추출이 `Rule.topic_code`를 두면(재현) `_find_topic_code`를 그 값으로 바꿔야 한다.
- `in` 조건의 값이 코드(`UNIVERSITY` 등)면 FE가 표기로 바꾼다(명세 4장).
- 지금 추출 샘플 4개는 `type_condition`이 모두 비어 있어서, 실제 응답의 `identification.display`는 대부분 `null`이다(MT 정답처럼 유형 구분 조건이 채워진 경우에만 나온다).

전달 상태: 미커밋, 미push, MR 없음.
