# S15P31A303-295 — SH 공고 수집기 구현 (어댑터, 목록·상세·첨부 → S3)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-295
- 브랜치: `feat/S15P31A303-295-sh-collector`
- 완료 기준:
  - [ ] 모집공고 목록 → 상세 페이지의 첨부 목록(페이지 스크립트 `initParam.downList`) → 다운로드(`innoFD.do`, Referer)를 `SHCollector`로 구현한다
  - [ ] 공급유형 코드·게시일·게시글 id·제목을 결과에 담는다. 제목의 정정·수정 표기는 원값으로 남긴다(묶기는 정정 감지 티켓)
  - [ ] 첨부 분류는 공통 규칙 + SH 라벨·파일명(양식: 위임장·동의서·신청서 등). 공고문이 HWP뿐인 옛 글에서 위임장 PDF를 공고문으로 고르지 않는다(185)
  - [ ] robots.txt를 지키고 요청 사이 간격을 둔다
  - [ ] 녹화한 HTML·가짜 S3로 테스트(기관 사이트·실제 버킷 호출 없음). 실제 사이트 확인은 몇 건만
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

배치 흐름(294)은 기관 수집기 목록을 돌지만 지금은 LH만 있다. SH 공고(행복주택·매입임대 등)는 손으로 넣은 1건(232 평가셋 `NV-SH428-1`)뿐이다. SH 어댑터를 더하면 배치가 SH 공고도 자동으로 수집·처리한다.

## 사이트 확인 결과 (11/01, 실제 요청 몇 건)

- `robots.txt`: `/main/…` 게시판과 `/main/com/file/innoFD.do`는 막지 않는다(`/inno`·`/upload` 등만 막음).
- **목록** `…/brd/m_241/list.do?page=N&isRecrnoti=Y&notType1=2&splyTy=XX&srchFr=YYYY-MM-DD&srchTo=YYYY-MM-DD`
  - 한 쪽에 10건이고, 맨 위에 "총 N"이 나온다.
  - 행: `getDetailView('seq')`, 제목, 담당부서, 등록일. **목록에는 공급유형 칸이 없다.** 공급유형은 필터 `splyTy`로만 가를 수 있다.
  - 필터 코드: 02 국민공공임대, 03 장기전세, 04 매입임대, 07 행복주택, 22 영구임대 등. 02에는 "재개발임대주택"도 섞여 나온다.
- **상세** `view.do?seq=…`: 스크립트 `initParam.downList = [...]`에 첨부 목록이 들어 있다(`brdId`·`seq`·`fileSeq`·`fileTp`·`oriFileNm`·`fileSize`). **기관 분류 라벨은 없고 파일명만 있다.**
  - 예 309337(행복주택): 공고문 PDF, 위임장 PDF.
  - 예 310650(신혼·신생아 매입Ⅰ): 공고문 PDF·HWP, 주택목록(요약·상세) PDF, 별첨문서 PDF, 도면 및 사진 PDF.
- **다운로드** `/main/com/file/innoFD.do?brdId=&seq=&fileTp=&fileSeq=`: Referer 없이도 받히지만 PoC처럼 상세 주소를 Referer로 보낸다.
- 정정 글은 제목이 "[수정공고] …", "[정정] …"으로 시작한다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 구조 | LH와 같이 HTTP 클라이언트(`sh_client.py`, `SHNoticeClient`)와 어댑터(`sh.py`, `SHCollector`)로 나눈다. 형식 판정·문서 종류·S3·수집상태·수집시도는 공통 흐름(`collect_notices`)이 그대로 한다 | 279 어댑터 틀 |
| 목록 받기 | 수집할 공급유형 코드(`SH_SUPPLY_TYPES`, 기본은 임대 유형 전체 `02,03,04,05,06,07,10,11,12,13,14,20,22,23`)마다 `isRecrnoti=Y&notType1=2&splyTy=…&srchFr=start&srchTo=end`로 쪽을 넘긴다("총 N"으로 쪽 수 계산). 같은 `seq`는 한 번만. `listing`에 `{"splyTy", "dept"}`를 담는다 | 목록에 유형 칸이 없어 필터 코드가 유일한 유형 정보다. 목록은 다 받고 처리 여부는 매핑이 정한다(배치가 목록 단계에서 미분류를 걸러 상세·첨부·크레딧이 들지 않는다). 매핑 행만 더하면 코드 수정 없이 처리된다(11/01 확인) |
| 첨부 쓰임·라벨 | SH는 라벨이 없어 어댑터가 파일명으로 정한다. 공고문 후보 = 파일명에 "공고"가 있고 양식·별첨·주택목록·Q&A 낱말이 없는 것이다. 공고문 PDF는 `category_label="공고문(PDF)"`(`ANALYZE`), 공고문 HWP·HWPX는 `"공고문(HWP)"`(`NOTICE_FALLBACK`)으로 둔다. 나머지는 라벨 없이 `ANALYZE`로 두고 공통 분류(양식·주택목록·별첨)에 맡긴다. "공고"가 없는 PDF를 공고문으로 고르지 않는다(PoC의 "없으면 첫 PDF"는 쓰지 않음) | 공통 `classify_document_kind`는 라벨에 "공고문"이 있어야 NOTICE로 본다. 185: 위임장 PDF를 공고문으로 고른 오류 |
| robots·간격 | 클라이언트가 처음 쓸 때 `robots.txt`를 한 번 읽어 목록·상세·다운로드 경로가 막혀 있으면 `ExternalServiceError`(재시도 안 함)로 멈춘다. 요청 사이 `SH_REQUEST_INTERVAL_SECONDS`(기본 1초). 일시 오류는 LH처럼 재시도 | 완료 기준 |
| 상품 분류 | `collect/products.py`의 SH 코드 칸은 `("splyTy",)`. backend Flyway 마이그레이션 하나로 (1) 기존 SH 매핑 5행의 `source_codes_json`을 채우고(행복주택 07, 장기전세 03, 국민임대 02(02에 재개발임대가 섞여 제목으로 가름), 청년·신혼부부 매입임대 04(제목으로 가름)) (2) 법정 유형이 분명한 3행을 더한다: `SH|PURCHASE|신혼신생아매입임대Ⅰ`·`Ⅱ`(PURCHASE·UNIT·04), `SH|PERMANENT|영구임대`(PERMANENT·COMPLEX·22). 판정은 닫힌 채(false) | 지금 SH 매핑 5행은 코드가 비어 있어 SH 공고가 모두 UNCLASSIFIED다. 최근 매입 공고명은 "신혼·신생아 매입임대주택Ⅰ·Ⅱ"다(11/01 확인) |
| 배치 연결 | `worker/__main__.run_batch_job`의 수집기 목록에 `SHCollector`를 더한다. 식별값은 294 규칙대로 `N-SH-{seq}`·`NV-SH-{seq}-1`이다 | 294 "기관 구조" |
| 손 확인 명령 | `collect-sh --from --to [--types] [--limit] --store-dir --out [--s3]`(DB 안 씀). LH `collect-lh`와 같다 | 실제 사이트 몇 건 확인 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/collect/sh_client.py`(새): `SHNoticeClient` — 목록 HTML·상세 HTML·첨부 바이트, robots 확인, 간격·재시도.
- `ai/src/oinkoink_ai/collect/sh.py`(새): `SHCollector` — 목록 행 파싱(`seq`·제목·부서·등록일), `downList` 파싱, 파일명으로 쓰임·라벨 정하기.
- `ai/src/oinkoink_ai/collect/__init__.py`, `collect/products.py`(SH 코드 칸), `collect/README.md`.
- `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`: `SH_BASE_URL`·`SH_SUPPLY_TYPES`·`SH_REQUEST_INTERVAL_SECONDS`·`SH_TIMEOUT_SECONDS`·`SH_MAX_ATTEMPTS`.
- `ai/src/oinkoink_ai/worker/__main__.py`, `worker/README.md`: 배치 수집기 목록에 SH, `collect-sh` 명령.
- `backend/src/main/resources/db/migration/V2026110XXXXX__set_sh_supply_type_codes.sql`(새): SH 매핑 5행 `source_codes_json` 채우기(UPDATE) + 3행 추가(INSERT, 판정 false) + 이미 저장된 SH 공고 연결. `backend/.../migration/README.md` 한 줄.
- 테스트
  - `tests/fixtures/sh/`: 실제 목록·상세 HTML을 줄인 녹화본(행복주택 309337, 신혼·신생아 매입Ⅰ 310650, 옛 매입 글 1건), README.
  - `tests/collect/test_sh.py`: 목록 파싱(쪽 넘김·유형 코드·중복 seq), 상세 첨부 파싱, 공고문 고르기(PDF·HWP·위임장만 PDF인 글), robots 차단, Referer, 공통 흐름으로 S3·수집상태까지.
  - `tests/collect/test_products.py`: SH `splyTy` 분류.
- `docs/result/ai/S15P31A303-295-sh-collector.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위 테스트·린트 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- DB 테스트 → 로컬 Docker PostgreSQL로 `pytest -m db`(새 마이그레이션 포함 전체 통과, 매핑 코드가 채워졌는지)
- 실제 사이트 몇 건 → `collect-sh --from 2026-08-01 --to 2026-11-01 --limit 3 --store-dir <scratch>`(크레딧 없음, DB 안 씀). 공고문 PDF가 NOTICE로 분류되고 위임장이 FORM인지 확인한다. 받은 파일 목록은 보여 드린다

## 하지 않을 것

- 정정 감지·버전 묶기(제목의 "[수정공고]"는 원값만 남김), GH 수집기(296)
- 법정 유형·공공임대 포함 여부를 정해야 하는 SH 유형의 매핑 행(재개발임대·희망하우징·청년안심주택·사회주택·두레·장기안심·전세임대·도시형생활·수요자맞춤형): S15P31A303-307에서 PoC로 실제 공고를 보고 정한다. 이번에는 UNCLASSIFIED로 남는다
- 공고 본문(HTML 내용) 수집, 첨부 없는 공지형 글 처리

## 열린 질문

1. ~~backend 마이그레이션~~ → 이 MR에 넣는다(11/01 확인). backend 리뷰어를 붙인다.
2. ~~수집 유형~~ → 임대 유형 목록을 모두 받고 처리 여부는 매핑이 정한다(11/01 확인).
3. ~~신혼·신생아 매입임대~~ → 법정 유형이 분명한 3행(신혼·신생아 매입Ⅰ·Ⅱ, 영구임대)만 이번에 더하고, 나머지는 S15P31A303-307에서 PoC 후 정한다(11/01 확인).
