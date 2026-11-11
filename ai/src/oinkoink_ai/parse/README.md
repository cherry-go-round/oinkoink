# parse

공고 PDF(와 HWP·HWPX)를 Upstage Document Parse로 읽어 조항으로 바꾼다. 관련 기능: SYS-04. 파이프라인 ver1.3의 P0(②③)·P1·P2(S15P31A303-225).

## 진입점

```python
from oinkoink_ai.parse import parse_document

result = parse_document(document, content, upstage=upstage_client, store=object_store)
# result.clauses: 스키마 Clause 목록 / result.extras: clause_id → 처리용 칸(저장하지 않음)
```

- `upstage`: `core.upstage.UpstageClient`(또는 같은 모양의 가짜). `store`: `store.object_store.S3ObjectStore`·`MemoryObjectStore`.
- 같은 파일(content_hash)·같은 옵션의 응답이 S3 `parsed/{content_hash}/{옵션 해시}.json`에 있으면 Upstage를 부르지 않는다. 다른 공고의 같은 파일도 재사용된다.
- 실패: 열람 암호 → `DocumentParseError(ENCRYPTED_PDF)`(Upstage 호출 없음), 깨진 파일·후처리 예외 → `DocumentParseError(PARSE_FAILED)`. Upstage 오류(`ExternalServiceError`)는 그대로 올린다. 401·402·403이면 배치의 Upstage 호출을 멈출지 worker가 정한다.

## 파일

| 파일 | 하는 일 | 파이프라인 |
| --- | --- | --- |
| `document.py` | `parse_document`: 해시 재사용 → Upstage(PDF는 100쪽 넘으면 나눠 보내고 쪽을 되돌림, HWP·HWPX는 원본 그대로 1번, 229) → 응답·호출 기록 S3 저장 → `build_clauses`. 그 밖의 형식은 PARSE_FAILED | P0 ②, P1 |
| `pdf.py` | 쪽 수·열람 암호 확인(권한 제한 PDF는 빈 암호로 열고 진행. AES는 `cryptography` 필요, 359), 쪽 나누기 | P0 ③, P1 |
| `blocks.py` | 응답 요소 → 블록(쪽 0부터, 좌표 `[x0, y0, x1, y1]` 0~1), 인쇄 쪽(header·footer, 2-up은 반쪽별, SH "www.i-sh.co.kr \| 5" 꼴, 512) | P2 ①② |
| `sections.py` | 제목 기호(번호 장 > 기호 없는 큰 제목 > `4-2`·`3-2-1.` > `가.`·`①`·`➜` > `(1)` > ○·■·￭·ㅇ·◎ > ▷·▶·【…】)로 section_path. 번호 장은 번호 차례로 가른다(408). 점 없는 번호 「4 신청자격」, 「04 \| …」, 로마숫자도 장이다(511). 장 길이는 뒤 괄호·콜론 뒤를, 계층 제목은 뒤 단지 목록 괄호를 빼고 잰다. 글머리 줄(「- …」)·문장(「…니다.」)·날짜·서식 낱말·법령 조문·요건 항목 줄은 heading으로 와도 제목이 아니다(511). 공급구분 큰 제목(「우선공급」) 아래 기호 없는 제목은 계층 단계, 계층이 열린 뒤 다른 큰 제목은 가장 아래 단계다. Upstage heading 분류는 쓰지 않는다 | P2 ③ |
| `items.py` | 번호 항목 재분할(①②·㉮㉯, `*`·※는 앞 항목에). 항목 좌표는 그 줄의 단어 상자(269) | P2 ④ |
| `tables.py` | 표 html → 칸 격자(rowspan·colspan), 쪽 넘는 표 잇기(512: 머리행 없는 다음 쪽 표도 열 수가 같으면 잇고 반복 머리행은 뺀다), 행 조항 글, 칸 숫자 「1 ,282,119」 공백 지우기(512), 머리행 없이 「1순위 | …」로 시작하는 순위 표는 첫 행도 데이터(501, 「1 순 위」처럼 띄어 써도 657) | P2 ⑤ |
| `coords.py` | 표 행·항목 좌표(269, PoC 150). 행 칸 낱말을 표 요소 단어(Upstage `words`)와 앞에서부터 맞춰 글자 줄을 잡고, 이웃 행 경계를 PDF 가로 괘선(pdfplumber)에 맞춘다. 괘선이 없으면 틈 가운데. 낱말 절반 이상이 맞아야 상자를 내고(`row_coord_source = WORDS`), 아니면 표 상자(`TABLE`)다. PDF를 못 열거나 돌린 쪽이면 괘선만 건너뛴다. 서버 배치는 HWP·HWPX를 바꾼 보기용 PDF로 파싱한다(523). 바꾸지 못했거나 `run-local`로 원본을 파싱하면 PDF가 없어 괘선 없이 단어로만 맞춘다(원문 뷰어는 PDF만 연다) | P2 ⑥ |
| `text_hash.py` | 공백·"- 12 -" 꼴 쪽 번호만 지운 원문 해시 | P2 ⑦ |
| `clause_kind.py` | 제목 경로 낱말로 임시 조항 종류. 226이 묶음 분류로 덮어쓴다. 제목은 빈칸을 지우고 본다(613, 「2 . 입 주 자 격」) | P3 ① |
| `house_pdf.py` | 주택목록 PDF → (머리글, 값) 행(514). Upstage 없이 pdfplumber로 글자층 표를 읽는다. Upstage가 칸을 섞어 읽는 주택목록 PDF용. 머리행 찾기는 `sheet.py`와 같은 규칙 | P2b |
| `sheet.py` | 주택목록 xlsx → 시트 행(285). Upstage·LLM 없이 값만 읽는다. 머리글 찾기, 다단 머리글, 병합 셀, 숨긴 시트 건너뛰기, 행 상한 2만 | P2b |

조항 id: 블록 `C-{content_hash 앞 8자}-{순번 4자리}`, 항목 `{블록 id}-i{nn}`, 표 행 `{표 첫 블록 id}-r{nnn}`, 시트 행 `C-{content_hash 앞 8자}-s{시트 순서}-r{엑셀 행 5자리}`.

## 아직 하지 않는 것

- 쪽 경계에서 갈라진 문단 잇기. 블록 조항 id가 순번이라 이으면 id·글이 바뀐다(269에서 뺌).
- 칸 단위 좌표(세로 괘선), 뭉친 칸을 괘선으로 다시 나누기.
- 파싱 대상 고르기(P0 ①), 공고일·경로(P2c) → 229·226.
- 옛 엑셀 형식 `.xls`, ZIP 안의 엑셀. 표본에 없어 `.xls`는 `PARSE_FAILED`로 둔다.

## 두지 않는 것

- 조항의 뜻 해석·규칙 만들기 → `extract/`.
- DB 저장, `document.parse_result_s3_key` 기록 → `store/`(228).
- HWP·HWPX를 보기용 PDF로 바꾸기(P0 ④) → `worker/convert_pdf.py`(523, soffice). 파이프라인이 바꾼 PDF를 이 모듈에 넘긴다. 523 전에 원본으로 파싱한 근거 위치는 `relocate-evidence`(615)로 옮겼다.
- 파싱에 실패한 공고를 "지원 불가"로 처리하는 코드. 실패는 처리상태 "실패"로 남기고 이전 버전을 유지한다(worker).
