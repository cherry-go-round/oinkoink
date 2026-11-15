# S15P31A303-809 — 평면도 주택형 키를 저장한 공고를 다시 읽지 못하는 것 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-809](https://ssafy.atlassian.net/browse/S15P31A303-809)
- 브랜치: `fix/S15P31A303-809-house-type-key-read`
- 완료 기준:
  - [ ] `Document` 모델이 `house_type_key`를 받고, 커밋된 JSON Schema 파일을 다시 만든다
  - [ ] 평면도 문서의 `house_type_key`가 저장 → 되읽기 뒤에도 남는 테스트가 통과한다
  - [ ] 배포 뒤 서버에서 31개 공고의 `get_extraction_result`가 읽기 전용으로 모두 성공한다

## 왜 필요한가

799부터 적재 단계(`store/complex_links.py`)가 평면도 문서 행의 `payload_json.house_type_key`에 주택형 키를 쓴다. 그런데 `Document` 모델은 모르는 칸을 거절해서(`extra="forbid"`), 이 공고들을 `get_extraction_result`로 되읽으면 `ValidationError`가 난다. 서버의 공개 공고 93개 가운데 31개가 이 상태다.

- 막히는 것: `reextract`(계획·적용·백필), `merge-split-units`, `relocate-evidence`. 일일 배치는 정정 공고가 들어와도 직전 버전을 읽지 못해 정정 요약을 건너뛴다(경고만 남긴다).
- 영향 없는 것: 자격 판정. `bundle_store`는 `with_sources=False`로 읽어 문서를 읽지 않는다.

읽을 때 이 칸을 버리는 방식은 쓰지 않는다. `_save_document`가 같은 문서의 `payload_json`을 모델 값으로 덮어쓰기 때문에, 재추출을 적용하면 DB의 키가 지워지고 평면도 연결이 끊긴다. 628의 `complex_name`과 같이 모델 칸으로 둔다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/schema/models.py`: `Document`에 `house_type_key: str | None = None`을 `complex_name` 다음에 더한다. 주석에 799, 적재 단계가 채운다는 것을 적는다.
- `ai/schema/extraction-result-1.5.schema.json`: `uv run python -m oinkoink_ai.schema.export`로 다시 만든다.
- `ai/tests/store/test_rows.py`: 평면도 문서에 `house_type_key`를 넣고 저장 → 되읽기 뒤 값이 같은지 보는 테스트를 더한다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `cd ai && uv run pytest tests/store/test_rows.py tests/schema` 통과
- 로컬 검사 묶음(CI와 같음) → `cd ai && uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest` 통과
- 배포 뒤 서버 확인 → 읽기 전용 일회용 컨테이너에서 31개 공고 `get_extraction_result` 실패 0

## 하지 않을 것

- 스키마 버전(1.5)을 올리지 않는다. 비어 있어도 되는 칸을 더하는 것이라 `complex_name`(628) 때와 같다.
- `complex_links.py`의 키 계산·저장 방식을 바꾸지 않는다.
- 익산 일정 누락·평택 신청일·기장 숨김은 이 티켓에서 다루지 않는다(다음 순서).

## 열린 질문

- 없음
