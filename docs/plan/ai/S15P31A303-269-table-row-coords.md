# S15P31A303-269 — 표 행·항목 좌표 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-269](https://ssafy.atlassian.net/browse/S15P31A303-269)
- 브랜치: `feat/S15P31A303-269-table-row-coords`
- 완료 기준(D1로 「쪽 경계 문단 잇기」를 빼고 Jira를 고친다):
  - [ ] 표 행 좌표: words 단어 좌표로 행 높이를 잡고 PDF 가로 괘선에 경계를 맞춘다. 못 맞추면 지금처럼 표 상자 + `row_coord_source = TABLE`, 맞추면 `WORDS`
  - [ ] 재분할 항목 좌표: 그 항목의 줄만 감싼다(단어 좌표가 없으면 원래 요소 상자)
  - [ ] pdfplumber가 PDF를 못 열면 괘선 맞추기만 건너뛰고 계속한다
  - [ ] SH 12쪽 임대표·39쪽 서류표로 테스트(PoC 150: 25/25행, 19/19행), `uv run pytest`·`uv run ruff check .` 통과
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

근거를 열면 표 행은 지금 표 전체 상자에 「N행」 안내만 붙는다(파싱이 행 좌표를 표 상자로 채운다). 11/07 개발 서버에서 규칙 근거로 쓰인 조항 1,312개 중 618개(47%)가 표 행이었다(소득·자산 기준표, 배점표, 순위표 등). 그중 610개가 PDF다. 행 좌표가 있으면 그 행만 형광펜으로 칠할 수 있다.

조건은 이미 갖춰져 있다.

- Upstage는 225부터 `words = true`로 부른다. 서버 S3에 있는 응답(표 행이 있는 문서 13개 모두)의 PDF 표 요소에 단어 좌표가 다 들어 있다.
- BE는 `row_coord_source`를 근거 API의 `boxSource`로 그대로 넘긴다. 명세에도 `WORDS`면 행 상자로 표시한다고 적혀 있다.
- PoC 150의 방법(`row_boxes_from_words`, `table_rulings`)이 SH 두 표에서 모든 행을 맞췄다.

## 결정

- **D1. 쪽 경계 문단 잇기는 이 티켓에서 뺀다.**
  - 블록 조항 번호(`C-…-NNNN`)가 블록 순서로 매겨져 있다. 문단을 이으면 번호와 조항 글이 바뀌어, 같은 파일을 다시 처리할 때 이전 추출의 근거 연결과 맞지 않는다.
  - 효과를 재려던 원본·정정 비교(정정 요약)도 아직 없다.
  - Jira 완료 기준에서 이 줄을 지운다. 따로 티켓을 만들지 않는다.
- **D2. 행 상자 계산은 PoC 150 방법을 그대로 옮긴다.**
  - 행의 칸 글자(그 행에서 시작한 칸만)를 그 표 요소의 단어와 앞에서부터 맞춘다.
  - 맞은 단어의 가장 위 글자 줄을 기준 높이로 잡는다. 이웃한 두 행의 기준 높이 사이에 있는 가로 괘선을 경계로 쓰고, 괘선이 없으면 틈의 가운데로 나눈다.
  - 상자 가로는 표 상자 너비다.
  - PoC와 다른 점이 하나 있다. PoC는 단어가 하나만 맞아도 행 상자를 만들었다. 이번에는 행 글자 낱말의 **절반 이상**이 맞을 때만 `WORDS`로 하고, 아니면 표 상자(`TABLE`)로 둔다. 순서 맞추기가 어긋나면 엉뚱한 행을 칠하는 것보다 표 상자가 낫다.
- **D3. 괘선은 PDF에서 pdfplumber로 읽는다. PDF가 아닌 문서는 괘선 없이 단어로만 맞춘다.**
  - pdfplumber 0.11.10(MIT, 499 조사)을 의존성에 더한다. PyMuPDF는 AGPL이라 쓰지 않는다.
  - `parse_document`가 PDF 바이트를 후처리에 넘긴다. pdfplumber가 못 열거나 쪽을 못 읽으면 괘선 없이(틈 가운데) 계속한다.
  - (11/07 구현 중 수정) HWP·HWPX도 Upstage가 단어 좌표를 주면 괘선 없이 행·항목 상자를 만든다. 화면은 PDF만 원문 뷰어로 열어서 지금은 보이지 않는다. 따로 막으면 분기만 늘어서 막지 않았다. HWP→PDF 변환(P0 ④)이 생기면 바꾼 PDF를 파싱하므로 괘선까지 맞춘다.
- **D4. 재분할 항목은 항목 줄 글자를 그 블록의 단어와 맞춰, 맞은 단어를 감싼 상자로 한다.**
  - 기준은 D2와 같다. 낱말 절반 이상이 맞지 않으면 지금처럼 요소 상자다.
  - 주석(*·※) 줄이 다른 블록에 있으면 블록마다 맞춰 합친다. 같은 쪽이라 상자 하나로 감싼다.
  - 항목에는 출처 칸이 없어 좌표만 바뀐다.
- **D5. 이미 저장된 공고는 고치지 않는다.**
  - `source_evidence`는 트리거(`tr_source_evidence_immutable`)가 UPDATE를 막는다. 좌표만 바꾸는 길이 없다.
  - 이 변경 뒤 새로 파싱하는 문서부터 적용된다. 같은 파일의 Upstage 응답은 S3에서 다시 쓰므로 크레딧은 들지 않는다.
  - 대신 서버 S3 응답·원본으로 13개 문서에 새 계산을 돌려(저장하지 않음), 근거 행 중 몇 개가 `WORDS`가 되는지 결과 문서에 적는다.

## 할 일 — 파일 단위

- `ai/pyproject.toml`, `ai/uv.lock`: `pdfplumber` 추가(`uv add`).
- `ai/src/oinkoink_ai/parse/coords.py`(새 파일):
  - `read_table_rulings(pdf, page_index, table_bbox)`: 그 쪽 표 상자 안의 가로 괘선 y 목록(0~1). 짧은 선(쪽 너비 3% 이하)은 빼고 겹줄은 하나로 본다. 실패하면 `None`.
  - `build_row_boxes(words, rows, table_bbox, rulings)`: D2. 행마다 상자 또는 `None`.
  - `build_words_bbox(words, lines)`: D4. 맞은 단어를 감싼 상자 또는 `None`.
  - pdfplumber는 이 파일에서만 부른다. 문서마다 한 번 열어 쪽별로 쓴다.
- `ai/src/oinkoink_ai/parse/blocks.py`: `Block`에 그 요소의 `words`(글자·상자)를 담는다.
- `ai/src/oinkoink_ai/parse/tables.py`: `TableRow`에 그 쪽 표 안의 행 순번과 `owns`를 담아, 행 상자를 짝지을 수 있게 한다.
- `ai/src/oinkoink_ai/parse/items.py`: `build_item_bbox`가 단어 상자를 먼저 쓰고, 없으면 지금처럼 요소 상자를 쓴다. 맨 위 설명도 고친다.
- `ai/src/oinkoink_ai/parse/document.py`:
  - `build_clauses(response, document_id, content_hash, pdf=None)`: 표 쪽마다 괘선을 읽고 행 상자를 계산해 `bbox`·`row_coord_source`를 채운다.
  - `parse_document`가 PDF면 바이트를 넘긴다.
- `ai/src/oinkoink_ai/parse/README.md`: 후속 줄을 지우고 좌표 규칙을 적는다.
- `ai/tests/fixtures/upstage_responses/`:
  - SH 장기전세 공고(`309337_1.pdf`) 12쪽·39쪽 `words` 응답(PoC 150 호출, 101KB·64KB)을 더하고 README에 적는다.
  - 괘선 y 값은 원본 PDF에서 한 번 읽어 응답 옆 JSON으로 둔다. 공고 PDF는 저장소에 넣지 않는다.
- `ai/tests/parse/test_coords.py`(새 파일):
  - SH 12쪽 25행, 39쪽 19행이 모두 `WORDS`이고 경계가 괘선 위에 있는지 본다.
  - 단어를 절반 넘게 지우면 `TABLE`이 되는지 본다.
  - 괘선이 없으면 틈 가운데로 나누는지 본다.
  - 항목 상자가 그 줄만 감싸는지 본다.
- `ai/tests/parse/test_pdf_rulings.py`(새 파일): 테스트 안에서 가로선 몇 개를 그린 작은 PDF를 만들어 `read_table_rulings`를 시험한다. 깨진 바이트를 주면 `None`인지도 본다.
- 기존 `test_jeju_notice.py`: 제주 응답은 words가 없어 그대로 `TABLE`이어야 한다(바뀌지 않음 확인).

## 검증 — 단계 → 확인 방법

- 단위 → `cd ai && uv run pytest tests/parse`
- 전체 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- 실제 문서(로컬) → SH `309337_1.pdf`와 제주 `words` 응답(PoC 로컬 파일)으로 표 행·항목 상자를 PDF에 그려 눈으로 본다. 그림은 저장소에 넣지 않는다.
- 실제 문서(서버, 읽기 전용) → S3의 13개 문서 응답·원본 PDF로 새 계산을 돌려 다음을 센다. DB·S3에는 쓰지 않는다.
  - 근거 행 618개 중 `WORDS` 수
  - 경계가 괘선 위인 수와 틈 가운데인 수
  - 괘선을 못 읽은 문서 수

## 하지 않을 것

- 쪽 경계 문단 잇기(D1)
- 이미 저장된 공고의 좌표 바꾸기, DB 트리거 수정(D5)
- HWP·HWPX 괘선, HWP→PDF 변환(D3)
- 칸 단위 좌표(세로 괘선), 뭉친 칸을 괘선으로 다시 나누기
- FE 수정. FE는 이미 `boxSource = WORDS`면 받은 상자(행 상자)를 「N행」 안내 없이 칠한다(`frontend/src/features/evidence/location.ts` `getViewerTarget`). 고칠 코드는 없고, 새로 파싱한 공고가 생기면 화면에서 행만 칠해지는지 본다.
- Upstage 다시 부르기, 옵션 바꾸기(옵션 해시가 바뀌면 모든 문서를 다시 부른다)

## 열린 질문

- D5: 기존 13개 문서(공개 공고 포함)는 그대로 두고 새로 파싱하는 문서부터 적용해도 되나요? 바꾸려면 공고를 다시 처리(재추출 GMS 크레딧)하거나, BE가 근거 좌표 칸만 UPDATE를 허용하도록 트리거를 고쳐야 합니다. 둘 다 이 티켓 범위 밖으로 둘 것을 추천합니다.
