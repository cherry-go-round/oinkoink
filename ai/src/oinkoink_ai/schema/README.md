# schema

LLM 추출 결과의 형식을 Pydantic 모델로 정의한다. 관련 기능: SYS-05~06.

기준 명세: 「공고 규칙 추출 결과 데이터 스키마 (ver1.5)」(S15P31A303-153, 3.2 칸 변경은 278). 명세가 바뀌면 모델과 JSON Schema 파일을 함께 고친다.

## 파일

| 파일 | 내용 | 명세 |
| --- | --- | --- |
| `codes.py` | 코드값 목록(`StrEnum`, 대문자 SNAKE_CASE) | 4.2, 4.3 표 안의 작은 목록 |
| `expr.py` | 조건식 문법(노드 7종·피연산자 13종)과 공통 바탕 `SchemaModel` | 4.4 |
| `models.py` | 주 객체 18개 + 정정 요약(change_summary), 식별자 접두사, `SCHEMA_VERSION` | 4.1, 4.3 |
| `result.py` | `ExtractionResult`: 공고 버전 1개의 추출 결과 전체 | — |
| `export.py` | JSON Schema 내보내기 | — |

- 모르는 필드·노드·피연산자, 소문자 코드값, 접두사가 틀린 id는 거절한다. 검증(227)의 SCHEMA_INVALID 근거다.
- 4.3에 "~이면 필수"로 적힌 조건(예: method = SELF_CHECK → self_check_question)도 모델이 검사한다.
- 객체 사이 참조, 숫자 원문 대조, natural_key 중복은 검사하지 않는다 → `validate/`(227).
- 문서(`document`)의 `s3_key`·`content_hash`는 선택 칸이다. 받지 않고 원본 URL만 남긴 첨부(카탈로그 등)는 비어 있다(294). 넓히기만 한 변경이라 `SCHEMA_VERSION`(1.5)은 그대로 두었다. 기존 1.5 데이터는 모두 값이 있다.
- 규칙 `topic_code`, 선정방식 `shortfall_transfer_track_id`·`rejected_transfer_track_id`는 선택 칸이고, `SelectionMethod.steps`는 `SelectionStep` 코드로 좁혔다(304, 352). 기존 데이터의 단계 값은 모두 이 목록 안이라 `SCHEMA_VERSION`(1.5)은 그대로 두었다.

## JSON Schema

판정 엔진(`judgment/`) 정답 JSON(182·231)과 다른 파트가 Python 없이 읽는 계약 파일이다. 모델을 고치면 다시 만들어 함께 커밋한다. `tests/schema/test_export.py`가 파일과 모델이 다르면 실패한다.

```sh
cd ai
uv run python -m oinkoink_ai.schema.export   # → ai/schema/extraction-result-1.5.schema.json
```

## 두지 않는 것

- LLM 구조화 출력용 모델(추출 묶음 안 임시 키 등) → `extract/`(226).
- 보조 객체(매핑표·수집시도·근거 연결·의존 역인덱스)와 DB 테이블 정의·마이그레이션 → `store/`(228).
- ai-api 요청·응답 모델 → `api/`.
