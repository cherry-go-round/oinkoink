# S15P31A303-269 — 표 행·항목 좌표 맞추기

## 1. 머리말

- 티켓: [S15P31A303-269](https://ssafy.atlassian.net/browse/S15P31A303-269)
- 브랜치: `feat/S15P31A303-269-table-row-coords`
- 계획서: [S15P31A303-269-table-row-coords.md](../../plan/ai/S15P31A303-269-table-row-coords.md)
- 한 줄 요약: 표 행 조항의 좌표를 표 전체 상자 대신 그 행의 상자로 저장한다(`row_coord_source = WORDS`). 재분할 항목도 그 줄만 감싼다. 개발 서버 13개 문서로 다시 계산하면 근거로 쓰인 표 행 561개 중 557개가 행 상자가 된다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/parse/coords.py`(새 파일) | `PdfRulings`(쪽별 가로 괘선), `build_row_boxes`(행 상자), `build_words_bbox`(항목 상자) |
| `ai/src/oinkoink_ai/parse/blocks.py` | `Word`, `Block.words`. 응답 요소의 `words`를 읽고 모양이 다른 단어는 버린다 |
| `ai/src/oinkoink_ai/parse/tables.py` | `TableRow.grid_index`(그 쪽 표 안 행 위치, 머리행 포함) |
| `ai/src/oinkoink_ai/parse/items.py` | `Item.source_lines`(줄과 그 줄이 있던 요소), `build_item_bbox`가 단어 상자를 먼저 쓴다 |
| `ai/src/oinkoink_ai/parse/document.py` | `build_clauses(..., pdf=None)`이 표 쪽마다 행 상자를 계산해 `bbox`·`row_coord_source`를 채운다. `parse_document`는 PDF일 때만 원본 바이트를 넘긴다 |
| `ai/pyproject.toml`, `ai/uv.lock` | `pdfplumber>=0.11.10`(MIT). 함께 들어온 것: pdfminer.six, pypdfium2, Pillow, charset-normalizer |
| `ai/src/oinkoink_ai/parse/README.md` | `coords.py` 줄, 항목 좌표, 「아직 하지 않는 것」 정리 |
| `ai/tests/fixtures/upstage_responses/` | SH 공고 12쪽·39쪽 `words` 응답(PoC 150 호출), 그 두 쪽 원본에서 읽은 괘선 y 값, README 표 |
| `ai/tests/parse/test_coords.py`(새 파일) | SH 두 쪽 행 상자, 단어 부족 시 대체, 괘선 없을 때, 항목 상자 |
| `ai/tests/parse/test_pdf_rulings.py`(새 파일) | 테스트 안에서 선을 그린 1쪽 PDF로 괘선 읽기 |
| `ai/tests/parse/test_document.py` | `parse_document`가 PDF일 때만 원본 바이트를 넘기는지 |

DB·BE·FE는 바꾸지 않았다. `source_evidence.locator_json`의 `bbox`·`row_coord_source`는 이미 있는 칸이고, BE는 `boxSource`로 넘기고, FE는 `WORDS`면 받은 상자를 「N행」 안내 없이 칠한다(`frontend/src/features/evidence/location.ts` `getViewerTarget`).

## 3. 코드

### 표 행 상자(`build_row_boxes`)

PoC 150(`shim/poc/poc_post.py`의 `row_boxes_from_words`)을 옮겼다.

1. 표 요소의 행마다, 그 행에서 시작한 칸(rowspan으로 펴 채운 칸 제외)의 낱말을 단어와 앞에서부터 맞춘다. 낱말 하나는 앞으로 80단어 안에서 찾는다. 머리행도 단어를 소비하도록 함께 맞춘다.
2. 맞은 단어의 세로 중앙값 근처 단어로 글자 줄을 잡는다. 괘선을 고르는 기준 높이(anchor)는 가장 위 글자 줄(단어 2개 이상)이다. 두 행에 걸친 칸 글자가 중앙값을 끌어내려 짝 행(소득있음/소득없음) 사이 괘선을 건너뛰는 문제를 PoC가 이렇게 풀었다.
3. 이웃한 두 행이 모두 상자를 가지면, 두 기준 높이 사이의 괘선 중 틈 가운데에 가장 가까운 것을 경계로 한다. 괘선이 없으면 틈 가운데다.
4. 가로는 표 상자 너비다. 위아래는 표 상자 안으로 자른다.

PoC와 다른 점은 두 가지다.

- **낱말 절반 이상이 맞아야 상자를 낸다(`MIN_MATCH_RATIO = 0.5`).** PoC는 하나만 맞아도 냈다. 순서 맞추기가 어긋나 엉뚱한 행을 칠하는 것보다 표 상자가 낫다(계획서 D2).
- **이웃 행이 상자를 못 낸 쪽의 경계는 자기 글자 줄 바로 위·아래 괘선으로 한다.** PoC는 상자를 낸 행끼리만 이어서, 가운데 행이 빠지면 위 행 상자가 빠진 행까지 덮었다.

### 괘선(`PdfRulings`)

- pdfplumber로 그 쪽의 가로선(`edges`, orientation `h`)을 읽는다. 쪽 너비 3% 이하 선(글자 밑줄)은 빼고, 표 상자 위아래 1% 안의 선만 쓰고, 0.002보다 가까운 두 선은 하나로 본다(PoC 값).
- 문서마다 PDF를 한 번 열고 쪽별로 캐시한다. 표가 있는 쪽만 읽는다.
- 못 열거나 쪽을 못 읽으면 경고 로그(예외 이름만)를 남기고 괘선 없이 계속한다. 돌린 쪽(`/Rotate`)은 Upstage 좌표와 맞지 않을 수 있어 읽지 않는다.
- HWP·HWPX는 원본 PDF가 없어 괘선 없이 단어로만 맞춘다. 원문 뷰어가 PDF만 열어 지금은 화면에 보이지 않는다(구현 중 계획서 D3 수정).

### 항목 상자(`build_words_bbox`)

항목은 줄(번호 줄·이어지는 줄·`*`·※ 주석 줄)마다 그 줄이 있던 요소를 기억한다. 줄 글자(공백 뺌)를 그 요소 단어 글자를 이은 문자열에서 앞에서부터 찾고, 찾은 글자를 덮는 단어들을 감싼다. 못 찾은 글자가 절반을 넘거나 요소에 단어가 없으면 지금처럼 요소 상자다. 표 행과 달리 항목은 Upstage 단어가 「①무주택」처럼 기호와 붙어 오는 일이 있어 낱말 단위가 아니라 글자 단위로 찾는다.

### 그대로 둔 것

- 조항 id·글·`text_hash`는 바뀌지 않는다. 좌표와 `row_coord_source`만 바뀐다.
- 이미 저장된 공고는 고치지 않는다. `source_evidence`는 트리거가 UPDATE를 막는다(계획서 D5). 새로 파싱하는 문서부터 적용되고, 같은 파일의 Upstage 응답은 S3에서 다시 쓰므로 크레딧은 들지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 1678 passed, 47 skipped. rebase 뒤 1688 passed, 47 skipped |
| `cd ai && uv run ruff check .` / `uv run ruff format --check .` | 통과 / 221 files already formatted |
| `cd ai && TEST_DATABASE_URL=… uv run pytest -m db`(로컬 Docker `postgres:18.6`, 끝나고 컨테이너 지움) | 47 passed |
| `tests/parse/test_coords.py` SH 12쪽·39쪽 | 25/25행, 19/19행 상자. 행 사이 경계 24개·16개 모두 괘선 위(PoC 150과 같다) |
| 로컬 PoC 파일로 전체 문서 다시 계산(제주 LH 공고문 29쪽 `words` 응답 + 원본 PDF) | 표 행 230개 중 223개 `WORDS`, 7개 `TABLE`. 항목 17개 모두 단어 상자. 4.5초 |
| 같은 계산을 쪽 그림으로 확인(제주 14·24쪽, SH 12쪽) | 행 상자가 괘선에 맞고 짝 행도 나뉜다. 항목 상자는 그 줄만 감싼다. 그림은 저장소에 넣지 않았다 |

개발 서버(11/07, 읽기 전용): S3의 Upstage 응답·원본 PDF로 표 행이 있는 13개 문서를 새 코드로 다시 계산했다. 임시 컨테이너에서 돌렸고 DB·S3에는 쓰지 않았다. 서버 임시 파일은 지웠다.

| | 행 상자(`WORDS`) | 표 상자(`TABLE`) |
| --- | --- | --- |
| 표 행 전체 2,136개 | 2,072 | 64 |
| 규칙 근거로 쓰인 표 행 561개 | 557 | 4 |
| 재분할 항목 172개 | 172(단어 상자) | 0 |

- 근거로 쓰인 표 행은 DB에 618개인데 561개만 지금 코드의 조항 id와 맞았다. 나머지 57개는 저장 뒤 파싱 규칙(표 잇기 등)이 바뀌어 id가 달라진 것으로 보이며, 세지 않았다.
- 문서 1개 처리 시간이 길게는 17초다. 대부분 pdfplumber가 쪽을 읽는 시간이다. 배치는 하루 2건이라 문제 삼지 않았다.
- 서버에서는 경계가 괘선 위인지 틈 가운데인지 세지 않았다. 이 구분은 SH 두 쪽 테스트에서만 확인했다.

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `origin/develop` cf0fe5f(501 머지)로 rebase했다. `parse/README.md` 파일 표에서 501의 `tables.py` 줄과 이 티켓의 `items.py`·`coords.py` 줄이 겹쳐 둘 다 살렸다. `tables.py`는 자동으로 합쳐졌다(501의 순위 표 첫 행 규칙 + `grid_index`). rebase 뒤 `pytest`(1688 passed, 47 skipped), `pytest -m db`(47 passed), ruff를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 Merge
- 이미 저장된 공고(서버 13개 문서)는 표 전체 상자 그대로다. 바꾸려면 공고를 다시 처리(재추출 GMS 크레딧)하거나 BE가 근거 좌표 칸의 UPDATE를 허용해야 한다. 이번 범위 밖이다.
- 배포 뒤 새로 파싱한 공고에서 표 근거를 열어 행만 칠해지는지 화면으로 봐야 한다(FE 코드는 그대로).
- 표 행 상자는 낱말 순서 맞추기라, 값이 옆 행 칸에 들어간 큰 표(PoC 150 「뭉친 칸」)는 행 상자가 한 줄 어긋날 수 있다. 칸 단위 좌표·뭉친 칸 다시 나누기는 하지 않았다.
- pdfplumber는 내려받은 PDF를 읽는다. 예외는 모두 잡지만, 아주 큰 PDF는 처리 시간이 늘 수 있다.
