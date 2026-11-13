# S15P31A303-754 — [AI][NTC] 임대 조건 보증금 전환 끝점을 증액·감액 방향별로 추출

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-754 (뒤 작업: S15P31A303-755 BE)
- 브랜치: `feat/S15P31A303-754-conversion-endpoints`
- 계획서: [S15P31A303-754-conversion-endpoints.md](../../plan/ai/S15P31A303-754-conversion-endpoints.md)
- 한 줄 요약: 임대 조건에 감액 끝점 칸(`min_conversion_deposit`·`min_conversion_rent`)을 더했다. 데이터 지시문이 「최대 전환 시」 증액·감액 끝점을 나눠 쓰게 했고, 변환이 방향이 뒤집힌 끝점을 바로잡는다. 기존 공고는 재추출 모양 `conversion_endpoint_split`으로 다시 부를 묶음을 고른다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/schema/models.py` | `RentCondition.min_conversion_deposit`·`min_conversion_rent`. `max_*`는 증액 끝, `min_*`는 감액 끝 |
| `ai/schema/extraction-result-1.5.schema.json` | 위 칸을 반영해 다시 만들었다(`schema.export.run`) |
| `ai/src/oinkoink_ai/extract/llm_models.py` | `LLMRentCondition`에 같은 두 칸(기본 `""`) |
| `ai/src/oinkoink_ai/extract/prompts.py` | 데이터 지시 `rent_conditions`에 끝점 나누기 한 단락, `PROMPT_VERSION` 487-v1 → 754-v1, 머리말 이력 |
| `ai/src/oinkoink_ai/extract/convert_data.py` | `parse_conversion_endpoints`: 끝점 두 쌍을 기본 보증금과 비교해 증액·감액 칸에 놓는다 |
| `ai/src/oinkoink_ai/validate/checks.py` | ③ 금액 근거 확인에 새 칸 |
| `ai/src/oinkoink_ai/evaluation/extraction_check.py` | 금액 비교 칸에 새 칸 |
| `ai/src/oinkoink_ai/validate/shapes.py`·`README.md` | 재추출 모양 `conversion_endpoint_split`, `has_conversion_endpoint` |
| `ai/tests/extract/test_data_extract.py` | 끝점 나누기 4가지(그대로·감액 끝이 증액 칸에·뒤바뀜·없음) |
| `ai/tests/extract/test_rules.py` | 지시문 754-v1 문구와 버전 |
| `ai/tests/validate/test_shapes.py` | 모양이 고르는 행과 묶음, 비율 한도만 있을 때 고르지 않음, 등록부 |

## 3. 코드

- **칸 이름**
  - 기존 `max_conversion_*`를 증액 끝(보증금을 가장 많이 올린 때)으로 고정했다.
  - 감액 끝은 `min_conversion_*`로 새로 두었다. BE·명세의 `maxConversion` 이름을 깨지 않으려는 것이다(계획서 열린 질문 1 추천안).
- **지시문**
  - 끝점은 증감액(+5,000,000)이 아니라 전환한 뒤의 금액으로 쓰게 했다.
  - 화성동탄2 A4-1 16A 원문을 예로 들었다. 한쪽만 있으면 그쪽 칸만 쓴다.
- **변환에서 방향 바로잡기**
  - 지금 DB는 같은 공고 안에서도 끝점 칸에 증액 끝과 감액 끝이 섞여 있다(323행 중 증액 64·감액 175).
  - 그래서 LLM이 칸을 바꿔 쓰더라도 기본 보증금보다 크면 증액, 작으면 감액 칸에 놓는다.
  - 두 쌍이 같은 쪽으로 몰리면 뒤에 온 쌍을 반대 칸에 둔다. 보증금 끝점이 기본 보증금과 같거나 비교할 수 없으면 받은 칸 그대로다.
- **옛 처리 기록 재생**: `LLMRentCondition`의 새 칸은 기본값 `""`라, 새 칸이 없는 옛 LLM 출력도 형식 검사를 통과한다(`reextract` 재생).
- **재추출 모양**
  - `conversion_endpoint_split`은 공고의 전환 규칙에 한도가 `TABLE`인 방향이 있는데, 데이터 묶음 임대 조건 행에 그 방향 끝점이 없을 때 그 묶음을 고른다.
  - 끝점은 칸 이름이 아니라 기본 보증금과의 크기로 본다(옛 결과 대응).
  - 주택별 임대 조건(`RC-{조항}`)은 묶음이 없어 보지 않는다. `ShapeHit.rule_id`에는 임대 조건 id가 들어간다.
- **스키마 버전**: 칸이 늘어나기만 해서 1.5 그대로 두고 JSON 스키마 파일만 다시 만들었다.
- **저장**: `rental_terms.payload_json`이 칸을 그대로 담아서(`store/rows.py`) 저장 코드는 바꾸지 않았다. BE는 새 칸을 -755에서 읽는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | All checks passed |
| `uv run ruff format --check .` | 295 files already formatted |
| `uv run pytest -q` | 2511 passed, 57 skipped |
| 서버 DB 읽기(11/13, 원인·대상 확인) | 이 공고 전환 규칙 2개 모두 `TABLE`. 감액 한도 `TABLE` 공고 28건, 값 있는 임대 조건 323행(증액 끝 64·감액 끝 175·없음 84) |

- 생략·실행 불가 항목과 이유:
  - 완료 기준 2(16A 실제 추출 확인)는 로컬에서 하지 못했다.
  - 이 공고의 묶음 원문과 처리 기록이 서버 S3에만 있고, 로컬에서 다시 만들려면 Upstage 파싱부터 해야 한다.
  - 계획서를 고쳐 배포 뒤 서버에서 확인하기로 했다(아래 5절).
  - GMS·Upstage 호출은 하지 않았다(0크레딧).
- 최신 기준 브랜치 반영 여부: `origin/develop` 921d72bf로 rebase했다. 그사이 바뀐 것은 FE(-735)뿐이라 `ai/` 검사는 다시 돌리지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 2(16A 실제 추출). 배포 뒤 재현님이 서버에서 다음 순서로 확인한다.
  1. `reextract-plan --ids NV-LH-2015122300020958-1 --shape conversion_endpoint_split`(0크레딧, 묶음 수·어림 크레딧)
  2. 크레딧 승인
  3. `reextract --plan - --apply`
  4. 16A 행의 `max/min_conversion_*` 확인
- 남은 작업·위험:
  - 서버 재추출 대상은 감액 한도 `TABLE` 공고 28건(증액 `TABLE`까지 최대 30건)이다. `reextract-plan --shape conversion_endpoint_split`의 어림 크레딧으로 승인받고 GMS로 돌린다. 끝점이 원문에 없는 행(84행 중 일부)은 다시 불러도 비어 계속 걸릴 수 있다.
  - A18이 실제로 양방향을 보이려면 -755(BE 방향별 끝점·부분 결과)가 필요하다.
  - 지시문이 바뀌어 데이터 묶음 처리 기록의 지시문 해시가 달라진다. 새로 들어오는 공고는 754-v1로 추출된다.
