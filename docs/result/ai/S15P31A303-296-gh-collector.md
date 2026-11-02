# S15P31A303-296 — GH 공고 수집기 구현 (어댑터, 목록·상세·첨부 → S3)

## 1. 머리말

- 티켓: [S15P31A303-296](https://ssafy.atlassian.net/browse/S15P31A303-296)
- 브랜치: `feat/S15P31A303-296-gh-collector`
- 계획서: [S15P31A303-296-gh-collector.md](../../plan/ai/S15P31A303-296-gh-collector.md)
- 한 줄 요약
  - 279의 어댑터 틀에 GH 청약센터 어댑터(`GHCollector`·`GHNoticeClient`)를 더했고, 배치(294)가 LH·SH 다음으로 GH도 수집한다.
  - GH 매핑 5행에 목록 유형 이름을 채우는 Flyway 마이그레이션을 넣어 행복·국민·영구·장기전세·통합공공임대 공고가 분류된다.
  - 녹화 HTML로 테스트했고, 실제 사이트에서 5건을 받아 확인했다(로컬 저장만, 실제 S3·DB·Upstage·GMS 안 씀).

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/gh_client.py`(새) | `GHNoticeClient`: 목록·상세 HTML, CDN 첨부, 두 호스트의 `robots.txt` 확인, 재시도·요청 간격 |
| `ai/src/oinkoink_ai/collect/gh.py`(새) | `GHCollector`: 목록 쪽 넘김과 기간 거르기, 첨부 링크 파싱, 파일명으로 쓰임 정하기 |
| `ai/src/oinkoink_ai/collect/products.py` | GH 코드 칸 `bizTyNm` |
| `ai/src/oinkoink_ai/collect/__init__.py`, `collect/README.md` | 공개 이름, GH 규칙 설명 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `GH_BASE_URL`·`GH_DOWNLOAD_BASE_URL`·`GH_REQUEST_INTERVAL_SECONDS`·`GH_TIMEOUT_SECONDS`·`GH_MAX_ATTEMPTS` |
| `ai/src/oinkoink_ai/worker/__main__.py`, `worker/README.md` | 배치 수집기 목록에 GH, `collect-gh` 명령 |
| `backend/.../db/migration/V202611021800__set_gh_supply_type_codes.sql`(새), 같은 폴더 `README.md` | GH 매핑 5행의 `source_codes_json` |
| `ai/tests/collect/test_gh.py`(새), `tests/collect/test_products.py`, `tests/fixtures/gh/`(새) | 녹화 HTML 시험 |

## 3. 코드

### 목록 (`fetch_notices`)

- 서버에 날짜 필터가 없어 어댑터가 `start`~`end`로 거른다.
- 멈추는 조건은 셋이다: 행 0건, "총게시물" 도달, 쪽 전체가 시작일보다 오래됨. 한 행이 아니라 쪽 전체를 보므로 순서가 조금 어긋나도 놓치지 않는다. 배치는 최근 14일만 보므로 대개 1~2쪽에서 멈춘다.
- 첫 쪽에서 행을 못 읽었는데 "총게시물"이 0이 아니거나 없으면 `ExternalServiceError`로 올린다. 화면이 바뀌었을 때 "공고 없음"으로 조용히 끝나지 않게 하려는 것이다.
- `<td>`가 닫히지 않은 칸이 있어 시작점으로 나눈다. 유형은 `bizTyNm`, 지역은 `region`으로 `listing`에 남는다. 제목과 `pbancKndCd`는 원값 그대로다.

### 첨부 쓰임 (`decide_attachment_use`)

GH 상세에는 기관 분류 라벨이 없어 파일명으로 정한다. 순서는 다음과 같다.

1. 이미지 확장자 → `DISPLAY`(파싱 안 함).
2. 카탈로그 낱말(카탈로그·카달로그·카타로그·카다록·팸플릿·팸플렛·팜플렛·리플렛) → `LINK_ONLY`.
3. "공고" 또는 "모집"이 있고 제외 낱말이 없으면 공고문: PDF는 `ANALYZE`, HWP·HWPX는 `NOTICE_FALLBACK`.
4. 나머지는 라벨 없이 `ANALYZE`로 공통 분류에 맡긴다.

SH와 다르게 정한 이유는 실제 파일명이다.

- **"모집"도 공고문 낱말이다.** 옛 글 141의 공고문은 `… 입주자 및 예비입주자 추가모집.pdf`로 "공고"가 없다.
- **신구대조표를 공고문에서 뺀다.** 685의 `정정공고 신구대조표_동탄2 A93.pdf`는 "공고"가 있다. 제외 낱말에 걸리면 라벨 없이 공통 분류로 가고, 공통 낱말("정정·변경·신구대조")로 `CHANGE_NOTE`가 된다. `정정 전후표(0924).pdf`, `정정사항 알림1.pdf`도 같다.
- 공고문이 없는 글에서 다른 PDF를 공고문으로 고르지 않는다(185). 수집상태는 `ATTACHMENT_MISSING`이다.

### 호출 (`gh_client.py`)

- 구조와 재시도·간격은 `sh_client.py`와 같다. 공통 코드로 뽑지 않았다(무관한 리팩터링 금지).
- `robots.txt`는 청약센터와 CDN을 각각 한 번 읽는다. CDN은 청약센터 파일로 302한다.
- 다운로드 주소는 상세 링크의 쿼리만 쓰고 호스트는 설정값으로 만든다. robots를 확인한 호스트로만 받기 위해서다.
- Referer로 상세 경로를 보낸다. Referer 없이 받은 2건은 CDN 캐시 응답이라 원 서버 조건을 확인할 수 없었다.

### 상품 분류와 마이그레이션

- `products._CODE_FIELDS[GH] = ("bizTyNm",)`. 숫자 코드(`data-bizTyCd`)는 경쟁률 버튼이 있는 행에만 있어 쓰지 않는다.
- 판정은 닫힌 채(false)다. 행은 더하지 않았다. GH 공고가 아직 DB에 없어 공고 연결 UPDATE도 넣지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest -q`(rebase 뒤) | 817 passed, 35 skipped(DB 테스트) |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .`(rebase 뒤) | 통과 |
| 로컬 Docker `postgres:18.6`, `TEST_DATABASE_URL=… uv run pytest -m db -q`(rebase 뒤) | 35 passed. 지역 마이그레이션(`V202611021250`) 다음에 새 마이그레이션이 적용됨. GH 5행의 `source_codes_json`·`judgment_enabled` false는 rebase 전에 psql로 확인. 임시 컨테이너는 지움 |
| `collect-gh --from 2026-06-01 --to 2026-11-02 --limit 4 --store-dir <scratch>` | 코드 0. 839·811·808·801 모두 COMPLETE. 공고문 PDF는 NOTICE로 받고 HWP는 받지 않음(`robots.txt` 확인 후, 기본 간격 1초) |
| `collect-gh --from 2025-01-24 --to 2025-01-24 --limit 1 --store-dir <scratch>` | 코드 0. 685 COMPLETE. 정정 공고문 NOTICE, `정정공고 신구대조표_동탄2 A93.pdf` CHANGE_NOTE(받음), 카탈로그 25MB는 `LINK_ONLY`로 안 받음 |

- 생략·실행 불가 항목과 이유: backend Gradle 검사는 돌리지 않았다. Java 변경이 없고, SQL은 위 DB 테스트가 backend 마이그레이션을 순서대로 적용할 때 함께 실행됐다. 실제 Flyway 실행은 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`f13cc62`)으로 rebase했고 충돌은 없었다. 위 pytest·ruff·DB 테스트는 rebase 뒤에 다시 돌렸다. 실제 사이트 확인은 rebase 전에 했고, 그 사이 `collect/`는 바뀌지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge"(사람이 함). 나머지는 충족했다.
- 남은 작업·위험
  - **GH 정정은 같은 글을 고쳐 쓰는 것으로 보인다.** 게시일은 그대로이고 파일 버전(`v=`)만 뒤다(778·788·685 등). 배치는 저장한 `pbancNo`를 건너뛰고 수집 기간도 게시일로 보므로 **저장 뒤 정정된 GH 공고를 다시 받지 못한다.** 정정 감지 티켓에서 다뤄야 한다. 수집기는 `pbancKndCd`와 제목 원값을 남겨 둔다.
  - **SH 공고문 판정 버그는 고치지 않았다.** `sh.decide_attachment_use("공고 변경사항.pdf")`와 `("정정공고 신구대조표.pdf")`가 공고문으로 나온다. 별도 작업으로 제안했다.
  - `공공임대` 유형(10년 분양전환·일반매각, 전체 253건 중 4건)은 매핑 행이 없어 미분류로 남는다.
  - "모집"을 공고문 낱말로 넓혀, `입주자 모집 안내.pdf` 같은 이름이 있으면 공고문이 2개가 될 수 있다. 확인한 상세 20건에는 없었다.
  - 머지 뒤 배치가 GH 공고도 처리하므로 같은 한도·크레딧을 나눠 쓴다.
- 전달 상태: 로컬 커밋 3개, 미push·MR 없음. 마이그레이션이 있어 머지 전 DB 담당자 승인이 필요하다.
