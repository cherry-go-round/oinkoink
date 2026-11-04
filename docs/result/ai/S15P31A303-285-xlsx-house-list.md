# S15P31A303-285 — 첨부 주택목록 XLSX 파싱 (시트 행 조항·주택)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-285
- 브랜치: `feat/S15P31A303-285-xlsx-house-list`
- 계획서: [S15P31A303-285-xlsx-house-list.md](../../plan/ai/S15P31A303-285-xlsx-house-list.md)
- 한 줄 요약: xlsx 주택목록을 시트 행 조항과 주택으로 읽어 모집단위에 잇는다. LLM과 Upstage를 부르지 않는다. 저장된 공고는 재적재 전까지 바뀌지 않는다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/parse/sheet.py` | xlsx → 시트 행. 머리글 찾기, 다단 머리글, 병합 셀, 숨긴 시트, 행 상한 |
| `ai/src/oinkoink_ai/parse/document.py` | XLSX를 시트 조항으로 만들고 읽은 결과를 `parsed/{해시}/sheet-v1.json`에 둔다 |
| `ai/src/oinkoink_ai/extract/houses.py` | 시트 행 → `House`, 모집단위 연결 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | 결과에 `house`, 처리 기록에 `house_list` |
| `ai/src/oinkoink_ai/collect/base.py` | 주택목록 받기 실패가 공고를 막지 않는다 |
| `ai/pyproject.toml`, `ai/uv.lock` | `openpyxl` 3.1.5(`et-xmlfile` 포함) |
| `.gitattributes` | `*.xlsx binary` |
| `ai/tests/parse/test_sheet.py`, `ai/tests/extract/test_houses.py`, `ai/tests/worker/test_pipeline.py`, `ai/tests/collect/test_base.py` | 테스트 |
| `ai/tests/fixtures/house_list/` | 실제 파일 2개(LH 제주, SH). 공개 공고 첨부 |
| `collect`·`extract`·`parse`·`worker` README | 설명 |

## 3. 코드

- **파일 읽기:** 값만 읽고 수식·매크로를 실행하지 않는다. 합계 2만 행을 넘거나 깨진 파일은 `PARSE_FAILED`이고 그 문서만 빠진다.
- **머리글:** 앞 30행에서 주소 칸과 호·전용면적 칸이 함께 있는 첫 행이다. 코드표·피벗 시트는 여기서 걸러진다. 다단 머리글은 첫 데이터 행 앞까지 칸별로 잇는다.
- **주택:** 호별형(`UNIT`)만 만든다. 주소가 있거나 첫 칸이 번호인 행만 주택이고, 합계·안내 행은 조항으로만 남는다. 주소 없음, 동·호 모두 없음, 면적이 숫자가 아님은 `UNRESOLVED`(`SCHEMA_INVALID`)다.
- **모집단위:** 1개면 전부 잇는다. 여러 개면 주택군·자치구·지역 값이 하나에만 맞을 때 잇는다. 못 이으면 `report.json`의 `house_list.unmatched_clause_ids`에 남기고 저장하지 않는다.
- **크레딧:** 시트 행은 묶음에 들어가지 않고 쪽 수는 0이다. 제주 재생에서 규칙과 추정 크레딧이 같았다.
- **받기 실패:** 전에는 첨부 하나만 실패해도 `ATTACHMENT_MISSING`이라 공고가 저장되지 않았다. 영구히 없는 파일이면 그 공고가 배치 자리를 계속 차지한다. 주택목록 실패는 공고를 막지 않게 바꿨다(재현님 확인). 다른 첨부는 그대로다.
- **화면:** 공고 상세 `주택` 탭과 호별 화면이 `houses_json`을 쓴다. 비어 있으면 `houseListPublic`이 `false`라 "계약 시 안내"로 나온다. FE·BE는 바꾸지 않았다.

## 4. 검증 결과

GMS와 Upstage를 부르지 않았다. 크레딧을 쓰지 않았다. 개발 서버 DB에 쓰지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` | 991 passed, 38 skipped |
| `uv run pytest -m db`(임시 PostgreSQL 18.6) | 38 passed. 주택·`SHEET_ROW` 저장 뒤 되읽기 포함 |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 제주 기록 재생 + 실제 xlsx | 주택 23건, 미해결 0, 못 이음 0. 규칙 키와 추정 크레딧이 xlsx 없을 때와 같다 |
| 저장소 밖 표본 14개를 파서로 읽기 | 13개 성공, 합계 2,350행 전부 주택, 미해결 0. 합성한 깨진 파일 1개는 실패 처리. 표본에는 같은 내용의 파일과 합성 파일이 섞여 있다 |
| 묶음 불변(합성) | 주택목록을 넣어도 묶음 id·본문·근거 id가 같다 |

- 생략·실행 불가 항목과 이유: 모집단위가 여러 개인 실제 공고로 연결을 시험하지 않았다. SH 청년매입 표본은 추출한 적이 없어 실제 모집단위가 없고, 합성 데이터로만 봤다. 실제 공고의 근거 뷰어와 앱 `주택` 탭은 재적재 전이라 보지 않았다. 스키마상 시트 행을 저장하고 되읽는 것까지만 확인했다. 받기 실패는 가짜 수집기로 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`88e2c88`) 위에서 작업했고 push 직전에 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 머지. 근거 뷰어 실제 표시는 재적재 뒤에 확인한다.
- 남은 작업·위험:
  - **일시 오류로 받기 실패:** 공고가 주택 없이 저장되고 다음 배치가 건너뛴다. 재처리 전까지 주택이 빠지고 "계약 시 안내"로 보인다. 수집시도에 실패가 남는다.
  - **SH 모집단위 연결:** 자치구로 잇는 규칙이 실제로 맞는지 모른다. 첫 처리에서 `unmatched_clause_ids`를 본다.
  - **행 수:** 큰 파일은 공고당 조항이 약 1,000개 늘어난다. 처리 시간에는 영향이 없을 것으로 보지만 실제 배치에서 저장 시간을 보지 않았다.
  - **주택별 금액:** 조항에만 있고 `House`·임대조건으로 옮기지 않는다.
  - **제주 재적재:** 손으로 만든 목록 파일에 xlsx를 더해야 한다. 순서는 S15P31A303-396·398을 따른다.
  - **`.xls`·ZIP 안 엑셀:** 읽지 않는다. 표본에 `.xls`가 없었고, GH ZIP에는 hwp만 있었다. LH·SH ZIP은 보지 않았다.
- 전달 상태: push 후 MR 생성 전이다.
