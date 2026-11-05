# LLM 출력 원본

실제 GMS(Claude) 추출 호출의 구조화 출력을 시도별로 그대로 둔다. 변환·재추출 경로(`oinkoink_ai.extract`)를 크레딧 없이 다시 돌리는 데 쓴다.

| 파일 | 묶음 | 호출 | 쓰는 곳 |
| --- | --- | --- | --- |
| `jeju-youth-purchase-B04.json` | 제주 청년매입 공고문 「2 입주자격 및 입주자 선정기준 > ■ 입주순위」(■ 입주자격을 합침) + 소득·자산 기준 표 + Q&A Ⅰ-1 | 10/28, `claude-sonnet-5-5`, effort medium, 지시 `226-v1` | `tests/extract/test_jeju_extraction.py` |
| `jeju-youth-purchase-B06.json` | 「■ 소득 · 자산 산정방법」 | 위와 같음 | 위와 같음 |
| `jeju-youth-purchase-B07.json` | 「■ 동일 순위 내 경합 시 우선순위 결정방법」(배점표) | 위와 같음 | 위와 같음 |
| `jeju-youth-purchase-B02.json` | 데이터 묶음 「1 공급개요 > ■ 모집일정」(일정 그림) | 10/30, `claude-sonnet-5-5`, effort medium, 지시 `230-v1`, `LLMDataExtraction` | `tests/worker/test_pipeline.py` |
| `jeju-youth-purchase-B03.json` | 데이터 묶음 「■ 임대기간 및 임대조건」(공급 23호·순위별 보증금) | 위와 같음 | 위와 같음 |
| `jeju-youth-purchase-B08.json` | 데이터 묶음 「3 공급일정 및 신청방법 등」(일정 표) | 위와 같음 | 위와 같음 |
| `jeju-youth-purchase-SELECTION.json` | 선정방식 묶음(조건 묶음의 선정 조항 모음) | 10/30, 위와 같음, `LLMSelectionExtraction` | 위와 같음 |

- 조건 묶음 기록(B04·B06·B07)은 226-v1 그대로 둔다. 재추출이 있는 실제 기록이라 재추출 경로 테스트에 쓴다. 230-v1 제주 실행의 조건 묶음 출력은 `shim/`(Git 밖) 처리 기록에 있다.

- 한 파일 = 묶음 1개. `attempts`는 호출 순서대로 `stop_reason`·`usage`·`request_id`·`output`(LLMExtraction JSON)이다. 재추출이 있었으면 2개다.
- 입력 묶음은 `upstage_responses/jeju-youth-purchase-*.json`으로 다시 만든다. 묶기나 지시문(`PROMPT_VERSION`)을 바꾸면 테스트가 묶음 제목을 대조하므로, 출력을 다시 받아 바꾼다(크레딧이 든다).
- 출력은 정답이 아니다. 변환이 통과하는지와 값이 공고와 맞는지를 보는 개발용이다(평가 정답은 `judgment_cases/`·231).
