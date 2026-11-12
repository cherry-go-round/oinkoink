# S15P31A303-507 — SH·GH 단지 주소 얻기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-507
- 브랜치: `feat/S15P31A303-507-sh-gh-complex-address`
- 계획서: [S15P31A303-507-sh-gh-complex-address.md](../../plan/ai/S15P31A303-507-sh-gh-complex-address.md)
- 한 줄 요약: GH는 공고 상세 HTML의 지구 묶음에서, SH는 SH주택정보 단지 검색의 주소에서 단지 주소를 얻어 단지 위치(`notice_complex`)로 저장한다. 표본 지오코딩은 GH 26곳 모두(주소를 다듬은 뒤), SH는 찾은 25곳 모두 좌표와 표준 도로명을 얻었다. 추출 지시는 바꾸지 않았다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/gh.py` | `parse_gh_complexes`: 상세 HTML 지구 묶음 → `ComplexInfo`(지구명·소재지·입주예정월). `fetch_detail`이 `NoticeDetail.complexes`에 넣는다 |
| `ai/src/oinkoink_ai/collect/models.py` | `NoticeDetail.complexes` 설명(LH·GH) |
| `ai/src/oinkoink_ai/geo/houses.py` | `split_building_address`가 지번(「동·리·가+번지」)도 나눈다. 도로명과 지번 중 먼저 끝나는 쪽 |
| `ai/src/oinkoink_ai/floor_plan/sh_houseinfo.py` | `find_complex`: 모집단위에 맞는 단지 행 전체(`addr` 포함). `find_complex_code`는 이것을 쓴다 |
| `ai/src/oinkoink_ai/worker/complexes.py` | `update_sh_complexes`: 단지 행이 없을 때 모집단위마다 SH주택정보 단지를 찾아 주소로 저장 |
| `ai/src/oinkoink_ai/worker/batch.py` | `run_batch(sh_finder=…)`. SH 공고는 SH주택정보 단지, 못 찾으면 주택목록 건물(506) |
| `ai/src/oinkoink_ai/worker/__main__.py` | `fill-complexes --agency GH|SH [--ids NV…]`(LH는 지금처럼 `--from`·`--to`). 배치에 `SHHouseInfoFinder`를 넘긴다 |
| `ai/tests/collect/test_gh.py`, `ai/tests/geo/test_houses.py`, `ai/tests/floor_plan/test_finder.py`, `ai/tests/worker/test_complexes.py`, `ai/tests/worker/test_batch.py`, `ai/tests/worker/test_main.py` | 테스트 |
| `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/geo/README.md`, `docs/api/notice-analysis-api.md` | 설명, A28 출처, 11/10 변경 기록 |

BE·FE·DB 스키마는 바꾸지 않았다.

## 3. 코드

### 완료 기준 1 — 단지 주소가 있는 곳

| 기관 | 공고문 공급 대상 표 | 게시판 상세 HTML | 그 밖 |
| --- | --- | --- | --- |
| GH(839·843·845) | 지구명만 있고 주소는 공고문 본문에 흩어져 있다 | **지구 묶음마다 `지구명`·`소재지`(지번+건물 이름)·`입주예정월`** | — |
| SH(2차 행복 SH428, 수요자맞춤형 311962·311965) | 단지명·자치구. 일부 단지명에 지번(「두산위브더 프레스티지 (개봉동 199-4)」) | 단지 주소 표 없음 | **SH주택정보 단지 검색 `result5.addr`(도로명)** |

- GH 상세의 `소재지` 칸은 두 종류다. 지구명 바로 뒤가 단지, 뒤쪽 「접수처 정보」 표의 `소재지`는 접수처다. 지구명 바로 뒤 것만 쓴다.
- GH 소재지 끝에는 버튼 글 「지도보기」와 건물 이름(「다산역 경기행복주택」, 「화성진안1 행복주택 1동」)이 붙는다. 이것 때문에 도로명주소 검색이 26곳 중 15곳에서 표준 주소를 못 찾았다. 「동·리·가+번지」까지만 남긴다.

### 완료 기준 2 — 추출이 아니라 수집기·외부 안내 페이지

- 추출 지시(모집단위 `location`)는 바꾸지 않았다. 그래서 개발셋 측정은 하지 않았다.
- 근거: GH는 수집기가 이미 받는 상세 HTML에 구조화된 칸이 있다. SH는 공고 어디에도 주소 표가 없지만, SH 공고문이 안내하는 SH주택정보에 단지 주소가 있다(평면도 -623과 같은 검색). LLM 호출 없이 얻는다.
- 저장은 LH(505)·매입임대(506)와 같은 `notice_complex`다. A28, 공고 상세 지도, 주변 시설, 출퇴근, 찜 카드(-636)가 그대로 쓴다.

### 흐름

- **GH**: 수집기 `fetch_detail` → `NoticeDetail.complexes` → 배치가 지금처럼 `update_notice_complexes`로 위치·주변 시설을 찾아 저장한다. 이미 저장한 공고는 `fill-complexes --agency GH`가 저장된 상세 주소를 다시 받아 읽는다.
- **SH**: 공고를 저장한 뒤(모집단위가 있어야 한다) `update_sh_complexes`가 모집단위마다 SH주택정보에서 단지를 찾는다. 같은 주소는 한 곳이다. 하나도 못 찾으면 주택목록 건물(506)로 넘어간다. 단지 행이 이미 있으면 건너뛴다.
- 위치 키가 없으면(`geo` 없음) SH 단지·주택목록 건물은 만들지 않는다. GH 지구는 LH 단지처럼 `SKIPPED`로 저장된다.

### 완료 기준 3 — 표본 지오코딩(11/10, 서버 컨테이너 읽기 전용)

| 표본 | 단지 | 주소 얻음 | 원문 소재지로 찾음 | 다듬은 주소로 찾음(표준 도로명) | 비고 |
| --- | --- | --- | --- | --- | --- |
| GH 839 경기행복주택 | 24 | 24 | 23(9) | 24(24) | 원문으로 못 찾은 1곳: `경기도 파주시 금촌동 799-4    지도보기` |
| GH 843 안성공도 | 1 | 1 | 1(1) | 1(1) | |
| GH 845 탑석센트럴자이 | 1 | 1 | 1(1) | 1(1) | 지구명은 「재건축 매입임대(의정부 송산) 49형」 |
| SH 2차 행복(SH428) | 31 모집단위 | 25 | 25(25) | — | 못 찾은 6곳: 고덕온빛채, 방화스카이포레, 두산위브더 프레스티지(개봉동 199-4), 창경궁롯데캐슬 시그니처(삼선5), 용산데시앙포레(효창6), 백련산SK VIEW IPARK(응암10) |

- GH는 원문 소재지와 다듬은 주소(`parse_gh_complexes` 결과, 번지까지)로 두 번 쟀다. 원문은 「지도보기」·건물 이름 때문에 1곳을 못 찾고 15곳은 표준 주소가 비었다. 다듬은 주소는 26곳 모두 좌표와 표준 도로명을 찾았다.
- SH 실패 유형은 모두 SH주택정보 검색 결과 없음이다(이름 표기 차이·신규 단지). 주소가 있는 25곳은 도로명이라 모두 표준 주소까지 찾았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run pytest` | 2125 passed, 56 skipped |
| 로컬 `pg-test`(PostgreSQL 18.6) `uv run pytest -m db` | 56 passed |
| GH 상세 HTML 3개(839·843·845, 11/10 받음)를 `parse_gh_complexes`로 읽기(로컬) | 839 24곳, 843 1곳, 845 1곳. 모두 지번 번지까지 다듬어짐(「진안동 938」, 「신동 900」, 「삼동 160-27」) |
| 표본 지오코딩(서버 컨테이너, 읽기 전용, DB·S3 쓰기 없음) | 3절 표. 다듬은 GH 주소 26곳 모두 `LOCATED`·표준 도로명 있음 |

- 생략·실행 불가 항목과 이유: DB 저장과 앱 지도 확인은 배포 뒤 서버 실행으로 한다.
- 최신 기준 브랜치 반영 여부: 11/10 최신 develop(`447dcecb`)에서 브랜치를 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 리뷰와 develop Merge
  - 배포 뒤 `fill-complexes --agency GH`, `--agency SH`로 이미 저장한 공고를 채우고 앱 지도 확인(재현님)
- 남은 작업·위험
  - **SH주택정보에 없는 단지**: SH 2차 행복 6곳은 단지가 없다. 지번이 이름에 든 단지(「개봉동 199-4」)는 이름에서 지번을 읽는 방법이 있지만 이번에는 하지 않았다.
  - **SH 매입임대(수요자맞춤형)**: 모집단위 이름이 주소(「삼양로 123길 40-12 해피하우스」)인데 단지 행으로 넣지 않았다. 주택목록이 없어 506 경로도 타지 않는다.
  - **GH 지구명**: 845처럼 지구명이 모집단위 이름과 다를 수 있다. 단지가 하나면 FE·BE 단지 맞추기가 그 단지를 고르므로 지도에는 영향이 없다.
  - **SH 요청 수**: 배치가 SH 공고마다 모집단위 수만큼 SH주택정보를 부른다(2차 행복 31회). 평면도 찾기도 같은 검색을 따로 부른다.
