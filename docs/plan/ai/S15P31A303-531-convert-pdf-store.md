# S15P31A303-531 — 배치 회차 모으기에서도 바꾼 PDF를 저장해 다시 변환·파싱하지 않게

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-531
- 브랜치: `fix/S15P31A303-531-convert-pdf-store`
- 완료 기준:
  - [ ] 회차 모으기(쓰기를 버리는 저장소)로 여러 번 돌려도 변환은 한 번이고, 바꾼 PDF가 S3에 남는다(단위 테스트)
  - [ ] soffice 실행에 임시 HOME을 줘 dconf·글꼴 캐시 경고를 없앤다. ai 이미지 안에서 변환을 다시 확인한다
  - [ ] pytest·ruff, 리뷰와 develop Merge(새벽 배치 시간 05:00~08:30은 피한다)

## 왜 필요한가

- 523은 바꾼 PDF를 파이프라인 저장소(`deps.store`)에 저장한다. 그런데 Claude API 배치(515)의 회차 모으기는 쓰기를 버리는 `_ReadOnlyStore`를 넘기므로, 바꾼 PDF가 남지 않는다.
- LibreOffice PDF는 바꿀 때마다 바이트가 다르다. ai 이미지에서 같은 HWP를 두 번 바꾸니 해시가 달랐다(`596802…`, `631160…`).
- 그래서 파싱하는 HWP·HWPX는 회차마다 다시 바뀌고, PDF 해시가 달라 Upstage 파싱도 매번 다시 부른다. 비용과 시간이 더 든다(461 세션이 찾음, 11/08).
- 파싱 함수(`build_upstage_parse(upstage, store)`)는 진짜 저장소를 쥐고 있어 이 문제가 없다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/worker/convert_pdf.py`
  - `build_pdf_converter(store, convert=convert_to_pdf)`: (문서, 원본) → 보기용 PDF. 진짜 저장소에 한 번만 둔다.
  - `attach_converted_pdfs`가 이 함수를 받게 한다.
  - `convert_to_pdf`에 임시 `HOME`을 넘긴다.
- `ai/src/oinkoink_ai/worker/pipeline.py`: `PipelineDeps.convert_pdf`의 타입을 위 함수로 바꾸고, 부르는 곳을 맞춘다.
- `ai/src/oinkoink_ai/worker/__main__.py`: 서버 배치에 `build_pdf_converter(store)`를 넘긴다.
- 테스트
  - `tests/worker/test_pipeline.py`: 쓰기를 버리는 저장소로 두 번 돌려도 변환은 한 번이고 PDF가 진짜 저장소에 남는지
  - `tests/worker/test_convert_pdf.py`: 바뀐 함수 모양에 맞춘다.
- `ai/src/oinkoink_ai/worker/README.md`: 한 줄

## 검증 — 단계 → 확인 방법

- `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- ai 이미지를 다시 빌드해 `app` 사용자로 개발셋 HWPX·HWP를 바꾼다. 경고 없이 바뀌는지 본다.

## 하지 않을 것

- PDF 바이트를 같게 만들기(만든 시각 지우기 등). 저장한 PDF를 다시 쓰면 충분하다.
- H2Orestart가 못 읽는 파일(정선 개인정보 동의서 1건) 고치기. 그 파일은 원본 내려받기로 남는다.

## 열린 질문

- 없음(11/08 재현님 확인: 여기서 고친다)
