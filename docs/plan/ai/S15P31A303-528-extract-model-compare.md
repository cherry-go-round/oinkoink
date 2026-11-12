# S15P31A303-528 — 규칙 추출 모델 Sonnet·Opus 정확도와 비용 비교

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-528
- 브랜치: `feat/S15P31A303-528-extract-model-compare`
- 완료 기준:
  - [ ] 비교할 공고와 지표(정답 대비 일치, 규칙 수, UNSUPPORTED 수 등)를 정하고 예상 비용을 확인받는다
  - [ ] Opus 단가를 크레딧 추정에 넣는다
  - [ ] 같은 공고를 Sonnet·Opus로 돌려 규칙 품질을 비교한 표를 남긴다
  - [ ] 공고당 비용과 하루 처리 가능 건수(상한 30,000 기준)를 비교한다
  - [ ] 전부 Opus / 일부 호출만 Opus / 그대로 Sonnet 중 하나를 정하고 결과 문서를 쓴다
- 티켓 댓글(11/10)로 407의 범위가 옮겨 왔다: 데이터·단순 묶음을 Haiku로 부른 결과를 Sonnet과 견준다.

## 왜 필요한가

추출 모델을 Sonnet 5.5로 쓰고 있다. Opus 5.5로 바꾸면 품질이 얼마나 나아지고 비용이 얼마나 느는지, 반대로 쉬운 묶음을 Haiku 5.5로 내리면 얼마나 아끼는지 같은 공고·같은 입력으로 잰 값이 없다. 모델을 정하는 근거와 발표 지표(추출 정확도·비용)로 쓴다.

## 조사한 것 (읽기만 함)

- **단가**: 코드의 단가표(`extract/rules.py` `_CREDITS_PER_KTOK`)는 1k 토큰당 Sonnet 20·100, Opus 40·200, Haiku 1·5 크레딧이다(1크레딧 = 0.0001달러). Anthropic 가격표(Claude API 문서, 2026-11-03 기준)는 1M 토큰당 Sonnet 5.5 2·10달러, Opus 5.5 4·20달러, Haiku 5.5 0.10·0.50달러다. 서로 맞다. Opus 단가는 이미 들어 있으므로 값은 고치지 않고 가격표와 맞는지 검사하는 테스트만 더한다.
- **모델 바꾸기**: 환경 변수 `GMS_EXTRACT_MODEL`만 바꾸면 된다(`core/config.py`). 호출은 `messages.parse` + `output_config.effort = medium`이고 thinking·tool_choice를 넘기지 않아 Opus 5.5에서도 그대로 돈다.
- **같은 입력 보장**: `run-local`은 응답 기록(`--store-dir/llm-cache/`)을 모델·지시문·입력이 같을 때만 다시 쓴다. 모델이 다르면 새로 부른다. 파싱은 개발셋 저장소(`shim/devset/store/parsed/`)를 다시 써서 Upstage는 0이다.
- **일부 묶음만 다른 모델**: `run-local --replay <Sonnet 기록> --live <묶음 id>`로 고른 묶음만 새로 부를 수 있다. 코드를 바꾸지 않고 「일부 호출만 Opus」「데이터만 Haiku」를 잰다.
- **옛 실험**: 제주 청년매입 1건(10/30)에서 Sonnet 약 5,300, Opus 10,197크레딧(1.92배), Opus 규칙 30개(Sonnet 26개)였다. Haiku는 조건 묶음이 잘려 출력이 없었다.

## 바뀐 범위 (11/12 재현님 결정) — 새 호출 없이 정리

처음 안은 공고 5건을 Sonnet·Opus·Haiku로 새로 돌리는 것이었다(GMS 약 175,300크레딧, 상한 230,000). 크레딧이 예상보다 크고, 10/30 실측만으로 결론이 나와 있어 새 호출을 하지 않기로 했다.

- Opus는 요율이 2배이고 같은 공고에서 1.92배가 들었는데 판정에 쓰는 순위·배점 규칙은 Sonnet과 같았다.
- Haiku는 조건 묶음을 끝내지 못했다(출력 상한에서 잘림).
- 지금 Sonnet으로 평가셋 경로 일치가 395/401이라 더 올릴 여지가 작다.

## 할 일 — 파일 단위

- `docs/result/ai/S15P31A303-528-extract-model-compare.md`: 10/30 제주 1건 비교(Sonnet·Opus·GPT 6.1 Sol·Haiku)와 11/02 GPT 파일럿을 옮기고, 공고당 비용·하루 처리 건수, 결정(그대로 Sonnet), 한계를 쓴다.
- `ai/tests/extract/test_rules.py`: Sonnet·Opus·Haiku 단가가 가격표(1M 토큰당 달러)와 맞는지 검사 한 건.
- `ai/eval/metrics.md`: 「추출 모델 비교 (528)」 절(요약과 결과 문서 링크).

## 검증 — 단계 → 확인 방법

- 단가 → `uv run pytest tests/extract/test_rules.py`, `ruff check`·`ruff format --check`
- 옛 결과 다시 보기 → 10/30 추출 결과 네 개를 지금 평가 실행기로 채점해 본다(LLM 호출 없음). 지시문이 달라 값이 안 갈리면 그렇게 적는다.
- 수치 → 결과 문서의 값을 `shim/model-test/README.md`·`gpt-sol-359-pilot/RESULT.md` 원문과 대조

## 하지 않을 것

- LLM·Upstage 호출(0크레딧).
- 비교표 스크립트(`model_compare.py`). 새 실행이 없어 읽을 것이 없다.
- 운영 설정(`GMS_EXTRACT_MODEL`, 서버 env) 바꾸기, 서버 재추출·적재, DB 쓰기.
- 묶음 종류별 모델 나누기 코드.
- Notion 직접 고치기.
- GPT·Gemini를 추출 모델로 다시 재기. 범용 LLM 비교는 546(직접 판정 대 파이프라인)에서 한다.

