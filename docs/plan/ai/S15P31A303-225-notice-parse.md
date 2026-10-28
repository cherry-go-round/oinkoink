# S15P31A303-225 — 공고 PDF 파싱 모듈 구현 (Upstage → 조항)

## 티켓·완료 기준

- 티켓: [S15P31A303-225](https://ssafy.atlassian.net/browse/S15P31A303-225)
- 브랜치: `feat/S15P31A303-225-notice-parse`
- 완료 기준:
  - [ ] 공고 PDF → 조항(문서·쪽·좌표·원문·섹션 경로·조항 종류)
  - [ ] 파싱 응답 원본을 S3에 남기고, 해시가 같은 파일은 다시 파싱하지 않는다
  - [ ] 제주 청년매입 공고로 테스트
  - [ ] 리뷰와 대상 브랜치 Merge

크기: 큼. 파이프라인 P0(일부)·P1·P2를 처음 `ai/`에 옮기고, S3 저장 코드와 의존성(boto3·pypdf)이 처음 들어온다. 추출(226)·저장(228)·공고 1건 실행(229)이 이 출력을 입력으로 쓴다.

## 왜 필요한가

PoC 실행기(148 `poc_parse.py`)와 후처리(151 `poc_post.py`)는 `shim/`에만 있고 저장소에 없다. 226 추출은 "섹션 경로가 붙은 조항 목록"을 입력으로 받기로 했다(파이프라인 P4). 이 티켓에서 PoC를 기준으로 `ai/src/oinkoink_ai/parse/`에 다시 만들고, 224의 `UpstageClient`·설정을 쓴다.

## 범위 (파이프라인 ver1.3 기준)

| 단계 | 넣음 | 미룸 (이유) |
| --- | --- | --- |
| P0 문서 준비 | ② 해시 재사용(S3에 같은 content_hash·옵션 결과가 있으면 Upstage를 부르지 않음), ③ 열람 암호 확인(빈 암호로 안 열리면 `EncryptedPdfError`, Upstage 호출 없음) | ① 파싱 대상 고르기(document_kind 판단은 수집 쪽, 229), ④ HWP·HWPX 변환(변환 도구 미정, 파이프라인 9절) |
| P1 Upstage 파싱 | 옵션 고정(standard·coordinates·html/text/markdown·**words = true**·merge_multipage_tables 끔), 100쪽 넘으면 쪽 범위로 나눠 보내고 쪽 번호를 원본으로 되돌림, 원본 응답·호출 기록을 S3 `parsed/{content_hash}/…`에 저장 | 401·402·403일 때 "배치 전체 Upstage 중단"은 worker(229)가 `ExternalServiceError`를 보고 정한다 |
| P2 후처리 | ① 블록 조항, ② 인쇄 쪽(header·footer), ③ 제목 기호로 section_path, ④ 번호 항목 재분할(①②·㉮㉯, `*`·※는 앞 항목에), ⑤ 표 잇기(머리행 유사도 0.8 / 본문 3행 이하)와 행 조항(PDF_TABLE_ROW, "머리글: 값"), ⑦ text_hash, ⑧ 그림 요소 유지 | ⑥ 행·항목 좌표를 words 단어 좌표 + PDF 괘선(pdfplumber)으로 맞추기 → 후속 티켓. 225에서는 행·항목 좌표를 원래 표·요소 상자로 둔다(파이프라인 P2 ⑥의 대체 경로 `row_coord_source = "table"`). 쪽 경계에서 갈라진 문단 잇기(151 남은 것)도 후속 |
| 조항 종류 | P3 ① 코드 규칙(제목 경로 낱말 → CONDITION·DATA·GUIDE)으로 임시 값을 채운다. Clause 모델에서 필수 칸이라서다 | P3 ② 걸러 올리기(금지 문형·Haiku)는 묶음 단위라 226. 226이 묶음 분류로 다시 덮어쓴다 |

## 정한 것

| 항목 | 선택 | 이유 |
| --- | --- | --- |
| 진입점 | `parse_document(document, content, *, upstage, store) -> ParseResult`. 입력은 스키마 `Document` 행 + 파일 바이트, 출력은 스키마 `Clause` 목록 + 처리용 칸(표 html, 항목 부모 id·기호, 행 좌표 출처) + 쪽 수·응답 S3 키 | 수집·DB를 모르는 순수 단계로 둔다. 저장은 228, 순서는 229 |
| 조항 id | `C-{content_hash 앞 8자}-{순번 4자리}`(PoC·222 샘플과 같음) | 같은 파일이면 같은 id. 순번은 쪽·읽기 순서 |
| 좌표 | `bbox = [x0, y0, x1, y1]`, 0~1 비율, 왼쪽 위 원점(Upstage 꼭짓점 4개에서) | 스키마 Clause.bbox 계약 |
| topic | 제목 경로의 마지막 단계, 없으면 빈 문자열 | 스키마상 자유 라벨. 222 샘플처럼 사람이 붙이는 라벨은 226에서 |
| S3 저장 | `store/object_store.py`에 `ObjectStore`(있나·넣기·꺼내기)와 boto3 구현 `S3ObjectStore`. 키는 `parsed/{content_hash}/{옵션 해시 8자}.json`(응답), `….meta.json`(쪽 수·소요 시간·옵션·호출 시각) | 157 경로 규칙. 키 이름은 store가 만든다(store README). 테스트는 메모리 가짜 저장소로, 실제 S3를 부르지 않는다 |
| 해시 재사용 | S3에 그 키가 있으면 꺼내 쓰고 Upstage를 부르지 않는다 | P0 ②. 다른 공고의 같은 파일도 재사용된다. DB의 `parse_result_s3_key` 기록은 228 |
| 의존성 | `boto3`(S3), `pypdf`(쪽 수·암호·쪽 나누기) | 224 pyproject 주석대로 쓰는 티켓에서 추가. pdfplumber는 ⑥을 미뤄서 넣지 않는다 |
| 내려받은 파일 | PDF·응답은 신뢰하지 않는 데이터로 다룬다. 응답의 html은 파싱만 하고 실행하지 않는다 | 저장소 지침 |

## 할 일 — 파일 단위

- `ai/pyproject.toml`, `ai/uv.lock`: `boto3`, `pypdf` 추가
- `ai/src/oinkoink_ai/store/object_store.py`(새 파일): `ObjectStore` 프로토콜, `S3ObjectStore`(boto3, 224 설정의 `AWS_*`·`S3_BUCKET`), `build_parse_result_key()`
- `ai/src/oinkoink_ai/parse/__init__.py`: `parse_document`, `ParseResult` 내보내기
- `ai/src/oinkoink_ai/parse/document.py`: P0 ②③ + P1(캐시 → Upstage → S3) + P2 순서
- `ai/src/oinkoink_ai/parse/pdf.py`: 쪽 수·열람 암호 확인, 100쪽 넘으면 쪽 범위로 자르기
- `ai/src/oinkoink_ai/parse/blocks.py`: 응답 요소 → 블록 조항(쪽·좌표·쪽 장식), 인쇄 쪽 채우기
- `ai/src/oinkoink_ai/parse/sections.py`: 제목 기호 단계 → section_path
- `ai/src/oinkoink_ai/parse/items.py`: 번호 항목 재분할
- `ai/src/oinkoink_ai/parse/tables.py`: 표 html → 칸 격자(rowspan·colspan 펴기), 쪽 넘는 표 잇기, 행 조항
- `ai/src/oinkoink_ai/parse/text_hash.py`: text_hash(151 고친 정규식)
- `ai/src/oinkoink_ai/parse/clause_kind.py`: 제목 경로 낱말 → 임시 clause_kind
- `ai/src/oinkoink_ai/parse/README.md`, `store/README.md`: 파일 표, 미룬 것
- 테스트 `ai/tests/parse/`: 단계별 단위 테스트(작은 가짜 응답), 캐시·S3 키·암호 PDF(메모리 저장소·가짜 Upstage), **제주 청년매입 응답으로 전체 실행**(열린 질문 1)
- `docs/plan/ai/S15P31A303-225-notice-parse.md`(이 문서), `docs/result/ai/S15P31A303-225-notice-parse.md`

## 검증 — 단계 → 확인 방법

- 단계별 → 작은 가짜 응답으로: 쪽 0부터·좌표 비율, header·footer 인쇄 쪽("- 1 -", "23"), SH 23쪽형 상자 재분할(①-㉮ / ①-㉯ / ② / ③+※ / ④), 제목 경로(`4-2` > ○·■ > ▷·▶), 쪽 넘는 표 잇기와 행 텍스트, text_hash("- 12 -"만 지우고 "일반: 77"은 안 지움)
- 캐시 → 같은 파일 두 번이면 Upstage 1회, 두 번째는 S3에서 읽음. 옵션이 다르면 다시 부름
- 암호 → 빈 암호로 안 열리는 PDF는 `EncryptedPdfError`, Upstage 0회. 권한 제한 PDF(빈 암호로 열림)는 그대로 진행
- 제주 청년매입(`2015122300020842_1.pdf`, 29쪽) → 모든 조항이 스키마 `Clause`를 통과, 인쇄 쪽 28/29(151: 23쪽은 양식이라 없음), 222 샘플의 자격 조항(`C-b40127b8-0025` 등)과 section_path·text_hash가 같은지 대조
- 전체 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- 실제 호출(열린 질문 2) → 허락받으면 제주 PDF를 words = true로 1회 부르고 dev 버킷 `test/`가 아니라 `parsed/`에 저장, 두 번째 실행이 Upstage를 부르지 않는지 확인

## 하지 않을 것

- 행·항목 좌표를 words·괘선으로 맞추기(P2 ⑥), 쪽 경계 문단 잇기, HWP·HWPX 변환, 양식 위치 찾기 → 후속
- 주택목록 xlsx(P2b), 공고일·경로(P2c), 묶음 분류 걸러 올리기(P3 ②), 묶기(P4) → 226·229
- DB 저장·`parse_result_s3_key` 기록 → 228
- Notion·Jira 수정

## 10/28 구현 중 정한 것·바뀐 것

- 열린 질문 답(10/28 재현): 1 제주 응답 전체를 fixture로 넣음, 2 실제 Upstage는 1회 확인(S3는 하지 않음), 3 후속 티켓 [S15P31A303-269](https://ssafy.atlassian.net/browse/S15P31A303-269) 만듦, 4 조항 종류는 이대로
- 항목 재분할: `*`·※ 줄 다음에 같은 요소 안에서 이어지는 줄은 그 주석에 붙인다(PoC는 항목 본문 끝에 붙였다). 주석 문장이 두 줄로 나뉜 경우를 위해서다
- 외부 오류: Upstage `ExternalServiceError`는 `DocumentParseError`로 감싸지 않고 그대로 올린다. 401·402·403이면 배치를 멈출지 worker가 상태 코드로 정해야 해서다
- 테스트 폴더: `ai/tests/parse/`(`test_postprocess.py`·`test_document.py`·`test_jeju_notice.py`), `ai/tests/store/test_object_store.py`(botocore Stubber), fixture `ai/tests/fixtures/upstage_responses/`
- 문서: `ai/README.md` 테스트 폴더 트리에 parse·store 추가

## 열린 질문

1. **제주 청년매입 테스트 데이터**: CI에서 도는 테스트에는 Upstage 응답이 필요하다. shim에 PoC 때 받은 응답(29쪽, 784KB, words 없음)이 있다. 이 응답을 `ai/tests/fixtures/upstage_responses/`에 넣을지(공고 PDF는 넣지 않음, 응답은 공개 공고의 파싱 결과), 아니면 몇 쪽만 잘라 넣을지. 추천: 전체를 넣는다(전체 실행 대조가 완료 기준 3이라서). 크기가 걸리면 자격·표가 있는 1~4쪽만
2. **실제 Upstage·S3 확인**: 제주 PDF를 words = true로 1회 부르면 29쪽(약 29크레딧, 약 $0.29). S3는 ai-worker 키가 로컬 `.env`에 있어야 한다. 해 볼지. 안 하면 테스트는 가짜 Upstage·메모리 저장소로만 돈다
3. **미룬 것 티켓**: P2 ⑥(words·괘선 좌표)과 쪽 경계 문단 잇기를 후속 티켓 하나로 만들지
4. **조항 종류**: 225는 제목 경로 낱말 규칙으로 임시 값을 넣고 226이 묶음 분류로 덮어쓴다. 이렇게 나눠도 되는지
