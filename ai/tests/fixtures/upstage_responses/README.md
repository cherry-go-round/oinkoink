# Upstage 응답 원본

Upstage Document Parse가 공개 공고문 PDF를 파싱한 응답을 그대로 둔다. 파싱 후처리(`oinkoink_ai.parse`)를 Upstage를 부르지 않고 시험하는 데 쓴다. 공고 PDF는 저장소에 넣지 않는다.

| 파일 | 원본 | 옵션 | 쓰는 곳 |
| --- | --- | --- | --- |
| `jeju-youth-purchase-notice.json` | LH [제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고문 PDF (`2015122300020842_1.pdf`, 29쪽, content_hash `b40127b8…`) | standard, coordinates, html·text·markdown, **words 없음** (PoC 148, 10/26 호출, 모델 `document-parse-260930`) | `tests/parse/test_jeju_notice.py`. 222 샘플(`extraction_samples/jeju-youth-purchase.json`) 조항과 대조. `tests/extract/`(묶기·실제 추출 출력) |
| `jeju-youth-purchase-qna.json` | 같은 공고의 첨부 「청년 매입임대주택 관련 Q&A」 HWPX (`2015122300020842_2.hwpx`, Upstage 9쪽, content_hash `52279bd5…`) | 위와 같음, words 없음 (PoC 10/27 호출) | `tests/extract/`. 공고문 "Q&A Ⅰ-1"(부모 범위) 참조가 이 문서 조항(C-52279bd5-0003~0005)에 붙는지 본다(161) |
| `sh-309337-p12-words.json`·`sh-309337-p39-words.json` | SH 임대 공고문 PDF(`shim` PoC `sh_07/files/309337_1.pdf`, 64쪽, content_hash `c8036b71…`)의 12쪽(임대표)·39쪽(서류표 3개)만 잘라 보낸 응답이라 `page`가 1이다 | standard, coordinates, html·text·markdown, **words 있음** (PoC 150, 10/26·10/27 호출, 모델 `document-parse-260930`) | `tests/parse/test_coords.py`. 표 행 상자 25/25행·19/19행(269) |
| `sh-309337-rulings.json` | 위 두 쪽 원본 PDF(12쪽·39쪽)에서 pdfplumber로 읽은 표 가로 괘선 y(0~1, 위 기준). 표 요소 `id`별 | 269 `PdfRulings.for_table` 결과 | `tests/parse/test_coords.py` |

- 내용은 응답과 같고, diff가 읽히게 요소를 한 줄에 하나씩 썼다.
- 서버의 파싱 옵션은 `words = true`라서(파이프라인 P1) 제주 응답과 옵션 해시가 다르다. 후처리 입력으로만 쓴다.
- 응답 안의 html은 신뢰하지 않는 데이터다. 테스트는 글자만 읽는다.
