# S15P31A303-531 — 배치 회차 모으기에서도 바꾼 PDF를 저장해 다시 변환·파싱하지 않게

## 1. 머리말

- 티켓: [S15P31A303-531](https://ssafy.atlassian.net/browse/S15P31A303-531)
- 브랜치: `fix/S15P31A303-531-convert-pdf-store`
- 계획서: [S15P31A303-531-convert-pdf-store.md](../../plan/ai/S15P31A303-531-convert-pdf-store.md)
- 한 줄 요약: 변환 함수가 파싱 함수처럼 진짜 S3 저장소를 쥐게 했다. 그래서 Claude API 배치의 회차 모으기에서도 바꾼 PDF가 한 번 저장된다. 이후 회차와 마지막 실행은 같은 PDF를 다시 쓴다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/convert_pdf.py` | `build_pdf_converter(store, convert)` → `PdfConverter`(문서, 원본 → 저장해 둔 PDF). `attach_converted_pdfs`가 이 함수를 받는다. `convert_to_pdf`는 임시 폴더를 `HOME`으로 넘긴다 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `PipelineDeps.convert_pdf: PdfConverter`. 부르는 곳은 `deps.convert_pdf(document, content)`다 |
| `ai/src/oinkoink_ai/worker/__main__.py` | 서버 배치에 `build_pdf_converter(store)`를 넘긴다 |
| `ai/src/oinkoink_ai/worker/README.md` | `convert_pdf.py` 줄에 531 설명 |
| `ai/tests/worker/test_pipeline.py` | 회차 모으기 두 번 + 마지막 실행에서 변환 1번, 같은 PDF로 파싱 3번 |
| `ai/tests/worker/test_convert_pdf.py` | 바뀐 함수 모양에 맞춤 |

## 3. 코드

- **원인**
  - 523은 바꾼 PDF를 `deps.store`에 저장했다.
  - Claude API 배치(515)의 회차 모으기는 `deps.store`를 쓰기를 버리는 `_ReadOnlyStore`로 바꿔 돈다. 그래서 PDF가 남지 않았다.
  - LibreOffice PDF는 바꿀 때마다 바이트가 다르다. ai 이미지에서 같은 HWP를 두 번 바꾸니 해시가 `596802…`와 `631160…`으로 달랐다.
  - 그래서 회차마다 다시 바꾸고, PDF 해시가 달라 Upstage 파싱 캐시도 맞지 않았다.
- **고친 방법**: 파싱 함수(`build_upstage_parse(upstage, store)`)가 진짜 저장소를 쥐는 것과 같은 모양으로 맞췄다. 변환 함수는 만들 때 받은 저장소에 PDF를 둔다. 파이프라인 저장소가 쓰기를 버려도 PDF는 남는다.
- **임시 `HOME`**: 앱 사용자에게는 홈이 없어서 soffice가 dconf·글꼴 캐시 경고를 냈다. 파일마다 쓰는 임시 폴더를 `HOME`으로 넘긴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest` | 1772 passed, 48 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 새 테스트: 쓰기를 버리는 저장소로 두 번, 진짜 저장소로 한 번 실행 | 변환 1번, 세 번 모두 같은 PDF(`%PDF-qna-1`)로 파싱 |
| `docker build -t oinkoink-ai:531 ai` 후 `app` 사용자로 개발셋 HWPX 11개·HWP 2개 | 13개 성공(순차 12.6초). `HOME`을 준 soffice는 경고 없이 끝남 |

### 생략·실행 불가 항목과 이유

- 실제 Claude API 배치 회차로는 돌려 보지 않았다(과금). 회차 모으기와 같은 저장소 모양(`_ReadOnlyStore`)으로 단위 테스트했다.
- DB 테스트(`-m db`)는 돌리지 않았다. 저장 코드는 바꾸지 않았다.

### 최신 기준 브랜치 반영 여부

`origin/develop`(`d1c8d0c`, 523 머지)에서 브랜치를 만들었다. push 전에 develop을 다시 확인한다.

## 5. 남은 것·위험

- **미충족 완료 기준**: 리뷰와 develop Merge. 05:00 배치 전에 머지·배포되지 않으면, 그 배치에서는 파싱하는 HWP·HWPX가 회차마다 다시 바뀌고 파싱된다. 결과는 맞고 Upstage 비용과 시간만 더 든다.
- **523 일회성 변환에서 실패한 1건**: 정선 「개인정보 수집·이용 및 제3자 제공 동의서」 HWPX(`5aac9dd7…`)는 H2Orestart가 읽지 못한다(Unspecified Application Error, 로컬에서도 재현). 그 파일은 원본 내려받기로 남는다.
- **529와 겹칠 수 있는 곳**: 529(배치 회차 합치기, 다른 세션)가 `pipeline.py`의 `_run_with_batches` 근처를 바꾼다. 먼저 머지되는 쪽 뒤에 rebase한다.
