# S15P31A303-523 — 첨부 HWP·HWPX를 PDF로 변환해 저장하고 기존 파일 변환

## 1. 머리말

- 티켓: [S15P31A303-523](https://ssafy.atlassian.net/browse/S15P31A303-523)
- 브랜치: `feat/S15P31A303-523-hwp-to-pdf`
- 계획서: [S15P31A303-523-hwp-to-pdf.md](../../plan/ai/S15P31A303-523-hwp-to-pdf.md)
- 한 줄 요약: HWP·HWPX 첨부를 보기용 PDF로 바꿔 `converted/`에 두고, 앱이 그 PDF를 뷰어로 열게 했다.
  - 바꾸는 도구는 LibreOffice + H2Orestart이고, ai 이미지에 넣었다.
  - 파싱하는 HWP·HWPX는 바꾼 PDF로 파싱한다. 근거 좌표가 뷰어 PDF와 맞는다.
  - 원본은 A10 `originalFile`로 내려받는다.
  - 이미 저장한 파일은 일회성 명령 `convert-pdf`로 바꾼다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/Dockerfile` | 실행 단계에 넣은 것: `libreoffice-writer-nogui`·`libreoffice-java-common`·`default-jre-headless`, 글꼴 `fonts-nanum`·`fonts-noto-cjk`, H2Orestart 0.8.0(sha256 확인, `unopkg add --shared`) |
| `ai/src/oinkoink_ai/worker/convert_pdf.py`(새) | 함수 4개: `convert_to_pdf`(soffice 실행), `ensure_converted_pdf`(S3에 한 번만), `attach_converted_pdfs`(파싱하지 않는 첨부), `backfill_converted_pdfs`(일회성) |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `PipelineDeps.convert_pdf`. 원본 저장 뒤 HWP·HWPX를 바꾸고, 바꾼 PDF로 파싱한다 |
| `ai/src/oinkoink_ai/worker/__main__.py` | 서버 배치에 `convert_pdf=convert_to_pdf`를 넘긴다. `convert-pdf [--apply]` 하위 명령 |
| `ai/src/oinkoink_ai/store/converted_documents.py`(새) | 대상 원본 고르기(`list_unconverted_files`), `payload_json`에 키 더하기(`mark_converted`) |
| `ai/src/oinkoink_ai/store/object_store.py` | `build_converted_key` → `converted/{원본 content_hash}.pdf` |
| `ai/src/oinkoink_ai/schema/models.py`, `ai/schema/extraction-result-1.5.schema.json` | `Document.converted_s3_key`(선택 칸, `payload_json`에 저장) |
| BE `NoticeEvidenceQueryRepository`·`JdbcNoticeEvidenceQueryRepository` | `NoticeFile.convertedKey`(`payload_json.converted_s3_key`), `viewerFormat()`·`viewerKey()` |
| BE `NoticeFileService` | A10 `format`·`openAction`·`originalFile`, A9 `-original` |
| BE `NoticeEvidenceService` | A7·A8 `document.format`도 보기 형식 |
| 테스트 | AI `tests/worker/test_convert_pdf.py`(새, 5개)·`test_pipeline.py`(2개 더함). BE `NoticeFileConvertedPdfTest`(새, 2개)·`NoticeEvidenceServiceTest`(1개 더함), `NoticeFile` 생성 2곳 |
| 문서 | `docs/api/notice-analysis-api.md` A9·A10·변경 이력, `worker/README.md`, `store/README.md` |
| `shim/2026-11-08/523/`(저장소 밖) | 변환 결과 쪽 이미지, 시험 이미지 Dockerfile |

## 3. 코드

- **도구**
  - 확장 없는 LibreOffice는 HWPX·HWP 5.0을 열지 못한다. H2Orestart(HWP·HWPX 읽기 확장)가 Java라 JRE도 넣었다.
  - H2Orestart는 GPLv3다. 우리 코드와 링크하지 않고 `soffice`가 읽기만 한다.
  - 반각 가운뎃점(U+FF65)이 나눔 글꼴에 없어 ☒로 나왔다. 그래서 Noto CJK를 더했다.
- **이미지**
  - 설치 층을 코드 층보다 앞에 두어, 버전이 바뀌어도 이 층은 다시 쌓이지 않는다.
  - 로컬 빌드 크기는 186MB → 1.03GB다. 서버 디스크 여유는 231GB다.
- **실행**
  - 파일마다 새 임시 프로필(`-env:UserInstallation`)을 쓴다. `app` 사용자에게는 홈이 없고, 동시에 돌 때 프로필 잠금이 겹치지 않아야 하기 때문이다.
  - 120초가 넘으면 프로세스 묶음째 끈다(`start_new_session` + `killpg`).
  - 결과가 `%PDF-`로 시작하지 않으면 실패로 본다.
- **저장**
  - `s3_key`는 트리거가 바꾸지 못하게 막는다. 그래서 원본 행은 그대로 두고, 계약 선택 칸 `converted_s3_key`(→ `payload_json`)에 키를 남긴다. DB 마이그레이션은 없다.
  - PDF는 원본 해시당 한 번만 바꾼다. S3에 있으면 다시 쓴다.
- **파싱**(11/08 재현님 제안)
  - 파싱하는 HWP·HWPX는 바꾼 PDF를 Upstage에 보낸다.
  - 파싱에 넘기는 문서는 `file_format: PDF`, `content_hash: PDF 해시`인 사본이고, `document_id`는 원본 그대로다. 그래서 조항은 원본 문서 행에 붙는다.
  - 파싱 캐시와 조항 id 접두어는 PDF 해시를 쓴다. 조항 id 접두어는 파생 id 이름에만 쓰이고 문서를 찾는 데는 쓰이지 않는다.
  - 바꾸지 못하면 지금처럼 원본을 보낸다.
  - `run-local`은 변환 함수를 넘기지 않아 개발셋 재현이 그대로다.
- **BE**
  - 보기용 PDF가 있으면 그 줄은 `format: PDF`, `openAction: PDF_VIEWER`로 낸다. `fileId`는 원래 문서 id다.
  - 원본은 `originalFile`로 낸다: `<문서 id>-original`, 원래 형식, `DOWNLOAD`.
  - A9는 `-original`이면 원본 키에, 아니면 보기용 PDF 키(없으면 원본 키)에 서명한다. 보기용 PDF가 없는 문서의 `-original`은 404다.
  - FE는 이미 `originalFile`을 「원본(HWPX) 받기」로 보여 주므로 바꿀 것이 없다.
- **계획과 달라진 것**
  - 일회성 명령을 별도 모듈(`convert_backfill`) 대신 기존 하위 명령 방식(`fill-complexes`·`refresh-nearby`)에 맞춰 `convert-pdf`로 두었다.
  - 문서가 아닌 바이트도 soffice가 일반 글로 읽어 PDF를 만든다. 입력 필터(`--infilter=Hwp2002_File`)를 줘도 같다. 그래서 필터는 넣지 않았다. 대상은 수집 때 파일 내용으로 HWP·HWPX를 확인한 파일뿐이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest` | 1762 passed, 48 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `backend/`에서 `./gradlew test` | 1196 tests, 실패 0 |
| `./gradlew checkstyleMain checkstyleTest` | 통과 |
| 시험 이미지(같은 기본 이미지 + 도구)로 개발셋 HWPX 11개·HWP 2개 변환, 첫 쪽을 눈으로 확인 | 13개 모두 변환. 표·색·QR 그림이 원본 배치대로 나옴. 금융정보 동의서 1개는 입력 칸 네모가 조금 겹침 |
| `docker build -t oinkoink-ai:523 ai` 후 그 이미지 안에서 `app` 사용자로 `convert_to_pdf` 13개 | 13개 성공. 파일당 0.6~2.2초(순차 12.5초), 3개씩 동시 6개는 2.4초. 글꼴은 나눔·Noto CJK가 들어가고 가운뎃점이 나옴 |

### 생략·실행 불가 항목과 이유

- 실제 Upstage로 바꾼 PDF를 파싱해 보지 않았다(파싱 비용). 파이프라인 테스트에서 가짜 파싱이 PDF 형식·PDF 바이트를 받는 것만 확인했다.
- `convert-pdf`의 SQL은 단위 테스트에서 가짜로 바꿔 끼웠고, DB 테스트(`-m db`)는 돌리지 않았다. 서버에서는 `--apply` 없이 먼저 돌려 건수를 본다.
- 서버 적재·FE 확인은 머지·배포 뒤에 한다.

### 최신 기준 브랜치 반영 여부

`origin/develop`(`c96eeac`)에서 브랜치를 만들었다. 그 뒤 develop에 522가 머지됐다(`6f4fe8f`). 겹치는 파일은 `docs/api/notice-analysis-api.md`이고 다른 절이다. 커밋한 뒤 rebase하고 검사를 다시 돌린다.

## 5. 남은 것·위험

- **미충족 완료 기준**
  - 개발 서버에서 `convert-pdf` 실행(대상 건수·결과 기록, 재현님)
  - 원문 뷰어에서 변환한 PDF가 열리는지 확인(FE)
  - 리뷰와 develop Merge
- **머지 시점**: 머지하면 ai-worker가 다시 배포된다. 11/09 05:00 첫 Claude API 배치(527 기준값)가 끝난 뒤(08:30 이후)에 머지하는 것을 권한다.
- **이미 적재한 HWP 파싱 공고**: 다시 추출하기 전까지 근거 좌표가 원본 HWP 기준이다. 바꾼 PDF 위에서는 강조 상자가 조금 어긋날 수 있다. 서버 건수를 본 뒤 다시 추출할지 정한다.
- **변환이 이상하게 된 PDF**: H2Orestart가 못 읽은 HWP를 LibreOffice가 일반 글로 읽어 엉뚱한 PDF를 만들 수 있다. 원본은 「원본 받기」로 늘 받을 수 있다.
- **다시 적재하면 키가 빠진다**: 적재 스크립트로 옛 추출 결과를 다시 적재하면 `payload_json`을 다시 써서 키가 빠진다. 그때는 `convert-pdf --apply`를 다시 돌린다.
- **그대로 둔 것**
  - ZIP 안 양식은 바꾸지 않는다(그대로 내려받기).
  - 받지 않은 공고문 HWP를 PDF 줄에 붙이는 일은 하지 않았다.
