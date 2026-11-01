# S15P31A303-295 — SH 공고 수집기 구현 (어댑터, 목록·상세·첨부 → S3)

## 1. 머리말

- 티켓: [S15P31A303-295](https://ssafy.atlassian.net/browse/S15P31A303-295)
- 브랜치: `feat/S15P31A303-295-sh-collector`
- 계획서: [S15P31A303-295-sh-collector.md](../../plan/ai/S15P31A303-295-sh-collector.md)
- 한 줄 요약
  - 279의 어댑터 틀에 SH 청약 게시판 어댑터(`SHCollector`·`SHNoticeClient`)를 더했고, 배치(294)가 LH와 함께 SH도 수집한다.
  - SH 매핑 행의 게시판 코드를 채우고 상품 3행을 더하는 Flyway 마이그레이션을 넣어, SH 행복·국민·장기전세·매입·영구임대 공고가 분류된다.
  - 녹화 HTML로 테스트했고, 실제 사이트에서 3건을 확인했다(크레딧 없음, DB 안 씀).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/sh_client.py`(새) | `SHNoticeClient`: 목록·상세 HTML, 첨부 다운로드(Referer), `robots.txt` 확인, 재시도·요청 간격 |
| `ai/src/oinkoink_ai/collect/sh.py`(새) | `SHCollector`, `parse_notice_rows`·`parse_total`·`parse_down_list`·`decide_attachment_use`, `DEFAULT_SUPPLY_TYPES` |
| `ai/src/oinkoink_ai/collect/products.py` | SH 코드 칸 `splyTy`, 이름 비교에서 "주택" 낱말도 지움 |
| `ai/src/oinkoink_ai/collect/__init__.py`, `collect/README.md` | 공개 이름, SH 절 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `SH_BASE_URL`·`SH_SUPPLY_TYPES`·`SH_REQUEST_INTERVAL_SECONDS`·`SH_TIMEOUT_SECONDS`·`SH_MAX_ATTEMPTS` |
| `ai/src/oinkoink_ai/worker/__main__.py`, `worker/README.md` | 배치 수집기 목록에 SH, `collect-sh` 명령(`run_collect`로 LH·SH 공통) |
| `backend/src/main/resources/db/migration/V202611012300__set_sh_supply_type_codes.sql`(새), 같은 폴더 `README.md` | SH 매핑 5행 `source_codes_json` 채움, 3행 추가, 저장된 공고 연결 |
| 테스트 | `tests/collect/test_sh.py`(새), `tests/fixtures/sh/`(새, 녹화 HTML 7개 + README), `tests/collect/test_products.py` |

## 3. 코드

### 사이트 구조와 어댑터

- **목록** `…/brd/m_241/list.do?page&isRecrnoti=Y&notType1=2&splyTy&srchFr&srchTo`
  - 공급유형 칸이 없어 주택임대 종류 코드(`splyTy`)마다 따로 받고, 그 코드를 `listing["splyTy"]`로 남긴다.
  - 한 쪽은 10건이다. "총 N"을 다 받았거나 10건보다 적게 오면 멈춘다.
  - 같은 `seq`는 한 번만 담는다.
- **기본 유형**: 주택임대 종류 14개 전체를 받는다. 처리 여부는 매핑이 정한다. 배치가 목록 단계에서 미분류를 거르므로 상세·첨부·크레딧은 들지 않는다.
- **상세** `view.do?seq`: 스크립트 `initParam.downList`에서 첨부 목록을 읽는다. 스크립트가 없으면 상세 실패(`ExternalServiceError`)로 본다.
- **다운로드** `innoFD.do?brdId&seq&fileTp&fileSeq`: 상세 주소를 Referer로 보낸다.
- **robots**: 클라이언트가 첫 요청 전에 `robots.txt`를 읽고, 목록·상세·다운로드 경로가 막혀 있으면 재시도 없이 멈춘다. 공통 흐름에서는 목록 실패로 남는다.
- **정정 표기**: 제목의 "[수정공고]"·"(일부 수정)"은 원값 그대로 둔다.

### 공고문 고르기 (`decide_attachment_use`)

SH 첨부에는 기관 라벨이 없다. 공통 분류(`classify_document_kind`)는 라벨에 "공고문"이 있어야 NOTICE로 본다. 그래서 어댑터가 파일명으로 정한다.

- 파일명에 "공고"가 있으면 공고문으로 본다.
- 다만 아래 낱말이 있으면 공고문이 아니다. 실제 옛 글에서 "…공고 입주 대상자 명단.pdf"를 보고 명단·결과·발표·당첨을 더했다.
  - 양식·별첨: 위임장·동의서·신청서·양식·서식·확인서·요구서·각서·별첨·별표·붙임
  - 기타: 목록·질의·Q&A·도면·사진·명단·결과·발표·당첨
- 공고문 PDF에는 라벨 "공고문(PDF)"을 붙여 받는다(`ANALYZE`). 공고문 HWP·HWPX에는 "공고문(HWP)"을 붙여 PDF를 못 받았을 때만 받는다(`NOTICE_FALLBACK`).
- 나머지는 라벨 없이 공통 분류에 맡긴다(양식·주택목록·별첨).
- "공고"가 없는 PDF를 공고문으로 고르지 않는다. PoC의 "없으면 첫 PDF"는 쓰지 않는다(185).

### 상품 분류와 마이그레이션

- `products._CODE_FIELDS[SH] = ("splyTy",)`
- 매핑 `source_codes_json`
  - `{"splyTy": "07"}` 행복주택
  - `"02"` 국민임대
  - `"03"` 장기전세
  - `"04"` 청년·신혼부부·신혼·신생아 매입임대Ⅰ·Ⅱ. 04는 상품이 여럿이라 제목으로 가른다.
  - `"22"` 영구임대
- 이름 비교: 공고 제목은 "신혼·신생아 매입임대**주택**Ⅰ"처럼 상품명 사이에 "주택"을 넣는다. 그래서 정규화에서 "주택"도 지운다. LH 분류 테스트는 그대로 통과한다.
- 추가 3행(판정 false): `SH|PURCHASE|신혼신생아매입임대Ⅰ`·`Ⅱ`(PURCHASE·UNIT), `SH|PERMANENT|영구임대`(PERMANENT·COMPLEX).
- 나머지 SH 유형(재개발임대·희망하우징·청년안심주택 등)은 S15P31A303-307에서 PoC 뒤 정한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest` | 695 passed, 33 skipped(DB 테스트) |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run pytest tests/collect/test_sh.py` | 14 passed(쪽 넘김·요청 쿼리, 기본 유형 전체, 행복주택 공고문·위임장·Referer·robots 먼저, 공고문 PDF가 있으면 HWP 안 받음, 주택목록·별첨·도면, 옛 글 2건, robots 차단 2건, 파일명 판정 6건) |
| 로컬 Docker PostgreSQL(`postgres:18.6`)로 `TEST_DATABASE_URL=… uv run pytest -m db` | 33 passed. 새 마이그레이션까지 적용된 DB에서 SH 8행의 코드·공급 틀 확인 |
| 실제 사이트: `collect-sh --from 2026-08-01 --to 2026-11-01 --types 07,04 --limit 3 --store-dir <scratch>` | 3건 모두 COMPLETE, 수집시도 16건 실패 0. 309337: 공고문 PDF=NOTICE, 위임장=FORM. 310650·310653: 공고문 PDF=NOTICE(받음), 공고문 HWP=NOTICE_FALLBACK(안 받음), 주택목록 2=HOUSE_LIST, 별첨=APPENDIX, 도면 및 사진=OTHER. 크레딧 없음, DB·S3 안 씀 |
| 계획 단계 수동 확인(11/01) | `robots.txt`, 목록(07·04·02·03·22 필터), 상세 5건, 다운로드 1건. 옛 글 4건으로 HWP뿐인 공고문·명단 PDF 사례를 찾아 녹화본에 넣음 |

- 생략·실행 불가 항목과 이유: backend Gradle 테스트는 돌리지 않았다(Java 코드 변경 없음). 마이그레이션 SQL은 ai DB 테스트가 모든 마이그레이션을 적용하면서 확인했다. 실제 배치 실행(`serve`)과 개발 서버 배포는 하지 않았다.
- 최신 기준 브랜치 반영 여부: MR 전에 `origin/develop`(`711f7e9`, 180·192·200·202 등 머지) 위로 rebase했다. 충돌은 없었고, develop의 새 마이그레이션 `V202611012130`이 이 MR의 `V202611012300`보다 앞이라 적용 순서도 맞다. rebase 뒤 `uv run ruff check .`·`uv run ruff format --check .`·`uv run pytest`(717 passed, 33 skipped)를 다시 돌려 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 Merge. backend 마이그레이션이 들어 있어 backend 리뷰어가 필요하다.
- 남은 작업·위험
  - **SH 매핑 보완**: 나머지 SH 유형은 S15P31A303-307에서 다룬다. 그때까지 해당 공고는 UNCLASSIFIED로 처리되지 않는다. 배치 로그의 미분류 제목을 근거로 정한다.
  - **"도면 및 사진" PDF**: 문서 종류가 OTHER라 배치가 파싱 대상에 넣는다. Upstage 쪽 수와 비용이 늘 수 있다. 실제 배치 로그를 보고, 필요하면 파싱에서 뺄지 정한다.
  - **사이트 구조 의존**: 게시판 HTML(행 모양, `initParam.downList`)이 바뀌면 상세 실패나 빈 목록이 된다. 수집시도의 실패와 배치 요약으로 드러난다.
  - **같은 게시글이 여러 유형 필터에 나오는 경우**: 처음 나온 유형 코드로 남는다. 유형 목록의 순서(02부터)가 분류에 영향을 줄 수 있다.
  - **정정 감지 전이라** "[수정공고]"는 새 공고로 들어온다.
- 전달 상태: 커밋·push·MR 전. 커밋은 확인받은 뒤에 한다.
