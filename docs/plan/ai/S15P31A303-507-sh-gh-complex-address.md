# S15P31A303-507 — SH·GH 단지 주소 얻기

## 티켓·완료 기준

- 티켓: [S15P31A303-507](https://ssafy.atlassian.net/browse/S15P31A303-507)
- 브랜치: `feat/S15P31A303-507-sh-gh-complex-address`
- 크기: 보통(AI 수집기·위치 저장·명령, 문서. BE·FE·DB 스키마는 바꾸지 않는다)
- 완료 기준:
  - [ ] SH·GH 공고 표본에서 단지 주소가 어디에 있는지 본다(공고문 공급 대상 표, 게시판 상세 HTML, 단지 안내 첨부)
  - [ ] 추출에서 모집단위 location(주소)을 채울지, 수집기에서 읽을지 정한다. 추출 지시를 바꾸면 개발셋(S15P31A303-499)에서 먼저 잰다
  - [ ] 표본 공고의 단지 주소를 지오코딩해 성공률과 실패 유형을 기록한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

SH·GH는 LH처럼 단지 주소를 주는 기관 API가 없어서 `notice_complex`가 비어 있다. 그래서 공고 상세 지도(A28)와 찜 카드 생활환경(-636)이 SH·GH에서 비어 있다.

## 조사 결과(11/10, 계획 근거)

- **GH**: 공고 상세 HTML(수집기가 이미 받는 `selectPbancDetailView.do`)의 지구 묶음마다 `지구명`·`소재지`·`입주예정월` 칸이 있다. 소재지는 지번 주소 뒤에 건물 이름과 버튼 글(「지도보기」)이 붙는다(`경기도 남양주시 다산동 6027 다산역 경기행복주택    지도보기`). 접수처 칸에도 `소재지`가 있어 지구명 바로 뒤의 소재지만 단지 주소다.
- **SH**: 공고 HTML·공고문에는 단지 주소 표가 없다. 평면도(623)에서 쓰는 SH주택정보 단지 검색(`selectSearchList.do`)의 `result5`에 단지 주소(`addr`, 도로명)가 있다. 모집단위 이름·자치구로 단지 하나를 고른다(623과 같은 규칙).
- **미리 잰 지오코딩**(505 경로: 도로명주소 검색 → VWorld, 서버에서 읽기 전용)
  - GH 839·843·845 지구 26곳 중 25곳 좌표(96%). 못 찾은 1곳은 `경기도 파주시 금촌동 799-4    지도보기`. 찾은 곳도 15곳은 뒤에 붙은 글 때문에 표준 주소가 비었다.
  - SH 2차 행복 모집단위 31곳 중 25곳이 SH주택정보에서 단지 하나로 맞았고, 25곳 모두 좌표를 찾았다. 못 맞춘 6곳은 검색 결과 없음(고덕온빛채·방화스카이포레·두산위브더 프레스티지·창경궁롯데캐슬 시그니처·용산데시앙포레·백련산SK VIEW IPARK).

## 결정

- 추출 지시는 바꾸지 않는다(모집단위 `location`을 LLM으로 채우지 않는다). GH는 수집기, SH는 저장 뒤 SH주택정보에서 읽는다. 그래서 개발셋 측정은 하지 않는다.
- 저장은 LH(505)·매입임대(506)와 같은 `notice_complex`다. A28·지도·주변 시설·찜 카드가 그대로 쓴다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/collect/gh.py`: `parse_gh_complexes(html)`. 지구명 바로 뒤의 소재지·입주예정월을 `ComplexInfo`(이름=지구명)로 만든다. 소재지에서 「지도보기」를 떼고, 지번(…동·리·가 + 번지) 뒤의 건물 이름은 상세주소(`detail_address`)로 나눈다. `fetch_detail`이 `NoticeDetail.complexes`에 넣는다. 세대수는 비운다(모집호수는 건물 세대수가 아니다).
- `ai/src/oinkoink_ai/floor_plan/sh_houseinfo.py`: 단지 검색을 `find_complex(unit) -> dict | None`(행 전체)으로 나누고 `find_complex_code`는 그것을 쓴다.
- `ai/src/oinkoink_ai/worker/complexes.py`: `update_sh_complexes(connect, geo, finder, notice_version_id)`. 단지 행이 있으면 건너뛴다. 모집단위마다 SH주택정보 단지를 찾아 `ComplexInfo(이름=SH 단지명, 주소=addr)`로 `update_notice_complexes`에 넘긴다.
- `ai/src/oinkoink_ai/worker/batch.py`: SH 공고를 저장한 뒤 `update_sh_complexes`를 부른다(실패는 `complex_failed`). GH는 수집기 단지가 있어 지금 경로(`update_notice_complexes`)로 저장된다.
- `ai/src/oinkoink_ai/worker/__main__.py`: `fill-complexes`에 `--agency`(기본 LH)와 `--ids`를 더한다. GH는 저장된 공고의 상세 화면을 다시 받아 지구를 읽고, SH는 SH주택정보로 찾는다. LH는 지금처럼 `--from`·`--to`가 필요하다.
- 테스트: `ai/tests/collect/test_gh.py`(지구 표 읽기, 실제 HTML 조각), `ai/tests/floor_plan/test_finder.py` 또는 새 테스트(`find_complex`), `ai/tests/worker/test_complexes.py`(SH 흐름), `ai/tests/worker/test_batch.py`(SH 저장 뒤 호출), CLI 인자.
- 문서: `ai/src/oinkoink_ai/collect/README.md`·`geo/README.md`, `docs/api/notice-analysis-api.md` A28(SH·GH 단지 출처, 변경 기록), 결과 문서.

## 검증 — 단계 → 확인 방법

- `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest`, `uv run pytest -m db`(로컬 pg-test) → 통과
- 배포 뒤 재현님이 `fill-complexes --agency GH`, `--agency SH` → DB에서 공고별 `notice_complex` 행·`LOCATED` 수 확인(읽기 전용)
- 앱 GH 839·845, SH 2차 행복 공고 상세 지도에서 단지 핀과 주변 시설 확인(재현님)

## 하지 않을 것

- 추출 지시·모집단위 `location` 변경
- SH주택정보에서 못 찾는 SH 단지(6곳) 따로 찾기, SH 매입임대(수요자맞춤형)의 모집단위 이름 속 주소 읽기
- 찜 카드 연결(BE, -636)
- 단지 사진

## 열린 질문

- 없음
