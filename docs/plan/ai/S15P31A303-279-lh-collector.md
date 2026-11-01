# S15P31A303-279 — LH 공고 수집기 구현 (목록·상세·첨부 → S3)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-279
- 브랜치: `feat/S15P31A303-279-lh-collector`
- 완료 기준:
  - [ ] LH 목록 → 상세 → 첨부 받기(기간 `PAN_ST_DT`·`PAN_ED_DT`, 요청 간격·재시도, 인증키 `DATA_GO_KR_KEY` 환경 변수)
  - [ ] 첨부 분류: 공고문·별표·Q&A·주택목록(xlsx)·양식, 확장자·파일 시그니처로 실제 형식 판정, 단지 이미지(조감도·배치도 등)는 뷰어 페이지 안 주소로 받아 표시용으로 두고, 카탈로그는 받지 않고 결과에 목록만 남김, 파일 대신 HTML이면 실패
  - [ ] 원본을 S3 `raw/{content_hash}.{확장자}`에 저장(이미 있으면 다시 쓰지 않음)하고, 수집 결과(공고·첨부 메타·해시·실패 사유)를 돌려준다
  - [ ] 녹화한 API 응답·가짜 S3로 테스트(기관 사이트·실제 버킷 호출 없음)
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

230까지는 공고 3건을 손으로 받아 목록 파일(`run-local` manifest)로 넣었다. 배치 흐름(수집 → `run_notice`)을 만들려면 LH 공고를 코드로 받아 S3에 두는 첫 단계가 있어야 한다. PoC 수집 코드(`shim/poc/poc_collect.py`)는 확인용이라 기간 파라미터 이름이 틀렸고(`PAN_NT_ST_DT`·`CLSG_DT`는 API가 무시한다, 10/27 확인), 쪽 넘김·재시도·형식 판정·S3 저장이 없다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 기간 | `PAN_ST_DT`·`PAN_ED_DT`, `YYYYMMDD`. 기본 범위는 부르는 쪽이 정한다(전세임대 수시모집 때문에 1년 이상 권장) | 10/27 `lh-jeonse-collection.md` |
| 쪽 넘김 | `PAGE`를 올리며 `ALL_CNT`만큼 받는다. 한 쪽 `PG_SZ` 기본 100 | 응답 1,000건 상한 |
| 유형 | `UPP_AIS_TP_CD` 목록을 받는다(기본 `06` 임대, `13` 주거복지). 세부 유형(`AIS_TP_CD`) 거르기는 받은 뒤 코드에서 | `AIS_TP_CD` 파라미터는 무시됨 |
| 상세 | 목록 행의 `SPL_INF_TP_CD`·`CCR_CNNT_SYS_DS_CD`·`UPP_AIS_TP_CD`·`AIS_TP_CD`를 그대로 넘긴다 | `SPL_INF_TP_CD`가 비면 빈 응답 |
| 받을 첨부(분석용) | 공고문(PDF)·정정공고문·별표·Q&A·**주택목록(xlsx)**·양식·기타 문서. **공고문 HWP·HWPX는 같은 공고에 공고문 PDF가 없을 때만** 받는다. 주택목록 xlsx는 라벨과 상관없이 받는다(라벨이 "공고문(PDF)"인 xlsx도 받음) | 파이프라인은 넘긴 파일을 모두 파싱한다. PDF·HWPX를 둘 다 넘기면 같은 글을 두 번 파싱한다. 주택목록 xlsx는 285가 읽는다(결정 10·30) |
| 단지 이미지(받음, 표시용) | 상세 응답 `dsSbdAhfl`의 이미지(라벨 단지배치도·단지조감도·동호배치도·위치도·지역조감도·호실사진 등, 주소 `lhImageView2.do`)는 **받는다**. 뷰어 주소는 HTML 페이지를 주므로 ① 뷰어 HTML을 받아 첫 `<img src="…">`를 꺼내고 ② 같은 호스트(`apply.lh.or.kr`)로 그 주소를 한 번 더 요청해 이미지 바이트를 받는다. 시그니처가 JPG·PNG·BMP가 아니면 실패. `raw/{content_hash}.{jpg·png·bmp}`에 저장하고 `CollectedFile`에 `display_only=True`, 문서 종류 `OTHER`, 형식 `OTHER`(실제 확장자는 S3 키·`ext` 칸)를 단다. 파싱 대상이 아니다. 실패해도 공고 수집상태를 바꾸지 않고 수집시도에 FAILED만 남긴다 | FE가 단지 이미지를 보여 주고 싶어 함(10/30·11/01 재현). 11/01 시험: 라벨 6종 모두 뷰어 200 → 이미지 200 `image/jpeg`, 0.2~3.7MB. 녹화 공고 100건에 이미지 130행(jpg 108·png 12·bmp 9·pdf 1). `FileFormat`에 이미지 값을 더하지 않는 것은 스키마·DDL을 이번에 바꾸지 않으려는 것. 실패 정책 1.5 Q8④의 "이미지는 받지 않음"은 재현이 Notion에서 고친다 |
| 카탈로그(받지 않음) | 라벨 "카탈로그"·"정정카탈로그"는 **받지 않는다**. `CollectedFile`에 `display_only=True`·라벨·파일명·원본 URL만 남기고 해시·S3 키는 비운다. 수집시도도 남기지 않는다 | 11/01 확인: 단지 분양 홍보 팸플릿 PDF(가로 펼침 8~14쪽, 입지·교통·조감도·평면도·홍보관 안내). 파일명도 "…팸플릿/팜플렛/카탈로그.pdf". 1건 7~14MB, 녹화 공고 100건 중 34건. 판정·서류에 안 쓰고 단지 이미지와 겹친다. 1차 MVP 범위가 아니다(11/01 재현). 2차에 필요하면 남긴 원본 URL로 한꺼번에 받는다. `notice_document`는 `s3_key`·`content_hash`가 NULL을 허용하고(NULL = 아직 보관 안 함), 파일명·기관 라벨은 `payload_json`에 둔다. 11/01 시험에서 10/24에 녹화한 첨부 URL이 그대로 받혔다(8일). 오래된 공고의 URL이 계속 살아 있는지는 모르니, 죽은 URL은 상세 API를 다시 불러 새 URL을 받는다 |
| 문서 종류(`DocumentKind`) | 라벨 "공고문"·"정정공고문" → `NOTICE`(실제 형식이 XLSX면 아래 주택목록 규칙). "기타 첨부파일"은 파일명 낱말로: QnA → `QNA`, 양식·동의서·신청서·확약·각서 → `FORM`, 별표·붙임 → `APPENDIX`, 정정·변경 → `CHANGE_NOTE`. 낱말이 없으면 실제 형식으로: XLSX·XLS → `HOUSE_LIST`, ZIP → `FORM`(풀지 않음), 나머지 → `OTHER` | 녹화 응답 첨부 라벨 집계(공고문(PDF) 104 · 공고문(hwp) 102 · 기타 첨부파일 142, 확장자 hwpx 186 · pdf 154 · xlsx 43 · zip 1). 11/01 시험: ZIP 1건은 양식 HWP 3개 묶음(동의서·신청서·회사소개서) |
| 실제 형식 | 앞 바이트로 판정: `%PDF-` → PDF, OLE(`D0CF11E0A1B11AE1`) → 안에 `HWP Document File`이 있으면 HWP 아니면 XLS, ZIP(`PK`) → 안의 `mimetype`(hwp…)이면 HWPX, `[Content_Types].xml`에 spreadsheetml이면 XLSX, 그 밖은 ZIP. 라벨·확장자와 다르면 실제 형식으로 두고 수집시도에 `LABEL_MISMATCH` | 실패 정책 Q3. 11/01 시험: 실제 첨부 11개(PDF 5·HWPX 3·XLSX 2·ZIP 1), ZIP 안 HWP 3개, PoC 파일 229개(PDF 190·HWPX 39) 모두 맞게 판정. "공고문(PDF)" 라벨 xlsx 1건도 XLSX로 잡힘 |
| 실패 | HTTP 오류·크기 0·HTML 응답(`<!DOCTYPE`·`<html`)이면 그 첨부 실패, 저장하지 않음. 공고문·별표·Q&A가 하나라도 실패하면 공고 수집상태 `ATTACHMENT_MISSING`, 상세 실패면 `DETAIL_FAILED`, 다 받으면 `COMPLETE` | 실패 정책 4.1 |
| 재시도 | 429·5xx·타임아웃·연결 오류만 3회(지수 대기), 요청 사이 간격 1초. Upstage 클라이언트(`core/upstage.py`)와 같은 tenacity 방식 | 172, 기관 부담 |
| `lhFile.do` 다운로드 | API가 준 첨부 주소로 요청 간격을 두고 받는다 | 10/30 재현: 다운로드 경로가 막혀 있지 않고 데이터 이용 범위·권한도 풀려 있음을 확인함 |
| 인증키 | `Settings.data_go_kr_key: SecretStr`(`DATA_GO_KR_KEY`). 퍼센트 인코딩된 키면 풀어서 쓴다. 기록·로그·예외에 들어가는 URL에서 `serviceKey`를 지운다 | `CollectAttempt.source_url` 주석 |
| S3 키 | `raw/{content_hash}.{확장자}`. 지금 `worker/pipeline.py`에 있는 키 만드는 식을 `store/object_store.py`의 `build_raw_key`로 옮기고 둘이 같이 쓴다. `has_object`면 다시 쓰지 않는다 | 157 경로 규칙, 같은 규칙 두 벌 방지 |
| 기관 어댑터 | SH·GH도 같은 틀에 끼우도록 기관별 부분과 공통 부분을 나눈다. 기관 어댑터(`AgencyCollector` Protocol)는 ① 목록 받기(`fetch_notices(start, end)` → 게시글 원값) ② 상세·첨부 목록 받기(`fetch_detail(listed)` → 첨부 참조 목록, 기관 라벨·파일명·원본 URL·쓰임) ③ 첨부 바이트 받기(`fetch_attachment(ref)`)만 맡는다(외부에서 받는 동작이라 네이밍 규칙의 `fetch`). 형식 판정·HTML 판정·문서 종류 가르기·S3 저장·수집상태·수집시도는 공통 흐름 `collect_notices(collector, object_store, …)`가 한다. 기관마다 다른 것(라벨 이름, LH 이미지 뷰어 두 단계, SH 다운로드 Referer 등)은 어댑터 안에 둔다 | PoC 3개(`shim/poc/poc_collect.py`·`poc_sh.py`·`poc_gh.py`)가 모두 목록 → 상세 첨부 목록 → 다운로드 순서다. LH는 JSON API + 인증키, SH(`i-sh.co.kr`, 첨부는 페이지 스크립트 `initParam.downList`, 다운로드 `innoFD.do`)·GH(`apply.gh.or.kr`, 다운로드 `apply-cdn.gh.or.kr`)는 HTML이라 받는 방식만 다르다 |
| 돌려주는 것 | 공고마다 `CollectedNotice`(목록 행 원값·분류 코드·게시 URL·첨부 목록·수집상태)와 첨부마다 `CollectedFile`(종류·형식·`ext`(실제 확장자)·라벨·원본 URL·해시·S3 키·크기·실패 사유·`display_only`), 그리고 `CollectAttempt` 목록(이미 있는 `store/collect_store.py` 데이터클래스). DB에는 쓰지 않는다 | 티켓: DB 저장은 후속 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/core/config.py`: `data_go_kr_key`, `lh_list_url`·`lh_detail_url`(기본값은 PoC 주소), `lh_request_interval_seconds`(1.0), `lh_timeout_seconds`, `lh_max_attempts`(3).
- `ai/src/oinkoink_ai/collect/lh_client.py`(새): `LHNoticeClient` — `fetch_notice_list(start, end, upp_type, page)`, `fetch_notice_detail(row)`, `fetch_attachment(url)`. httpx2 + tenacity, 요청 간격, `serviceKey` 지운 URL로 오류를 낸다(`ExternalServiceError`).
- `ai/src/oinkoink_ai/collect/attachments.py`(새): 상세 응답에서 첨부 항목 찾기, 받을지·문서 종류 가르기(`classify_attachment`), 시그니처로 실제 형식 판정(`detect_file_format`), HTML 응답 판정.
- `ai/src/oinkoink_ai/collect/base.py`(새): 어댑터 계약 `AgencyCollector`(Protocol), 인증키 가림 `redact_url`, 공통 흐름 `collect_notices(collector, object_store, start, end)` → `CollectResult`(공고 목록 + 수집시도 목록). 공고 하나·첨부 하나가 실패해도 나머지는 계속한다.
- `ai/src/oinkoink_ai/collect/lh.py`(새): `LHCollector`(어댑터). `LHNoticeClient`를 써서 목록 행 → `ListedNotice`, 상세 `dsAhflInfo`·`dsSbdAhfl` → `AttachmentRef`, LH 라벨 규칙, 이미지 뷰어 두 단계 다운로드.
- `ai/src/oinkoink_ai/collect/models.py`(새): 기관 무관 타입 `ListedNotice`·`AttachmentRef`·`NoticeDetail`, 첨부 쓰임 `AttachmentUse`(ANALYZE·DISPLAY·LINK_ONLY·NOTICE_FALLBACK), 결과 `CollectedNotice`·`CollectedFile`·`CollectResult`(기관 칸 포함). 수집상태는 `schema/codes.py`의 `CollectStatus`(COMPLETE·ATTACHMENT_MISSING·DETAIL_FAILED)를 쓴다.
- `ai/src/oinkoink_ai/collect/__init__.py`, `collect/README.md`: 공개 이름, README는 구현한 동작에 맞춰 고친다: "받을 첨부"(주택목록 xlsx·양식도 받는다. 285·286이 쓰고, 실패 정책 4.1이 그 실패를 다룬다. 단지 이미지는 표시용으로 받고, 카탈로그는 받지 않고 목록만 남긴다), 정정 감지 줄은 "다음 티켓"으로.
- `ai/src/oinkoink_ai/store/object_store.py`: `build_raw_key(content_hash, file_format)`. `worker/pipeline.py`의 같은 식을 이것으로 바꾼다(동작 같음).
- `ai/src/oinkoink_ai/worker/__main__.py`: `collect-lh --from YYYY-MM-DD --to YYYY-MM-DD [--types 06,13] [--limit N] --store-dir DIR | --s3 --out result.json` 하위 명령. 손으로 실제 API를 확인할 때 쓴다. 기본은 로컬 폴더(`FileObjectStore`), `--s3`는 따로 허락받고만 쓴다.
- `ai/tests/collect/`(새): `test_attachments.py`(분류·시그니처·HTML·라벨 불일치), `test_lh_client.py`(쪽 넘김·재시도·429/5xx·4xx 바로 실패·키가 오류 문구에 안 나옴, `httpx2.MockTransport`), `test_base.py`(가짜 어댑터로 공통 흐름: 형식 판정·HTML 실패·수집상태·수집시도·이미 있는 키), `test_lh.py`(LH 어댑터: 목록 → 상세 → 첨부 → `MemoryObjectStore`, 이미지 두 단계, 이미 있는 키는 다시 안 씀, 공고문 PDF 없으면 HWPX 받음, 첨부 실패 시 수집상태).
- `ai/tests/fixtures/lh/`(새): PoC 녹화 응답(`shim/data/poc/lh/raw`)에서 목록 1쪽·상세 3~4건을 줄여 넣는다. 키가 없는지 확인하고 넣는다. 첨부 본문은 시그니처만 맞춘 작은 가짜 바이트.
- `ai/.env.example`: `DATA_GO_KR_KEY=` 한 줄(값 없이). `infra/deploy/README.md`의 "이름은 279에서 확정" 주석을 확정으로 고친다.
- `docs/result/ai/S15P31A303-279-lh-collector.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `uv run pytest` 전체 통과(현재 455개 + 새 테스트)
- 린트·형식 → `uv run ruff check`, `uv run ruff format --check`
- 실제 API 한 번(허락받고) → `ai/.env`에 `DATA_GO_KR_KEY`를 둔 뒤 `collect-lh --from 2026-10-01 --to 2026-10-31 --types 06 --limit 5 --store-dir <scratch>`. 매입임대처럼 주택목록 xlsx가 있는 공고를 하나 이상 넣는다. 첨부가 받혔는지, 주택목록 xlsx가 `HOUSE_LIST`로 저장됐는지, 단지 이미지가 JPG·PNG로 `display_only=True` 저장됐는지, 카탈로그는 받지 않고 `display_only` 목록에만 있는지, 같은 명령을 다시 돌리면 새로 쓰지 않는지 본다. 공공데이터포털·LH 첨부 서버만 부르고 GMS·Upstage·실제 S3는 부르지 않는다.
- 비밀값 → 결과 JSON·로그·테스트 픽스처에 `serviceKey` 값이 없는지 `grep`.

## 하지 않을 것

- DB 저장: 공고·버전·문서 행, `collect_attempt` 행 쓰기(결과만 돌려준다. 배치 흐름 티켓 S15P31A303-294에서 붙인다). 그 티켓에서 받지 않은 카탈로그도 `notice_document` 행으로 남겨야 2차에 URL로 받을 수 있다(`s3_key` NULL, 문서 처리 상태 코드는 그때 정함).
- 정정 감지·버전 발급(`N-…`·`NV-…` id), 게시 페이지 스냅샷 해시(173), 원본공고 번호 읽기.
- 공급유형 매핑(`supply_type_mapping`으로 `product_key`·`supply_frame` 정하기). 목록의 분류 코드·이름은 결과에 그대로 담는다.
- 수집 결과를 `NoticeSource`(파이프라인 입력)로 바꾸기, 배치 API(`POST /internal/batches`).
- SH·GH 웹 수집기(S15P31A303-295·296, 이 티켓의 어댑터 틀에 더함), 마이홈 API.
- HWP → PDF 변환.

## 정한 것 (10/30 재현)

- **`lhFile.do`:** 다운로드 경로는 막혀 있지 않고 데이터 이용 범위·권한도 풀려 있음을 확인했다. 요청 간격을 두고 받는다.
- **실제 API 확인 호출:** 한다(공공데이터포털 목록·상세 몇 번 + 첨부 10여 개, 크레딧 없음, 로컬 폴더에만 저장). 키는 재현이 `ai/.env`에 옮겨 둔다.
- **양식(`FORM`):** 받는다. 파이프라인이 양식·표시용 첨부를 파싱하지 않게 거르는 일은 배치 흐름 티켓에 둔다.
- ~~카탈로그·배치도·조감도: 받되 표시용으로만 둔다~~ → 11/01에 바꿈(아래).

## 정한 것 (11/01 재현, 실제 API 시험 뒤)

- **단지 이미지:** 뷰어 HTML 안 `<img src>`로 한 번 더 요청해 받는다(표시용, 파싱 안 함).
- **카탈로그:** 받지 않고 결과에 원본 URL·라벨만 남긴다. 홍보 팸플릿이라 판정·서류에 안 쓰고 크다. 1차 MVP가 아니고, 2차에 필요하면 남긴 URL로 한꺼번에 받는다.
- **주택목록 xlsx:** 받는다. 라벨이 틀려도 실제 형식으로 받는다.
- **ZIP 첨부:** 양식 묶음이라 `FORM`으로 받고 풀지 않는다.
- 시험한 것: 목록 API 1회(10월 임대 06, `ALL_CNT` 69, `PAN_ST_DT`·`PAN_ED_DT` 작동), 녹화 응답의 첨부 15개 다운로드(전부 200, 이미지 4개는 HTML 뷰어), 뷰어 안 주소로 이미지 6개(라벨 6종) 다운로드(전부 `image/jpeg`). 받은 파일은 스크래치 폴더에만 두었다.

## 열린 질문

- 없음. 표시용 첨부를 화면에 내보낼지·어떻게 내보낼지(원본 URL을 공고 상세 API에 넣을지 등)는 BE·FE와 따로 정한다. 실패 정책 문서의 Q8④를 "단지 이미지는 표시용으로 받음, 카탈로그는 받지 않고 원본 URL만 남김"으로 고치는 것은 재현이 Notion에서 한다.
