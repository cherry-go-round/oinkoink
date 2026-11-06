# S15P31A303-307 — SH 공급 유형 매핑 보완 (임대 유형별 공고 확인 후 분류표 행 추가)

## 1. 머리말

- 티켓: [S15P31A303-307](https://ssafy.atlassian.net/browse/S15P31A303-307)
- 브랜치: `feat/S15P31A303-307-sh-supply-type-mapping`
- 계획서: [S15P31A303-307-sh-supply-type-mapping.md](../../plan/ai/S15P31A303-307-sh-supply-type-mapping.md)
- 한 줄 요약: SH 게시판 2년치를 유형별로 확인해 공공임대 8행(전세임대 2·매입임대 4·청년안심주택·재개발임대)을 매핑에 더했다. `13` 필터에만 올라와 버려지던 매입임대 공고(청년 매입임대 5건 등)도 받게 했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611070720__add_sh_supply_types.sql` | 새 SH 매핑 8행, 매입임대 4행의 `source_codes_json`을 `04`·`13`으로, 매핑이 빈 공고 연결 |
| `ai/src/oinkoink_ai/collect/products.py` | SH 섞인 코드에 `13`, 제목의 「Ⅰ유형」 상품 번호를 상품명 뒤로 옮겨 비교 |
| `ai/tests/collect/test_products.py` | 마이그레이션 뒤 SH 매핑 전부로 실제 제목 24개 분류 시험 |
| `ai/src/oinkoink_ai/collect/README.md`, `backend/src/main/resources/db/migration/README.md` | SH 섞인 코드와 307 마이그레이션 설명 |

더한 행(모두 `judgment_enabled = false`):

| `supply_type_key` | `legal_type` | `display_type` | `supply_frame` | `splyTy` |
| --- | --- | --- | --- | --- |
| `SH\|JEONSE_LEASE\|전세임대형든든주택` | `JEONSE_LEASE` | `JEONSE_LEASE` | `SEARCH` | 20 |
| `SH\|JEONSE_LEASE\|신혼신생아전세임대Ⅰ` | `JEONSE_LEASE` | `JEONSE_LEASE` | `SEARCH` | 20 |
| `SH\|PURCHASE\|다자녀매입임대` | `PURCHASE` | `PURCHASE` | `UNIT` | 04·13 |
| `SH\|PURCHASE\|기숙사형청년주택` | `PURCHASE` | `PURCHASE` | `UNIT` | 04·13 |
| `SH\|PURCHASE\|장기미임대매입임대` | `PURCHASE` | `PURCHASE` | `UNIT` | 04·13 |
| `SH\|PURCHASE\|수요자맞춤형매입임대` | `PURCHASE` | `PURCHASE` | `UNIT` | 14 |
| `SH\|PURCHASE\|청년안심주택` | `PURCHASE` | `PURCHASE` | `COMPLEX` | 10 |
| `SH\|LEGACY_PUBLIC\|재개발임대` | `LEGACY_PUBLIC` | `PUBLIC` | `COMPLEX` | 02·23 |

## 3. 코드

### 유형별 조사

`SHCollector.fetch_notices`로 2024-11-01~2026-11-07 목록을 유형마다 받고, 유형마다 앞 3건은 `collect-sh --limit 3`으로 첨부까지 받았다(DB에 쓰지 않음). 표는 계획서 「조사 결과」에 있다. 첨부는 모든 유형이 공고문 PDF 1개에 서식·기타 PDF가 붙는 모양이라 수집 코드는 바꾸지 않았다.

조사에서 계획 밖의 문제가 하나 나왔다. SH는 매입임대 공고를 `04` 말고 `13`("도시형생활") 필터에도 올린다. 2년 동안 청년 매입임대 5건, 미리내집(신혼·신생아 매입임대Ⅱ) 1건, 장기미임대 매입임대 2건이 `13`에만 있어서, 이미 매핑한 상품인데도 목록 단계에서 버려지고 있었다.

### 무엇을 넣었나

- 넣은 기준: 공공주택특별법의 공공임대이고 LH 매핑에 같은 종류(매입임대·전세임대)가 있는 상품. 매입임대는 공공이 주택을 사서, 전세임대는 공공이 전세 계약을 맺어 다시 빌려주는 공공임대다.
- 청년안심주택(공공임대): 공고문(302646)에 「공공임대주택으로서 민간이 건설하고 서울시와 SH가 매입하여 공급하며 분양전환 되지 않습니다」, 「매입임대주택 업무처리지침」을 따른다고 적혀 있어 `PURCHASE`로 두었다. 같은 단지의 공공지원민간임대분은 이 공고가 아니다. 단지별로 모집하므로 `COMPLEX`다.
- 재개발임대: 도시정비법 임대라 공공주택특별법 유형이 없다. LH 50년 공공임대와 같이 `LEGACY_PUBLIC`, 표시 `PUBLIC`이다. 실제 모집공고는 `02`에, 결과·일정 안내는 `23`에 올라와 두 코드를 모두 준다.
- 넣지 않은 것: 희망하우징(공공기숙사)·보증금지원형 장기안심(보증금 지원 사업)·공공원룸·공공·주거환경임대는 보류, 두레주택·협동조합·연극인·예술인 주택·사회주택(2년 0건)·공공한옥은 제외다. 계속 미분류로 남는다.

### 분류 코드

- `13`을 `_MIXED_CODES`에 더했다. 지금은 `13` 후보가 매입 7행이라 어차피 제목으로 가르지만, 후보가 하나만 남더라도 원룸·협동조합 공고를 매입임대로 고르지 않게 한다.
- `20`의 두 전세임대 행은 제목으로 가른다. 「2026년 신혼 · 신생아 (Ⅰ유형) 전세임대」처럼 번호를 앞에 쓴 제목은 상품명 「신혼·신생아 전세임대Ⅰ」과 맞지 않아, `normalize_name`이 `Ⅰ유형…임대`를 `…임대Ⅰ`로 옮긴다. 화면에 나가는 `supply_type_name`은 LH와 같은 표기로 두었다.
- `14`(수요자맞춤형)와 `10`(청년안심주택)은 코드가 그 상품 하나뿐이라 제목에 상품명이 없어도 고른다(「창동 아우르네빌리지(일자리연계형 지원주택)」도 수요자맞춤형 매입임대).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과(203 files already formatted) |
| `cd ai && uv run python -m compileall -q src` | 통과 |
| `cd ai && uv run pytest` | 1520 passed, 38 skipped. rebase 뒤 다시 실행해 1522 passed, 38 skipped(504 시험 2개 추가) |
| `cd backend && ./gradlew test` | BUILD SUCCESSFUL, 1119 tests, 실패·오류 0. Testcontainers DB에 `202611070720 - add sh supply types`까지 21개 마이그레이션 적용 |

- 시험 입력은 조사에서 받은 실제 제목이다. 추가한 상품 14개 제목은 기대한 행으로, 보류·제외 유형 10개 제목은 미분류로 나오는 것을 확인했다.
- 개발 서버 배치에서 새 매핑으로 공고가 처리되는지는 배포 뒤에 본다. 이 티켓에서는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 4e29997(504 머지)로 rebase했다. 충돌은 없었다. AI 검사는 rebase 뒤 다시 돌렸고, BE 테스트는 504가 `backend/`를 바꾸지 않아 다시 돌리지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 머지
- 새 매핑으로 배치가 처리할 SH 공고가 늘어 GMS 크레딧을 더 쓴다(지난 2년 기준 19건).
- 새 상품의 추출·판정 품질은 확인하지 않았다. 판정은 닫혀 있고, 열려면 상품별 평가셋이 필요하다.
- SH가 필터 코드를 또 다르게 쓰면(예: 매입 공고를 다른 코드에 올리면) 다시 미분류가 된다. 배치 미분류 수로 본다.
