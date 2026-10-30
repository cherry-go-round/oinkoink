# S15P31A303-279 — LH 공고 수집기 구현 (목록·상세·첨부 → S3)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-279
- 브랜치: `feat/S15P31A303-279-lh-collector`
- 완료 기준:
  - [ ] LH 목록 → 상세 → 첨부 받기(기간 `PAN_ST_DT`·`PAN_ED_DT`, 요청 간격·재시도, 인증키 `DATA_GO_KR_KEY` 환경 변수)
  - [ ] 첨부 분류: 공고문·별표·Q&A·주택목록·양식, 확장자·파일 시그니처로 실제 형식 판정, 카탈로그·이미지는 받지 않음(172), 파일 대신 HTML이면 실패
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
| 받을 첨부(분석용) | 공고문(PDF)·정정공고문·별표·Q&A·주택목록(xlsx 포함)·양식·기타 문서. **공고문 HWP·HWPX는 같은 공고에 공고문 PDF가 없을 때만** 받는다 | 파이프라인은 넘긴 파일을 모두 파싱한다. PDF·HWPX를 둘 다 넘기면 같은 글을 두 번 파싱한다. 주택목록 xlsx는 285가 읽는다 |
| 받을 첨부(표시용) | 라벨 "카탈로그"·"정정카탈로그"(단지 홍보 팸플릿 PDF)·"단지조감도"·"단지배치도"·"지역위치도"(jpg)와 이미지 뷰어 주소(`lhImageView2.do`)도 받아 `raw/`에 둔다. 결과에 `display_only=True`와 기관 라벨을 달아 파싱 대상에서 뺀다. 문서 종류는 `OTHER`, 이미지 형식은 `OTHER` + 실제 확장자(jpg·png) | FE가 단지 배치도 등을 보여 주고 싶어 함(10/30 재현). 판정에는 안 쓰므로 실패 정책 4.1의 "받지 않음"을 "받되 분석하지 않음"으로 바꾼다. 화면에 어떻게 내보낼지(API 필드)는 BE·FE와 정할 일 |
| 표시용 실패 | 표시용 첨부가 실패해도 수집상태를 바꾸지 않는다(수집시도에 FAILED만 남김) | 분석에 영향 없음 |
| 문서 종류(`DocumentKind`) | 라벨 "공고문"·"정정공고문" → `NOTICE`. "기타 첨부파일"은 파일명 낱말로: QnA → `QNA`, 주택목록·목록(xlsx) → `HOUSE_LIST`, 양식·동의서·신청서·확약·각서 → `FORM`, 별표·붙임 → `APPENDIX`, 정정·변경 → `CHANGE_NOTE`, 나머지 → `OTHER` | 녹화 응답 62건 라벨 집계 |
| 실제 형식 | 앞 바이트로 판정: `%PDF` → PDF, OLE(`D0CF11E0`) → HWP(또는 XLS), ZIP(`PK`) → 안의 `mimetype`/`[Content_Types].xml`로 HWPX·XLSX, 그 밖은 ZIP. 라벨·확장자와 다르면 실제 형식으로 두고 수집시도에 `LABEL_MISMATCH` | 실패 정책 Q3 |
| 실패 | HTTP 오류·크기 0·HTML 응답(`<!DOCTYPE`·`<html`)이면 그 첨부 실패, 저장하지 않음. 공고문·별표·Q&A가 하나라도 실패하면 공고 수집상태 `ATTACHMENT_MISSING`, 상세 실패면 `DETAIL_FAILED`, 다 받으면 `COMPLETE` | 실패 정책 4.1 |
| 재시도 | 429·5xx·타임아웃·연결 오류만 3회(지수 대기), 요청 사이 간격 1초. Upstage 클라이언트(`core/upstage.py`)와 같은 tenacity 방식 | 172, 기관 부담 |
| `lhFile.do` 다운로드 | API가 준 첨부 주소로 요청 간격을 두고 받는다 | 10/30 재현: 다운로드 경로가 막혀 있지 않고 데이터 이용 범위·권한도 풀려 있음을 확인함 |
| 인증키 | `Settings.data_go_kr_key: SecretStr`(`DATA_GO_KR_KEY`). 퍼센트 인코딩된 키면 풀어서 쓴다. 기록·로그·예외에 들어가는 URL에서 `serviceKey`를 지운다 | `CollectAttempt.source_url` 주석 |
| S3 키 | `raw/{content_hash}.{확장자}`. 지금 `worker/pipeline.py`에 있는 키 만드는 식을 `store/object_store.py`의 `build_raw_key`로 옮기고 둘이 같이 쓴다. `has_object`면 다시 쓰지 않는다 | 157 경로 규칙, 같은 규칙 두 벌 방지 |
| 돌려주는 것 | 공고마다 `CollectedNotice`(목록 행 원값·분류 코드·게시 URL·첨부 목록·수집상태)와 첨부마다 `CollectedFile`(종류·형식·라벨·원본 URL·해시·S3 키·크기·실패 사유), 그리고 `CollectAttempt` 목록(이미 있는 `store/collect_store.py` 데이터클래스). DB에는 쓰지 않는다 | 티켓: DB 저장은 후속 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/core/config.py`: `data_go_kr_key`, `lh_list_url`·`lh_detail_url`(기본값은 PoC 주소), `lh_request_interval_seconds`(1.0), `lh_timeout_seconds`, `lh_max_attempts`(3).
- `ai/src/oinkoink_ai/collect/lh_client.py`(새): `LHNoticeClient` — `fetch_notice_list(start, end, upp_type, page)`, `fetch_notice_detail(row)`, `fetch_attachment(url)`. httpx2 + tenacity, 요청 간격, `serviceKey` 지운 URL로 오류를 낸다(`ExternalServiceError`).
- `ai/src/oinkoink_ai/collect/attachments.py`(새): 상세 응답에서 첨부 항목 찾기, 받을지·문서 종류 가르기(`classify_attachment`), 시그니처로 실제 형식 판정(`detect_file_format`), HTML 응답 판정.
- `ai/src/oinkoink_ai/collect/lh.py`(새): `collect_lh_notices(client, object_store, start, end, upp_types)` → `LHCollectResult`(공고 목록 + 수집시도 목록). 공고 하나·첨부 하나가 실패해도 나머지는 계속한다.
- `ai/src/oinkoink_ai/collect/models.py`(새): 결과 데이터클래스 `CollectedNotice`·`CollectedFile`·`LHCollectResult`. 수집상태는 `schema/codes.py`의 `CollectStatus`(COMPLETE·ATTACHMENT_MISSING·DETAIL_FAILED)를 쓴다.
- `ai/src/oinkoink_ai/collect/__init__.py`, `collect/README.md`: 공개 이름, "받을 첨부"를 이번 결정으로 고침(주택목록·양식도 받는다: 285·286이 쓰고, 실패 정책 4.1이 그 실패를 다룬다. 카탈로그·이미지는 표시용으로 받는다).
- `ai/src/oinkoink_ai/store/object_store.py`: `build_raw_key(content_hash, file_format)`. `worker/pipeline.py`의 같은 식을 이것으로 바꾼다(동작 같음).
- `ai/src/oinkoink_ai/worker/__main__.py`: `collect-lh --from YYYY-MM-DD --to YYYY-MM-DD [--types 06,13] [--limit N] --store-dir DIR | --s3 --out result.json` 하위 명령. 손으로 실제 API를 확인할 때 쓴다. 기본은 로컬 폴더(`FileObjectStore`), `--s3`는 따로 허락받고만 쓴다.
- `ai/tests/collect/`(새): `test_attachments.py`(분류·시그니처·HTML·라벨 불일치), `test_lh_client.py`(쪽 넘김·재시도·429/5xx·4xx 바로 실패·키가 오류 문구에 안 나옴, `httpx2.MockTransport`), `test_lh.py`(목록 → 상세 → 첨부 → `MemoryObjectStore`, 이미 있는 키는 다시 안 씀, 공고문 PDF 없으면 HWPX 받음, 첨부 실패 시 수집상태).
- `ai/tests/fixtures/lh/`(새): PoC 녹화 응답(`shim/data/poc/lh/raw`)에서 목록 1쪽·상세 3~4건을 줄여 넣는다. 키가 없는지 확인하고 넣는다. 첨부 본문은 시그니처만 맞춘 작은 가짜 바이트.
- `ai/.env.example`: `DATA_GO_KR_KEY=` 한 줄(값 없이). `infra/deploy/README.md`의 "이름은 279에서 확정" 주석을 확정으로 고친다.
- `docs/result/ai/S15P31A303-279-lh-collector.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `uv run pytest` 전체 통과(현재 455개 + 새 테스트)
- 린트·형식 → `uv run ruff check`, `uv run ruff format --check`
- 실제 API 한 번(허락받고) → `ai/.env`에 `DATA_GO_KR_KEY`를 둔 뒤 `collect-lh --from 2026-10-01 --to 2026-10-30 --types 13 --limit 3 --store-dir <scratch>`. 공고 3건의 첨부가 받혔는지, 카탈로그·이미지가 빠졌는지, 같은 명령을 다시 돌리면 새로 쓰지 않는지 본다. 공공데이터포털·LH 첨부 서버만 부르고 GMS·Upstage·실제 S3는 부르지 않는다.
- 비밀값 → 결과 JSON·로그·테스트 픽스처에 `serviceKey` 값이 없는지 `grep`.

## 하지 않을 것

- DB 저장: 공고·버전·문서 행, `collect_attempt` 행 쓰기(결과만 돌려준다. 배치 흐름 티켓에서 붙인다).
- 정정 감지·버전 발급(`N-…`·`NV-…` id), 게시 페이지 스냅샷 해시(173), 원본공고 번호 읽기.
- 공급유형 매핑(`supply_type_mapping`으로 `product_key`·`supply_frame` 정하기). 목록의 분류 코드·이름은 결과에 그대로 담는다.
- 수집 결과를 `NoticeSource`(파이프라인 입력)로 바꾸기, 배치 API(`POST /internal/batches`).
- SH·GH 웹 수집기, 마이홈 API.
- HWP → PDF 변환.

## 정한 것 (10/30 재현)

- **`lhFile.do`:** 다운로드 경로는 막혀 있지 않고 데이터 이용 범위·권한도 풀려 있음을 확인했다. 요청 간격을 두고 받는다.
- **실제 API 확인 호출:** 한다(공공데이터포털 목록·상세 몇 번 + 첨부 10여 개, 크레딧 없음, 로컬 폴더에만 저장). 키는 재현이 `ai/.env`에 옮겨 둔다.
- **양식(`FORM`):** 받는다. 파이프라인이 양식·표시용 첨부를 파싱하지 않게 거르는 일은 배치 흐름 티켓에 둔다.
- **카탈로그·배치도·조감도:** 받되 표시용으로만 둔다(위 "받을 첨부(표시용)").

## 열린 질문

- 없음. 표시용 첨부를 화면에 내보내는 방식(공고 상세 API의 첨부 필드 등)은 BE·FE와 따로 정한다.
