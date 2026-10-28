# S15P31A303-225 — 공고 PDF 파싱 모듈 구현 (Upstage → 조항)

## 1. 머리말

- 티켓: [S15P31A303-225](https://ssafy.atlassian.net/browse/S15P31A303-225)
- 브랜치: `feat/S15P31A303-225-notice-parse`
- 계획서: [S15P31A303-225-notice-parse.md](../../plan/ai/S15P31A303-225-notice-parse.md)
- 한 줄 요약: PoC(148 `poc_parse.py`·151 `poc_post.py`)를 `ai/src/oinkoink_ai/parse/`로 옮겼다. 공고 PDF → Upstage(응답 원본은 S3 `parsed/`, 같은 파일은 다시 부르지 않음) → 블록·번호 항목·표 행 조항(쪽·좌표·원문·섹션 경로·조항 종류). 제주 청년매입 공고문 응답으로 222 샘플 조항과 대조했다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/pyproject.toml`, `ai/uv.lock` | 앱 의존성 `boto3` 1.43.120, `pypdf` 6.21.3 추가 |
| `ai/src/oinkoink_ai/store/object_store.py` (새 파일) | `ObjectStore` 프로토콜, `S3ObjectStore`(boto3), `MemoryObjectStore`, `build_parse_result_key`·`build_parse_meta_key`, `ObjectNotFoundError` |
| `ai/src/oinkoink_ai/store/__init__.py` (새 파일) | 패키지 설명 |
| `ai/src/oinkoink_ai/parse/` (새 파일 9개) | `__init__.py`, `document.py`(진입점), `pdf.py`, `blocks.py`, `sections.py`, `items.py`, `tables.py`, `text_hash.py`, `clause_kind.py` |
| `ai/src/oinkoink_ai/parse/README.md`, `store/README.md`, `ai/README.md` | 파일 표, 진입점 사용법, 미룬 것, 테스트 폴더 트리 |
| `ai/tests/parse/` (새 파일 3개) | `test_postprocess.py`(단계별), `test_document.py`(캐시·암호·쪽 나누기·외부 오류), `test_jeju_notice.py`(제주 공고 전체) |
| `ai/tests/store/test_object_store.py` (새 파일) | S3 저장(botocore Stubber) |
| `ai/tests/fixtures/upstage_responses/` (새 폴더) | 제주 청년매입 공고문 Upstage 응답 원본(788KB, 요소 한 줄에 하나) + README. 공고 PDF는 넣지 않음 |

## 3. 코드

- **진입점** `parse_document(document, content, *, upstage, store) -> ParseResult`: 스키마 `Document` 행과 파일 바이트를 받아 스키마 `Clause` 목록과 처리용 칸(`ClauseExtra`: Upstage 요소 종류, 제목·쪽 장식 여부, 표 html, 항목 기호, 행 칸, 행 좌표 출처)을 돌려준다. 수집·DB를 모른다. 파일 해시가 `document.content_hash`와 다르면 `ValueError`(부르는 쪽 실수).
- **P0 ③ 열람 암호**(`pdf.py`): pypdf로 열어 `/Encrypt`가 있으면 빈 암호로 풀어 본다. 풀리면(권한 제한 PDF) 그대로 진행하고, 안 풀리면 `DocumentParseError(ENCRYPTED_PDF)`이고 Upstage를 부르지 않는다. 깨진 파일은 `PARSE_FAILED`.
- **P0 ② 해시 재사용 + P1**(`document.py`): 옵션(`UPSTAGE_FORM`: standard·coordinates·html/text/markdown·**words = true**·merge_multipage_tables 끔)을 정렬한 JSON 해시 8자로 키 `parsed/{content_hash}/{옵션 해시}.json`을 만든다. S3에 있으면 꺼내 쓰고 Upstage를 부르지 않는다(다른 공고의 같은 파일도). 없으면 100쪽 단위로 나눠 부르고 요소의 page를 원본 쪽으로 되돌려 하나로 합친 뒤, 응답과 호출 기록(`.meta.json`: 쪽 수·usage·모델·조각·소요 시간·호출 시각)을 저장한다. Upstage에 보내는 파일 이름은 해시라 원본 파일명이 나가지 않는다. 옵션을 바꾸면 해시가 바뀌어 같은 파일도 다시 부른다.
- **외부 오류**: Upstage `ExternalServiceError`는 감싸지 않고 그대로 올린다(저장도 하지 않음). 401·402·403이면 배치의 Upstage 호출을 멈출지 worker(229)가 상태 코드로 정한다(파이프라인 P1). 후처리 코드 예외는 `DocumentParseError(PARSE_FAILED)`.
- **P2 후처리**(PoC 규칙을 그대로 옮김, `build_clauses`)
  - 블록(`blocks.py`): 요소 1개 = 조항 1행(PDF_BLOCK), page_index = page − 1, 좌표는 꼭짓점 4개 → `[x0, y0, x1, y1]`(0~1, 밖으로 나간 값은 자름). page가 없는 요소는 건너뛰고 경고 로그.
  - 인쇄 쪽: header·footer의 쪽 번호("- 1 -", "23", header 앞·뒤 숫자). 2-up이면 블록이 놓인 반쪽의 번호.
  - 섹션 경로(`sections.py`): Upstage heading 분류 대신 기호 순서 `\d+-\d+` > ○·■ > ▷·▶(> heading1인 •), 기호 없는 heading1은 0단계, 40자 넘는 줄·`*`로 시작하는 heading1은 제목 아님.
  - 번호 항목(`items.py`): ①②·㉮㉯·"①-㉮"로 다시 자르고 `*`·※ 줄은 앞 항목에 붙인다. 표·제목이 끼거나 쪽이 바뀌면 끊는다. PoC와 다른 점 하나: 주석 줄 다음에 같은 요소 안에서 이어지는 줄은 그 주석에 붙인다(PoC는 항목 본문 끝). 항목 좌표는 걸친 요소 상자들을 감싼 상자.
  - 표(`tables.py`): html을 글자만 읽어 rowspan·colspan을 편다. 앞 표가 그 쪽 마지막 요소이고 다음 쪽 첫 요소가 표일 때, 머리행 유사도 0.8 이상이거나 본문 3행 이하면 잇는다. 머리행은 행 조항으로 만들지 않고 행 글은 "머리글: 값 | …".
  - text_hash(`text_hash.py`): NFKC → "- 12 -" 꼴만 지움 → 공백 제거 → SHA-256 16자. 표 행은 칸 글자를 이어서 해시(PoC와 같음).
  - 조항 종류(`clause_kind.py`): 제목 경로 낱말로 임시 값(조건 낱말이 있으면 CONDITION, 데이터 낱말이면 DATA, 나머지 GUIDE). 226이 묶음 분류(걸러 올리기 포함)로 덮어쓴다. topic은 섹션 경로 마지막 단계.
  - id: 블록 `C-{해시 8자}-{순번 4자리}`(222 샘플과 같음), 항목 `{블록}-i{nn}`, 표 행 `{표 첫 블록}-r{nnn}`.
- **미룬 것**: 표 행·항목 좌표를 words·괘선으로 맞추기와 쪽 경계 문단 잇기는 [S15P31A303-269](https://ssafy.atlassian.net/browse/S15P31A303-269). 지금 행 좌표는 그 쪽 표 상자(`row_coord_source = "table"`)다. words는 이미 Upstage에 요청해 응답 원본에 남는다. pdfplumber는 그 티켓에서 넣는다.
- **S3**(`object_store.py`): 키 규칙은 157 `infra/s3/README.md`. 삭제 동작은 없다. 404·NoSuchKey는 "없음"으로, 그 밖의 S3 오류는 `ExternalServiceError("s3", …)`(5xx·연결 오류만 retryable). 키·버킷이 비면 `ConfigError`(변수 이름만).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 200개 통과(새 테스트 29개). Upstage·S3 실제 호출 없음 |
| ↳ 단계별(`test_postprocess.py`, 11개) | 쪽 0부터·좌표, footer "- 7 -"·header "8 Ⅰ. …" 인쇄 쪽·양식 쪽 비움, 2-up 반쪽 번호, 제목 경로 3단계·제목 규칙 5가지, SH 23쪽형 재분할(①-㉮/①-㉯(+*)/②/③(+※)/④), 표·쪽 바뀜에서 끊기, rowspan·colspan 펴기, 쪽 넘는 표 잇기와 행 글, 조항 종류 |
| ↳ `parse_document`(`test_document.py`, 8개) | 같은 파일 두 번이면 Upstage 1회·두 번째 `reused`, 키 `parsed/{hash}/{옵션}.json`·`.meta.json`, 보내는 파일 이름이 해시, 5쪽을 2쪽씩 나눠 3회 호출하고 page_index 0~4로 되돌림, 열람 암호 PDF는 `ENCRYPTED_PDF`·호출 0회, 권한 제한 PDF는 진행, 깨진 파일 `PARSE_FAILED`, 해시 불일치 `ValueError`, Upstage 402는 그대로 올라오고 S3에 아무것도 안 남음 |
| ↳ 제주 청년매입(`test_jeju_notice.py`, 4개) | 29쪽 응답에서 블록 246(요소 수)·제목 38·항목 17·표 묶음 32(이어 붙임 10)·표 행 230, 조항 493개 모두 스키마 `Clause` 통과·id 중복 없음. 인쇄 쪽 28/29(23쪽 양식만 비움, 151과 같음). **222 샘플의 공고문 조항 17개 모두 page_index·section_path·text_hash 일치**. "① 19세 이상 39세 이하" 항목의 경로 `2 입주자격 및 입주자 선정기준 > ■ 입주자격` |
| ↳ S3(`test_object_store.py`, 6개) | 키 규칙, head 404 → 없음, NoSuchKey → `ObjectNotFoundError`, put 인자, AccessDenied 403 → `ExternalServiceError(retryable=False)`, 빈 `S3_BUCKET`·`AWS_ACCESS_KEY_ID` → `ConfigError` |
| 실제 Upstage 1회 (10/28 재현 승인, 일회성 스크립트·커밋 안 함): 제주 공고문 PDF 29쪽, `UpstageClient` + `parse_document` + 메모리 저장소 | 성공. 18초, 모델 `document-parse-260930`, usage 29쪽(약 29크레딧), 응답 1.98MB(words 포함), 요소 246(그중 words 있는 것 243). 조항 493개(블록 263·표 행 230)로 fixture 결과와 수가 같고, 491개는 text_hash까지 같다. 다른 2개는 11쪽 표 한 칸에 Upstage가 "경우에는"을 더 읽은 것(같은 모델이라도 호출마다 조금 다름). 좌표 차이는 182개 조항에서 최대 0.0003(0~1 비율). 인쇄 쪽 빈 쪽 22번만, 222 샘플 공고문 조항 17/17이 id·text_hash·경로·쪽까지 일치. 응답은 269용으로 `shim/data/poc/parse/raw/b40127b8ea0f0d07_d610de9f.json`에 둠(저장소 밖) |
| `uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(56개 파일) |
| `uv run python -m compileall -q src` | 통과 |
| `uv sync --frozen` | 통과 |

- 생략·실행 불가 항목과 이유:
  - dev 버킷 S3 저장: 재현 결정으로 하지 않았다(열린 질문 2). S3 권한·실제 저장은 확인 전이다. 실제 Upstage 호출은 위 표대로 1회 했다.
  - `docker build`: 실행하지 않았다(Dockerfile은 바꾸지 않음, 새 의존성은 `uv.lock`으로 들어감).
- 최신 기준 브랜치 반영 여부: 브랜치를 `origin/develop`(`95ec6e8`, 224 머지)에서 땄다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge"(MR 전). 완료 기준 2("파싱 응답 원본을 S3에 남기고")는 코드·테스트(가짜 S3)로 충족했고 실제 버킷 저장은 확인 전이다.
- 남은 작업·위험:
  - words가 붙으면 응답이 약 2.5배 커진다(29쪽 0.79MB → 1.98MB). S3 저장 비용은 작지만 큰 공고(64쪽 이상)는 수 MB가 된다.
  - 조항 종류는 임시다. 제주 공고에서 GUIDE 396 · DATA 56 · CONDITION 41로, LH 장 제목("2 입주자격 …")처럼 낱말이 걸리는 절만 조건이 된다. 226 묶음 분류가 덮어써야 한다.
  - 표 행 좌표가 표 전체 상자라 형광펜이 행이 아니라 표를 감싼다(269).
  - LH 장 제목(`2 입주자격 및 입주자 선정기준`)은 기호 없는 heading1이라 0단계로 들어간다. Upstage가 heading1로 내지 않으면 경로에서 빠질 수 있다(파이프라인 P2 PoC 근거 "LH 장 제목은 아직 못 잡음").
  - 후속: P2 ⑥·문단 잇기 [S15P31A303-269](https://ssafy.atlassian.net/browse/S15P31A303-269)(백로그). HWP 변환은 도구 결정 뒤.
- 전달 상태: 사용자 승인 후 커밋함(파싱·S3 코드 1개, 테스트·fixture 1개, 문서 1개). push·MR은 별도 승인 전이다. 머지는 사람이 한다.
