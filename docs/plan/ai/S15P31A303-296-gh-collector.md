# S15P31A303-296 — GH 공고 수집기 구현 (어댑터, 목록·상세·첨부 → S3)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-296
- 브랜치: `feat/S15P31A303-296-gh-collector`
- 완료 기준:
  - [ ] 임대주택 공고 목록(`selectPbancRentHouseList.do`) → 상세(`selectPbancDetailView.do`)의 첨부 목록 → 다운로드(`apply-cdn.gh.or.kr`)를 `GHCollector`로 구현한다
  - [ ] 공고 분류(행복·국민·매입 등)·지역·게시일·게시글 id·제목을 결과에 담는다. 제목의 정정 표기는 원값으로 남긴다(묶기는 정정 감지 티켓)
  - [ ] 첨부 분류는 공통 규칙 + GH 라벨·파일명. 신구대조표·변경사항 문서는 `CHANGE_NOTE`로 둔다(185)
  - [ ] robots.txt를 지키고 요청 사이 간격을 둔다
  - [ ] 녹화한 HTML·가짜 S3로 테스트(기관 사이트·실제 버킷 호출 없음). 실제 사이트 확인은 몇 건만
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

배치 흐름(294)의 수집기는 LH·SH뿐이라 GH 공고가 들어오지 않는다. GH를 더해야 SH·GH 표본 추출(338)에 쓸 공고를 받을 수 있다.

## 사이트 확인 결과 (11/02, 요청 약 45건, 간격 1초 이상)

- `robots.txt`: `apply.gh.or.kr`은 `Allow: /*`. `apply-cdn.gh.or.kr/robots.txt`는 같은 파일로 302.
- **목록** `/sb/sr/sr7150/selectPbancRentHouseList.do?pageIndex=N[&searchCate=][&searchArea=][&searchState=][&searchTitle=]`
  - 한 쪽 10건, 전체 253건 26쪽. "총게시물 : **253**"이 머리에 있고, 끝을 넘긴 쪽은 행 0건이다.
  - **날짜 필터가 없다.** 확인한 쪽(1~3쪽, 26쪽)은 게시일 내림차순이다.
  - 행: `<a data-previewYn data-pbancNo data-pbancKndCd data-bizTyNm>`, 유형, 공고명, 지역, 게시일, 마감일, 상태. `<td>`가 닫히지 않은 칸이 있어 PoC처럼 `<td` 시작점으로 나눈다.
  - `bizTyNm`(유형 이름)이 모든 행에 있다. 행복주택·국민임대·장기전세·공공임대·영구임대·통합공공임대가 보인다. `searchCate=06`(매입임대)·`07`(상가임대)은 0건, `04`(공공임대)는 4건이다(10년 분양전환·일반매각).
  - `pbancKndCd`: 본 행 기준으로 01은 보통 글, 02는 정정 글로 보인다. 04는 옛 글 2건(141·105)에서만 봤고 뜻은 모른다. "[정정공고]" 제목이어도 01인 글이 있어(712·685) 제목 원값과 함께 남긴다.
  - "당첨·발표" 제목 글은 0건이다. PoC의 결과발표 분기는 필요 없다.
- **상세** `selectPbancDetailView.do?previewYn=&pbancNo=&pbancKndCd=&bizTyNm=`: "공고문" 칸 하나에 모든 첨부가 `selectFileDown.do` 링크로 있다. **기관 분류 라벨은 없고** 표시 글자 "파일명 (N Byte)"뿐이다.
- **다운로드** `apply-cdn.gh.or.kr/sr/sr7150/selectFileDown.do?pbancNo=&atchFileSn=&atchFileDtlSn=&mode=1&v=`: Referer 없이도 200이었다(2건, 둘 다 CDN 캐시 HIT).
- 실제 첨부 이름(상세 20건)에서 규칙을 바꾸게 한 것:

| 글 | 파일명 | 어떻게 다룰지 |
| --- | --- | --- |
| 141·105 옛 글 | `평택BIX … 입주자 및 예비입주자 추가모집.pdf` | "공고"가 없지만 공고문이다. "모집"도 공고문 낱말로 본다 |
| 685 | `정정공고 신구대조표_동탄2 A93.pdf` | "공고"가 있지만 CHANGE_NOTE다. 공고문 제외 낱말에 넣는다 |
| 669 | `정정 전후표(0924).pdf` | CHANGE_NOTE(공통 낱말 "정정") |
| 148 | `정정사항 알림1.pdf` | CHANGE_NOTE(공통 낱말 "정정") |
| 148·688·685·793 | `…-카다록.pdf`, `카달로그(연천BIX).pdf`, `…카탈로그.pdf`, `…_팸플릿.pdf` | 표기가 넷이다. LH 카탈로그처럼 `LINK_ONLY` |
| 148 | `임대보증금 및 인대료 산정 자료001.jpg` | 파싱하지 않는다. `DISPLAY` |
| 148 | 공고문 PDF·HWP 2벌(용인영덕·용인죽전) | 둘 다 NOTICE로 받는다 |
| 793·769·141 | `신청서류_….zip`, `기타서류 양식.zip`, `붙임서식(평택BIX).zip` | FORM(공통 규칙) |

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 구조 | `gh_client.py`(`GHNoticeClient`)와 `gh.py`(`GHCollector`)로 나눈다. 형식 판정·문서 종류·S3·수집상태·수집시도는 `collect_notices`가 그대로 한다. 클라이언트는 `sh_client.py`와 같은 모양(재시도·간격·robots)이고 공통 추출은 하지 않는다 | 279 어댑터 틀, 무관한 리팩터링 금지 |
| 목록 받기 | 날짜 필터가 없어 쪽을 넘기며 어댑터에서 `start`~`end`로 거른다. **쪽 전체가 `start`보다 오래되면 멈춘다**(한 행만 보고 멈추지 않아 순서가 조금 어긋나도 놓치지 않는다). 그 밖에 행 0건·"총게시물" 도달 시 멈춘다 | 배치는 최근 며칠만 보므로 26쪽을 매번 돌지 않는다 |
| 유형 | 분류 코드별로 나눠 받지 않는다. 한 번에 전체를 받고 행의 `bizTyNm`을 쓴다. `GHCollector(categories=…)`를 주면 그 `searchCate`만 받는다(`collect-gh --types`용, 기본 전체) | SH와 달리 목록에 유형 칸이 있다 |
| `listing` | `pbancNo`·`pbancKndCd`·`bizTyNm`·`previewYn`·`region`·`deadline`·`state`. 분류·지역은 여기에 담는다 | 완료 기준. 다른 칸은 정정 감지·상세 주소에 필요 |
| 첨부 쓰임 | `decide_attachment_use(파일명)`를 `gh.py`에 둔다. 순서: 이미지 확장자 → `DISPLAY`, 카탈로그 낱말(카탈로그·카달로그·카다록·팸플릿·팜플렛·리플렛) → `LINK_ONLY`, 파일명에 "공고" 또는 "모집"이 있고 제외 낱말이 없으면 공고문(PDF `ANALYZE` 라벨 "공고문(PDF)", HWP·HWPX `NOTICE_FALLBACK` 라벨 "공고문(HWP)"), 나머지는 라벨 없이 `ANALYZE`로 공통 분류에 맡긴다 | 공통 분류는 라벨에 "공고문"이 있어야 NOTICE로 본다. 팸플릿은 LH와 같이 받지 않는다 |
| 제외 낱말 | SH 낱말(위임장·동의서·신청서·양식·서식·확인서·요구서·각서·별첨·별표·붙임·목록·질의·Q&A·도면·사진·명단·결과·발표·당첨)에 신구대조·대조표·전후표·변경사항·변경내역·변경 안내·정정사항·주택안내·현황을 더한다 | 위 표. 185: "공고문이 없으면 첫 PDF"는 쓰지 않는다 |
| CHANGE_NOTE | 어댑터는 라벨을 붙이지 않고, 기존 `classify_document_kind`의 `정정·변경·신구대조` 낱말로 정해지게 한다. `attachments.py`는 고치지 않는다 | 실제 이름 3종이 모두 이 규칙으로 맞는다. "[붙임] 신구대조표"처럼 붙임 낱말이 앞서면 APPENDIX가 되지만 실제 표본에 없어 그대로 둔다 |
| 다운로드 주소 | 링크의 쿼리만 뽑아 `{gh_download_base_url}/sr/sr7150/selectFileDown.do?{쿼리}`로 만든다 | robots를 확인한 호스트로만 받는다 |
| Referer | 상세 경로(`…/selectPbancDetailView.do`)를 보낸다 | 확인한 2건은 캐시 응답이라 원 서버 조건을 알 수 없다. 브라우저와 같은 헤더라 부담이 없다 |
| robots·간격 | 처음 요청 전 청약센터·CDN의 `robots.txt`를 각각 한 번 읽어 목록·상세·다운로드가 막혀 있으면 `ExternalServiceError`(재시도 안 함). 간격 `GH_REQUEST_INTERVAL_SECONDS`(기본 1초). 일시 오류는 SH처럼 재시도. `www.gh.or.kr`은 쓰지 않는다 | 완료 기준 |
| 상세 이상 판정 | 페이지에 `공고명` 칸이 없으면 `ExternalServiceError`로 `DETAIL_FAILED`. 칸은 있고 첨부가 없으면 빈 목록(공통 흐름이 `ATTACHMENT_MISSING`) | 200 응답의 오류 페이지를 첨부 없는 글과 구분한다 |
| 상품 분류 | `products._CODE_FIELDS[GH] = ("bizTyNm",)`. backend 마이그레이션으로 GH 매핑 5행의 `source_codes_json`을 채운다: 행복주택 `{"bizTyNm": "행복주택"}`, 국민임대·영구임대·장기전세·통합공공임대도 같다. 판정은 닫힌 채(false). 행 추가 없음 | 지금은 코드가 비어 GH가 모두 UNCLASSIFIED다(295와 같은 방식). 숫자 코드(`data-bizTyCd`)는 경쟁률 버튼이 있는 행에만 있어 쓰지 않는다 |
| 배치 연결·명령 | `run_batch_job` 수집기 목록에 `GHCollector`를 LH·SH 뒤로 더한다. `collect-gh --from --to [--types] [--limit] --store-dir --out [--s3]`(DB 안 씀). 식별값은 294 규칙대로 `N-GH-{pbancNo}` | 295를 따른다 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/collect/gh_client.py`(새): `GHNoticeClient` — 목록·상세 HTML, 첨부 바이트, robots 확인, 간격·재시도.
- `ai/src/oinkoink_ai/collect/gh.py`(새): `GHCollector`, `parse_notice_rows`·`parse_total`·`parse_attachments`·`decide_attachment_use`.
- `ai/src/oinkoink_ai/collect/__init__.py`, `collect/products.py`, `collect/README.md`.
- `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`: `GH_BASE_URL`·`GH_DOWNLOAD_BASE_URL`·`GH_REQUEST_INTERVAL_SECONDS`·`GH_TIMEOUT_SECONDS`·`GH_MAX_ATTEMPTS`.
- `ai/src/oinkoink_ai/worker/__main__.py`, `worker/README.md`: 배치 수집기 목록에 GH, `collect-gh` 명령.
- `backend/src/main/resources/db/migration/V2026110XXXXX__set_gh_supply_type_codes.sql`(새), 같은 폴더 `README.md` 한 줄: GH 매핑 5행 UPDATE. GH 공고가 아직 DB에 없어 공고 연결 UPDATE는 넣지 않는다.
- 테스트
  - `tests/fixtures/gh/`: 실제 HTML을 줄인 녹화본과 README. 목록 2쪽(날짜 멈춤·정정 제목), 상세 793(팸플릿·신청서류), 685(정정·신구대조표·카탈로그), 669(전후표·붙임 양식), 148(공고문 2벌·카다록·jpg·정정사항 알림), 141("공고" 없는 공고문·붙임서식).
  - `tests/collect/test_gh.py`: 목록 파싱(닫히지 않은 칸, 정정 제목 원값, 분류·지역·게시일), 날짜 거르기와 쪽 멈춤, 분류 필터, 첨부 파싱, 파일명 규칙(위 표 전부), robots 차단(청약센터·CDN), 간격, 상세 오류 페이지, 공통 흐름으로 S3·수집상태까지.
  - `tests/collect/test_products.py`: GH `bizTyNm` 분류.
- `docs/result/ai/S15P31A303-296-gh-collector.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위 테스트·린트 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- DB 테스트 → 로컬 Docker PostgreSQL로 `uv run pytest -m db`(새 마이그레이션 포함 전체 통과, GH 매핑 코드 확인). Docker를 못 쓰면 못 돌린 이유를 결과 문서에 적는다
- 실제 사이트 몇 건 → `collect-gh --from 2026-08-01 --to 2026-11-01 --limit 3 --store-dir <scratch>`(실제 S3·DB 안 씀, Upstage·GMS 안 부름). 공고문 PDF가 NOTICE이고 HWP는 받지 않았는지 확인하고 받은 파일 목록을 보여 드린다

## 하지 않을 것

- 추출·표본(338), LH 재추출(337), 정정 감지·버전 묶기(`pbancKndCd`·제목은 원값만 남김)
- 단지 탭의 카탈로그 이미지(`selectCtlgFileDown.do`)와 공고 본문 HTML(공급정보 표) 수집
- GH `공공임대`(10년 분양전환·일반매각) 매핑 행 추가: 법정 유형과 처리 여부를 정해야 해 UNCLASSIFIED로 남긴다(307과 같은 결정 대상)
- `sh.py` 수정, `lh_client`·`sh_client`·`gh_client` 공통 추출, 공통 분류 `attachments.py` 수정

## 알아 둘 것 (이번에 고치지 않음)

- **GH 정정은 같은 글을 고쳐 쓰는 것으로 보인다.** 정정 글의 게시일은 그대로이고 파일 버전(`v=`)만 뒤다(778: 게시일 01-29, 정정 파일 02-02, 양식 01-28 / 788: 04-23, 05-04 / 685: 01-24, 02-03). 배치는 이미 저장한 게시글(`pbancNo`)을 건너뛰고 수집 기간도 게시일로 보므로, **저장 뒤에 정정된 GH 공고를 다시 받지 못한다.** 185의 "원공고가 목록에 없음"도 이것으로 설명될 수 있다. 정정 감지 티켓에서 다룰 일이다.
- **SH 공고문 판정 버그.** 오늘 코드로 `sh.decide_attachment_use("공고 변경사항.pdf")`와 `("정정공고 신구대조표.pdf")`를 돌리면 둘 다 "공고문(PDF)"이 된다. SH에도 CHANGE_NOTE 문서를 공고문으로 처리할 수 있어 별도 티켓이 필요하다.

## 열린 질문

1. ~~backend 마이그레이션~~ → 이 MR에 넣는다(11/02 확인). DB 변경이라 담당자 승인을 받고 머지한다.
2. ~~배치 연결~~ → 이 MR에서 켠다(11/02 확인). 머지 뒤 배치가 GH 공고도 처리하므로 같은 배치 한도·크레딧을 나눠 쓴다(LH → SH → GH 순).
