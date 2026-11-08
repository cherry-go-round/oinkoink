# S15P31A303-523 — 첨부 HWP·HWPX를 PDF로 변환해 저장하고 기존 파일 변환

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-523
- 브랜치: `feat/S15P31A303-523-hwp-to-pdf`
- 완료 기준:
  - [ ] 변환 도구를 정한다(라이선스·이미지 크기·변환 품질). 개발셋 HWPX 11개와 HWP 표본으로 변환 결과를 눈으로 확인한다
  - [ ] 저장 방식을 BE와 정한다. 원본은 두고 보기용 PDF 키를 더할지, 문서 행을 PDF로 바꿀지 정한다. DB 칼럼이 늘면 마이그레이션을 같은 MR에서 한다
  - [ ] 수집 단계에서 HWP·HWPX 첨부를 PDF로 변환해 S3에 저장한다. 변환이 실패해도 공고 처리는 멈추지 않는다
  - [ ] 이미 저장한 HWP·HWPX 첨부를 변환하는 일회성 명령을 만들고 개발 서버에서 돌린다(대상 건수·결과 기록)
  - [ ] 원문 뷰어에서 변환한 PDF가 열리는 것을 확인한다(FE)
  - [ ] pytest·ruff, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

앱 원문 뷰어는 PDF만 연다. 그래서 HWP·HWPX 첨부(LH Q&A·서류 양식·매뉴얼, PDF가 없는 공고문 HWP)는 지금 내려받기(`DOWNLOAD`)로만 나간다. 수요일 2차 릴리즈 전에 이 파일들을 앱 안에서 볼 수 있게 한다(FE 요청).

## 조사 결과(11/08)

- **이미 정해 둔 자리**
  - S3 경로 규칙: `converted/{원본 content_hash}.pdf`. 원본과 1:1이고 다시 변환하지 않는다(`infra/s3/README.md`). ai-worker 쓰기와 backend 읽기·서명 권한도 이미 있다.
  - A10 `originalFile`: 한 줄에 「뷰어용 PDF + 원본」을 담는 칸이다. FE는 이미 `originalFile`이 있으면 「원본(HWPX) 받기」 메뉴를 띄운다(`NoticeInfoTab.tsx`).
- **DB 제약**: 트리거가 `notice_document.s3_key`를 한 번 채우면 바꾸지 못하게 막는다. 그래서 원본 행은 그대로 두고 보기용 PDF 키를 따로 남긴다.
- **변환 시험**: 서버와 같은 기본 이미지(`python:3.12.15-slim-trixie`)로 시험했다. 확장 없는 LibreOffice는 HWPX·HWP 5.0을 열지 못한다. 그래서 아래 도구 조합으로 개발셋 HWPX 11개와 HWP 2개를 바꿨다.
  - **결과**: 13개 모두 변환됐고, 합계 약 10초 걸렸다. 표·글자·색·QR 그림이 원본 배치대로 나온다.
  - **글꼴**: 반각 가운뎃점(U+FF65)이 나눔 글꼴에 없어 ☒로 나왔다. Noto CJK를 더하자 고쳐졌다.
  - **남은 차이**: 금융정보 동의서 1개는 입력 칸 네모가 조금 겹친다. 읽는 데는 지장이 없다.
- **대상 규모**: 개발셋 저장소에 HWPX 49개, HWP 2개가 있다. 서버 건수는 아래 「검증」의 SQL로 센다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 변환 도구 | LibreOffice Writer 헤드리스(`libreoffice-writer-nogui`) + Java(`default-jre-headless`, `libreoffice-java-common`) + **H2Orestart 0.8.0**(HWP·HWPX 읽기 확장) + 글꼴 `fonts-nanum`·`fonts-noto-cjk` | 서버용 리눅스에서 HWP 5.0·HWPX를 둘 다 여는 사실상 유일한 길이다. pyhwp는 HWP 5.0만 되고 AGPL이다. 한컴 변환기는 리눅스 서버용이 없다 |
| 라이선스 | LibreOffice MPL-2.0, H2Orestart GPLv3(바이너리 무료 사용). 우리 코드와 링크하지 않고 별도 프로그램(`soffice`)으로 실행만 한다 | 이미지 안 도구를 실행만 하므로 우리 코드에 GPL 의무가 생기지 않는다 |
| 이미지 | **ai 이미지 하나에 넣는다.** 186MB → 약 890MB(+700MB). H2Orestart는 빌드 때 GitHub 릴리스에서 받고 sha256(`f36c19fa…1d62c`)을 확인한다 | ai-api·ai-worker가 같은 이미지를 쓴다. 이미지를 나누면 CI·compose(인프라)까지 바뀌어 수요일에 맞추기 어렵다. 서버 디스크 여유는 재현님이 확인한다 |
| 실행 | `soffice --headless --convert-to pdf`를 파일마다 새 임시 프로필(`-env:UserInstallation`)로, 시간 제한 120초로 실행한다 | 앱 사용자에게는 홈 폴더가 없다. 동시에 돌아도 프로필 잠금이 겹치지 않아야 한다 |
| 저장 | 원본 행은 그대로 둔다. 바꾼 PDF는 `converted/{content_hash}.pdf`에 두고, 문서 계약에 선택 칸 `converted_s3_key`를 더한다(→ `payload_json`). **DB 마이그레이션은 없다** | `s3_key`는 트리거가 막는다. 스키마 1.5는 이전에도 선택 칸을 더해 왔다(294 등). BE는 `payload_json`에서 읽는다 |
| 변환 시점 | 결과의 문서 목록을 만든 뒤 저장하기 전에, HWP·HWPX이고 `s3_key`가 있는 문서를 바꾼다. 파싱하는 문서(`pipeline._save_raw`)와 파싱하지 않는 첨부(`batch._build_extra_documents`)가 모두 대상이다. 같은 해시의 PDF가 S3에 있으면 다시 바꾸지 않는다 | Q&A·양식은 파싱하지 않는 첨부라 두 경로를 다 거쳐야 한다 |
| 실패 | 변환 실패·시간 초과면 `converted_s3_key`를 비우고 경고 로그를 남긴다. 공고 처리는 계속한다 | 완료 기준 3 |
| 파싱 | 파싱하는 HWP·HWPX(공고문 HWP 등)는 **바꾼 PDF를 Upstage에 보낸다**(11/08 재현님). 변환에 실패하면 지금처럼 원본 HWP를 보낸다. 문서 행은 원본(HWP, 원본 해시) 그대로이고, 파싱 캐시·조항 id 접두어는 PDF 해시를 쓴다 | 근거 좌표가 뷰어에서 여는 PDF 기준이 된다. PDF 표 행 경계(269)도 쓸 수 있다. 개발셋 공고문은 모두 PDF라 평가에는 영향이 없다. 이미 적재한 HWP 파싱 공고는 다시 추출하기 전까지 예전 좌표다 |
| A10 | 바꾼 PDF가 있으면 그 줄을 `format: PDF`, `openAction: PDF_VIEWER`로 낸다. `fileId`는 원래 문서 id 그대로 둔다. `originalFile`은 `{fileId: "<문서 id>-original", format: HWPX, openAction: DOWNLOAD}`로 낸다 | 문서 id를 그대로 두어 A7·A8 근거의 `fileId`도 같은 PDF를 연다. FE는 고칠 것이 없다 |
| A9 | `<문서 id>`면 바꾼 PDF가 있을 때 그 키에 서명한다. `<문서 id>-original`이면 원본 `s3_key`에 서명하고 `DOWNLOAD`로 낸다 | 문서 행·마이그레이션을 늘리지 않는다 |

## 할 일 — 파일 단위

- **AI 변환과 저장**
  - `ai/Dockerfile`: 실행 단계에 LibreOffice·Java·글꼴·H2Orestart를 설치한다(sha256 확인, `unopkg add --shared`).
  - `ai/src/oinkoink_ai/worker/convert_pdf.py`(새 파일)
    - `convert_to_pdf(content, extension) -> bytes | None`: soffice 실행을 맡는다.
    - `attach_converted_pdfs(documents, store, convert)`: 저장한 PDF를 다시 쓰고, 문서에 `converted_s3_key`를 채운다.
  - `ai/src/oinkoink_ai/store/object_store.py`: `build_converted_key(content_hash)`
  - `ai/src/oinkoink_ai/schema/models.py`, `ai/schema/extraction-result-1.5.schema.json`: `Document.converted_s3_key: str | None = None`
  - `ai/src/oinkoink_ai/worker/pipeline.py`: `PipelineDeps.convert_pdf`(없으면 변환하지 않음)
    - 파싱하는 문서는 바꾼 PDF로 파싱하고, 파싱하지 않는 첨부(`extra_documents`)는 S3 원본을 읽어 바꾼다.
    - 서버 배치(`run_batch_job`)만 변환 함수를 넘긴다. `run-local`은 넘기지 않아 개발셋 재현이 그대로다.
- **AI 일회성 명령**(`fill-complexes`·`refresh-nearby`처럼 worker 하위 명령으로 둔다)
  - `ai/src/oinkoink_ai/worker/__main__.py`: `python -m oinkoink_ai.worker convert-pdf [--apply]`
  - `ai/src/oinkoink_ai/store/converted_documents.py`(새 파일): 대상 문서 고르기와 `payload_json` 표시 SQL
    - DB의 HWP·HWPX 문서(`s3_key` 있음)를 해시별로 한 번씩 바꿔 `converted/`에 둔다.
    - 같은 해시의 문서 행 `payload_json`에 `converted_s3_key`를 더한다.
    - `--apply` 없이 돌리면 대상 건수만 센다. 이미 표시한 문서는 건너뛰어 다시 돌려도 된다.
- **BE**
  - `NoticeEvidenceQueryRepository`(`NoticeFile`에 `convertedKey`)와 `JdbcNoticeEvidenceQueryRepository`: `payload_json.converted_s3_key`를 읽고, `-original` id로 찾는다.
  - `NoticeFileService`: A10 `originalFile`과 바뀐 `format`·`openAction`, A9 서명 키 고르기.
  - `NoticeEvidenceService` 등 `openAction`을 쓰는 곳: 같은 규칙을 따른다.
  - 테스트: `NoticeFileServiceTest`, 저장소 테스트(바꾼 PDF가 있을 때·없을 때·`-original`)
- **문서**
  - `docs/api/notice-analysis-api.md`: A9·A10 「변환은 다음에 구현」 줄을 실제 규칙으로 바꾼다.
  - `ai/src/oinkoink_ai/worker/README.md`: 변환·일회성 명령 사용법
  - `docs/result/ai/S15P31A303-523-hwp-to-pdf.md`

## 검증 — 단계 → 확인 방법

- **단위 테스트**
  - AI: 변환 성공·실패·이미 있는 PDF·HWP가 아닌 문서, 일회성 명령의 대상 고르기. `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
  - BE: 전체 테스트(`./gradlew test`)
- **이미지**: 로컬에서 `docker build`로 크기를 확인한다. 그 이미지 안에서 개발셋 HWPX·HWP를 `convert_to_pdf`로 바꿔 쪽 이미지를 눈으로 본다.
- **서버(머지·배포 뒤, 재현님)**
  1. 대상 건수: `select file_format, count(*), count(distinct content_hash) from housing.notice_document where file_format in ('HWP','HWPX') and s3_key is not null group by 1`
  2. `convert-pdf`(건수) → `convert-pdf --apply` → 다시 `convert-pdf`(남은 0)
  3. A10에서 그 공고의 `originalFile`과 `PDF_VIEWER`를 확인한다.
- **FE**: 개발 서버 앱에서 Q&A HWPX 공고를 열어 뷰어로 열리는지, 「원본(HWPX) 받기」가 되는지 본다.

## 하지 않을 것

- 이미 적재한 HWP 파싱 공고를 바꾼 PDF로 다시 추출하기(크레딧. 필요하면 건수를 보고 따로)
- 이미지를 api용·worker용으로 나누기(필요하면 인프라 후속)
- ZIP 안 HWP 양식 풀어서 바꾸기(ZIP은 지금처럼 내려받기)
- 받지 않은 공고문 HWP(PDF가 있어 받지 않음)를 PDF 줄의 `originalFile`로 붙이기(A10 「검토 필요」 그대로)

## 열린 질문

- ~~이미지를 +700MB 키우는 것을 받아들일지~~ → 받아들인다(11/08). 서버 디스크는 남은 공간 231GB(사용 26%)다. LibreOffice 설치 층을 우리 코드 층보다 앞에 두면 버전마다 다시 쌓이지 않는다. 서버 ai 이미지는 지금 456MB이고, 3개 버전이 남아 있다.
- ~~공고문 HWP 근거 강조 위치~~ → 앞으로 처리하는 공고는 바꾼 PDF로 파싱한다(11/08). 이미 적재한 HWP 파싱 공고는 검증 1의 건수를 보고 다시 추출할지 정한다.
