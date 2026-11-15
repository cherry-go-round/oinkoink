# S15P31A303-809 — 평면도 주택형 키를 저장한 공고를 다시 읽지 못하는 것 고치기

## 1. 머리말

- 티켓: [S15P31A303-809](https://ssafy.atlassian.net/browse/S15P31A303-809)
- 브랜치: `fix/S15P31A303-809-house-type-key-read`
- 계획서: [S15P31A303-809-house-type-key-read.md](../../plan/ai/S15P31A303-809-house-type-key-read.md)
- 한 줄 요약: `Document` 모델에 `house_type_key`를 더해, 799 이후 평면도 문서에 주택형 키가 있는 공고 31건을 다시 읽을 수 있게 했다.
  - 서버의 공개 공고 31건을 고친 모델로 되읽었다. 실패 0건, 키가 있는 문서 141개다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/schema/models.py` | `Document.house_type_key: str \| None = None`(`complex_name` 다음) |
| `ai/schema/extraction-result-1.5.schema.json` | `oinkoink_ai.schema.export`로 다시 만든 파일. `house_type_key` 칸 12줄 |
| `ai/tests/store/test_rows.py` | 문서 행 `payload_json`의 주택형 키가 되읽기·다시 저장 뒤에도 남는 테스트 1개 |

## 3. 코드

- **원인**
  - 799의 `store/complex_links.py`가 평면도 문서 행 `payload_json`에 `house_type_key`를 쓴다.
  - `get_extraction_result`는 `payload_json`을 그대로 `Document`로 검증하는데, `Document`는 모르는 칸을 거절한다(`extra="forbid"`).
  - 그래서 평면도 키가 있는 공고는 되읽기가 `ValidationError`로 실패했다. 서버 공개 공고 93건 중 31건이다.
- **고친 것**
  - 628의 `complex_name`처럼 `Document`에 비어 있어도 되는 칸으로 둔다. 적재 단계만 채우고 다른 문서는 비어 있다.
  - 스키마 버전 1.5는 그대로다. 필수 칸이 아니어서 기존 결과 파일도 그대로 검증된다.
- **읽을 때 버리지 않은 이유**
  - `_save_document`는 같은 문서가 있으면 `payload_json`을 모델 값으로 덮어쓴다.
  - 읽을 때 칸을 버리면, 재추출을 적용할 때 DB의 키가 지워져 평면도 연결이 끊긴다.
  - 모델 칸으로 두면 되읽기 → 다시 저장에서 값이 그대로 남는다. 테스트가 이 두 방향을 본다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 고치기 전 모델로 `uv run pytest tests/store/test_rows.py -k house_type_key` | 실패(새 테스트가 원인을 재현) |
| `uv run python -m oinkoink_ai.schema.export` | 스키마 파일에 `house_type_key` 칸만 추가 |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과(301 files) |
| `cd ai && uv run pytest` | 2771 passed, 63 skipped |
| 서버 일회용 컨테이너(이미지 `oinkoink-ai:ec69769a`)에 고친 `models.py`를 읽기 전용으로 덮어 31건 `get_extraction_result` | 31건 성공, 실패 0, 키가 있는 문서 141개. DB는 `read_only` 연결 |

- 생략·실행 불가 항목과 이유: 없음
- 최신 기준 브랜치 반영 여부: 최신 `origin/develop`(`6f429f3e`)에서 분기했고, 검사 뒤 다시 fetch해도 같다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「배포 뒤 서버에서 31개 공고의 `get_extraction_result`가 모두 성공한다」는 머지·배포 뒤 다시 확인한다. 배포 전 같은 확인은 위 표처럼 통과했다.
- 남은 작업·위험
  - DB 행 모양은 바뀌지 않는다. BE가 읽는 `notice_document.payload_json.house_type_key`는 그대로다.
  - 이 칸을 `Document`의 다른 칸처럼 수집 단계가 채우지는 않는다. 적재 단계(`complex_links`)만 채운다.
