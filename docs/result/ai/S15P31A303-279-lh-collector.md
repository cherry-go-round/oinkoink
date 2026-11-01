# S15P31A303-279 — LH 공고 수집기 구현 (목록·상세·첨부 → S3)

## 1. 머리말

- 티켓: [S15P31A303-279](https://ssafy.atlassian.net/browse/S15P31A303-279)
- 브랜치: `feat/S15P31A303-279-lh-collector`
- 계획서: [S15P31A303-279-lh-collector.md](../../plan/ai/S15P31A303-279-lh-collector.md)
- 한 줄 요약: 기관 어댑터 틀(`AgencyCollector` + 공통 흐름 `collect_notices`)과 첫 어댑터 LH를 만들었다. LH 목록 → 상세 → 첨부를 받아 실제 형식으로 분류하고 원본을 S3 `raw/`에 두며 수집 결과를 돌려준다. 실제 API로 공고 14건(첨부 80개, 그중 57개 저장)을 받아 확인했다. DB에는 쓰지 않는다(배치 흐름 294).

## 2. 구조

```
ai/src/oinkoink_ai/
├── collect/
│   ├── __init__.py        # 새: 공개 이름
│   ├── base.py            # 새: 어댑터 계약 AgencyCollector, 공통 흐름 collect_notices, redact_url
│   ├── attachments.py     # 새: 형식 판정·HTML 판정·문서 종류·라벨 불일치
│   ├── models.py          # 새: ListedNotice·AttachmentRef·CollectedNotice·CollectedFile·CollectResult, AttachmentUse
│   ├── lh_client.py       # 새: LHNoticeClient (공공데이터포털 API·LH 첨부 서버)
│   ├── lh.py              # 새: LHCollector (LH 어댑터)
│   └── README.md          # 구현에 맞춰 다시 씀
├── core/config.py         # DATA_GO_KR_KEY·LH_* 설정, 비밀값 목록에 키 추가
├── store/object_store.py  # build_raw_key·RAW_EXTENSIONS (pipeline과 같이 씀)
└── worker/
    ├── __main__.py        # collect-lh 하위 명령
    ├── pipeline.py        # raw 키 식을 build_raw_key로 바꿈(동작 같음)
    └── README.md          # collect-lh, serve 설명 갱신
ai/tests/collect/          # 새: conftest(가짜 LH 서버)·test_attachments·test_lh_client·test_base·test_lh
ai/tests/fixtures/lh/      # 새: 녹화 응답 5개(목록 2쪽·상세 3건) + README
ai/.env.example            # DATA_GO_KR_KEY·LH_* 칸
infra/deploy/README.md     # DATA_GO_KR_KEY 주석 확정(배포 job을 깨우지 않는 파일)
```

## 3. 코드

### 어댑터와 공통 흐름

- 어댑터(`AgencyCollector` Protocol)는 기관마다 다른 일 세 가지만 한다: `fetch_notices(start, end)`, `fetch_detail(notice)`, `fetch_attachment(ref)`. 외부에서 받는 동작이라 네이밍 규칙의 `fetch`를 쓴다. 실패는 `ExternalServiceError`로 올린다.
- 공통 흐름 `collect_notices(collector, store, start, end, limit=…)`가 형식 판정·문서 종류·S3 저장·수집상태·수집시도를 맡는다. 공고 하나·첨부 하나가 실패해도 나머지는 계속하고, 목록부터 실패하면 공고 없이 수집시도만 돌려준다.
- 첨부 쓰임(`AttachmentUse`)은 어댑터가 라벨을 보고 정한다: `ANALYZE`(받아서 파싱), `DISPLAY`(받되 파싱 안 함), `LINK_ONLY`(안 받고 URL만), `NOTICE_FALLBACK`(공고문 PDF를 못 받았을 때만 받음). SH·GH(295·296)는 어댑터만 더하면 된다.

### 형식·종류 (`attachments.py`)

- 앞 바이트로 판정: `%PDF-` → PDF, OLE → `HWP Document File`이 있으면 HWP 아니면 XLS, ZIP → `mimetype`(hwp)이면 HWPX, `[Content_Types].xml`에 spreadsheetml이면 XLSX, 그 밖은 ZIP, JPG·PNG·BMP는 이미지(`FileFormat.OTHER` + 확장자). `FileFormat`에 이미지 값을 더하지 않아 스키마·DDL은 그대로다.
- 문서 종류: 라벨이 공고문이면 NOTICE(엑셀이면 HOUSE_LIST). 그 밖은 파일명 낱말 Q&A → 양식 → (엑셀이거나 주택목록 낱말) 주택목록 → 별표 → 변경, 남으면 ZIP → 양식, 나머지 OTHER. LH 파일명이 "붙임."·"별첨"으로 시작하는 일이 많아 별표 낱말을 뒤로 뺐다(실제 수집에서 찾음, 4절).
- 라벨 괄호(`(PDF)`·`(hwp)`)나 파일명 확장자가 실제 형식과 다르면 수집시도 `LABEL_MISMATCH`. 라벨 "hwp"는 HWPX에도 붙어 같은 계열로 본다.

### LH (`lh_client.py`·`lh.py`)

- 목록: `PAN_ST_DT`·`PAN_ED_DT`(YYYYMMDD), `PAGE`를 올리며 `ALL_CNT`까지. 유형(`06`·`13`)마다 돌고 같은 `PAN_ID`는 한 번만.
- 상세: 목록 행의 `SPL_INF_TP_CD`·`CCR_CNNT_SYS_DS_CD`·`PAN_ID`·`UPP_AIS_TP_CD`·`AIS_TP_CD`를 그대로 넘긴다. 첨부는 `dsAhflInfo`, 단지 이미지는 `dsSbdAhfl`. `…Nm` 블록(칸 이름 설명)은 쓰지 않는다.
- 쓰임: 카탈로그·정정카탈로그·카다로그 → `LINK_ONLY`, 공고문(hwp)·정정공고문(HWP) → `NOTICE_FALLBACK`, 단지 이미지 → `DISPLAY`, 나머지 → `ANALYZE`.
- 이미지: 주소(`lhImageView2.do`)가 HTML 뷰어라 첫 `<img src>`를 꺼내 같은 호스트로 한 번 더 받는다. 뷰어 `<img>`에는 `onerror="this.src='/images/co/na/noImg.gif'"`가 붙어 있어 첫 `src`만 잡는다.
- 재시도: 429·5xx·타임아웃·연결 오류만 `LH_MAX_ATTEMPTS`(3)번, 지수 대기. 4xx·JSON 아닌 응답(키 오류는 200 + XML)·`SS_CODE != Y`는 바로 실패. 요청 사이 `LH_REQUEST_INTERVAL_SECONDS`(1초).
- 키: 인코딩 키면 풀어서 httpx가 한 번만 인코딩한다. 예외·수집시도·결과의 URL에서 `serviceKey`를 지우고(`redact_url`), httpx 예외는 키가 든 요청을 들고 있어 잇지 않는다(`from None`). 로그 가림 목록에 키(인코딩·디코딩 둘 다)를 넣었다.
- 첨부 주소는 쿼리(`fileid`)를 이미 갖고 있다. httpx에 빈 `params={}`를 넘기면 쿼리가 지워져 첨부 요청은 `params` 없이 보낸다(테스트에서 찾음).

### 수집상태

- 상세 실패 → `DETAIL_FAILED`. 분석용 첨부(`ANALYZE`·받은 `NOTICE_FALLBACK`)가 하나라도 실패했거나 공고문을 하나도 못 받았으면 `ATTACHMENT_MISSING`. 그 밖은 `COMPLETE`. 표시용 실패는 상태를 바꾸지 않는다(실패 정책 4.1).
- 실패 사유: HTTP 오류(재시도 뒤), 빈 파일, 파일 대신 HTML, 표시용인데 이미지가 아님.

### `collect-lh`

`python -m oinkoink_ai.worker collect-lh --from … --to … [--types 06,13] [--limit N] --store-dir DIR | --s3 --out result.json`. 원본은 저장소 `raw/`, 결과는 JSON. 목록이 실패하면 코드 3.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run ruff check .` | 통과 |
| `ai/`에서 `uv run ruff format --check .` | 통과 |
| `ai/`에서 `uv run pytest` | 511 passed, 29 skipped(로컬 PostgreSQL이 필요한 DB 테스트, 기존과 같음). 기존 455개 + 새 테스트 56개(`tests/collect/`) |
| 실제 API 1: `collect-lh --from 2026-10-01 --to 2026-10-31 --types 06 --limit 5 --store-dir <scratch>` | 공고 5건 모두 COMPLETE, 수집시도 42건 모두 SUCCESS. 공고문 PDF 5·양식 HWPX 11·ZIP 1·단지 이미지 14(모두 다른 파일, 0.4~2.9MB) 저장 31MB. 카탈로그 4개는 URL만, 공고문 HWPX 5개는 PDF가 있어 받지 않음 |
| 같은 명령 다시 실행 | `raw/` 객체 목록·수정 시각 변화 없음(다시 쓰지 않음) |
| 실제 API 2: `--from 2026-10-22 --to 2026-10-23 --types 06` | 공고 7건 모두 COMPLETE, 수집시도 25건 SUCCESS |
| 실제 API 3: 9~10월 매입임대 2건만 고르는 확인 스크립트(스크래치) | 목록 267건 중 매입 85건, 2건 수집. 주택목록 xlsx 2개가 XLSX로 저장 |
| 결과 JSON·로그에 키 검색(`grep -F`, 인코딩·디코딩 둘 다) | 0건 |
| 실제 분석용 첨부 35개 + 녹화 응답 100건 파일명 재분류 | 실제 35개 모두 맞음(NOTICE 14·FORM 19·HOUSE_LIST 2, 공고 사이 같은 양식 포함). 녹화 247개: NOTICE 104·FORM 51·HOUSE_LIST 47·QNA 40·OTHER 4(유의사항·공통제출서류)·APPENDIX 1(붙임5.동호배치도) |
| `git diff --check` | 공백 오류 없음 |

실제 API로 찾아 고친 것:

- 단지 이미지가 모두 같은 4.6KB 파일로 저장됐다. 뷰어 `<img>`의 `onerror` 안 `this.src='…noImg.gif'`를 정규식이 잡았다. 첫 `src`만 잡게 고치고, 가짜 서버 HTML에도 `onerror`를 넣어 `noImg`를 요청하지 않는지 시험한다.
- `붙임.26.2차_통합공고_공급주택_목록.xlsx`가 "붙임" 때문에 별표로 분류됐다. 엑셀·주택목록 낱말을 별표 낱말보다 먼저 보고, "공급주택_목록"처럼 사이에 밑줄이 낀 이름도 잡게 했다. "별첨2.…신청확인서", "별첨3.…제공요구서"가 별표로 가던 것도 양식 낱말(확인서·요구서)로 고쳤다.

- 생략·실행 불가 항목과 이유: `--s3`(실제 버킷 쓰기)는 돌리지 않았다. 저장소 인터페이스는 기존 `S3ObjectStore`를 그대로 쓴다. 실제 API 결과 파일은 스크래치 폴더에만 두었다.
- 최신 기준 브랜치 반영 여부: 이 브랜치는 `origin/develop`보다 31커밋 뒤다(10/30 계획서 커밋 위). 그 31커밋은 `ai/`·`infra/deploy/`를 바꾸지 않았다. MR 직전에 `git rebase origin/develop` 후 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge"만 남았다.
- 남은 작업·위험
  - DB 저장·공급유형 매핑·파이프라인 연결(받지 않은 카탈로그도 `notice_document` 행으로 남김): S15P31A303-294.
  - SH·GH 어댑터: S15P31A303-295·296.
  - 정정 감지·버전 묶기: 티켓 없음. 그 전까지 LH 정정공고는 새 공고로 들어온다.
  - 실패 정책 1.5 Q8④("카탈로그·이미지 받지 않음")를 "단지 이미지는 표시용으로 받음, 카탈로그는 URL만"으로 고치는 것은 Notion에서 재현이 한다.
  - 분류 규칙은 파일명 낱말이라 처음 보는 이름은 OTHER로 남을 수 있다(녹화 247개 중 4개). OTHER도 받아서 파이프라인에 넘기므로 빠지지는 않는다.
  - 목록을 유형마다 끝까지 받은 뒤 상세로 넘어간다. 중간 유형이 실패하면 목록 전체를 실패로 본다(다음 배치가 다시 한다).
  - LH 첨부 경로 `lhFile.do`는 robots.txt 금지 경로지만 10/30에 이용 범위·권한을 확인했다(계획서 "정한 것"). 요청 간격 1초를 둔다.
- 전달 상태: 로컬 변경만. 커밋·push·MR 하지 않음. Jira 상태 변경 안 함.
