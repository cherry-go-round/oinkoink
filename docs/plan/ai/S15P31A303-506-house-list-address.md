# S15P31A303-506 — 매입임대 주택목록 xlsx에서 주택 주소 읽기

## 티켓·완료 기준

- 티켓: [S15P31A303-506](https://ssafy.atlassian.net/browse/S15P31A303-506)
- 브랜치: `feat/S15P31A303-506-house-list-address`
- 크기: 보통(코드 변경 없이 조사·측정과 결과 문서)
- 완료 기준:
  - [ ] LH·SH 매입임대 주택목록 표본에서 주소·동호·면적 칸의 위치와 이름을 조사해 적는다(기관·지역본부마다 틀이 다를 수 있다)
  - [ ] 주택목록 xlsx에서 주택 주소 목록을 읽는 코드를 만든다. 칸을 못 찾으면 빈 목록이고 공고 처리를 막지 않는다. 단위 테스트로 확인한다
  - [ ] 표본 공고의 주택 주소를 지오코딩해 성공률과 실패 유형을 기록한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

매입임대는 공고 상세 API에 단지 블록(`dsSbd`)이 없어서, 주택마다의 주소는 주택목록 xlsx에만 있다. 티켓을 만들 때(10/24)는 추출 결과의 주택(`house`)이 비어 있었다.

11/10 확인 결과, 이 중 앞의 두 기준은 S15P31A303-285가 이미 채웠다.

- `ai/src/oinkoink_ai/parse/sheet.py`: xlsx → 시트 행. 주소 칸과 호·전용면적 칸이 함께 있는 머리글을 찾고, 못 찾은 시트는 건너뛴다.
- `ai/src/oinkoink_ai/extract/houses.py`: 시트 행 → 주택(LLM 없이). 못 읽은 칸은 `UNRESOLVED`로 두고 공고 처리를 막지 않는다.
- 테스트: `ai/tests/parse/test_sheet.py`, `ai/tests/extract/test_houses.py`. 285 결과 문서에 저장소 밖 표본 14개 중 13개 성공(2,350행)이 있다.
- 서버 현재 공고: 주택목록 xlsx가 있는 청주 다자녀(28채), 부산 2차 일반(52채)은 주택이 모두 주소와 함께 저장돼 있다. 주택이 비어 있는 매입임대 공고(전북·거창·창원·제주, SH 수요자맞춤형 2건)는 주택목록 xlsx가 없는 공고다.

남은 것은 표본 칸 조사를 한곳에 정리하는 일과, 주택 주소를 실제로 지오코딩해 보는 일이다.

## 할 일 — 파일 단위

- 칸 조사: 표본 xlsx 4개(서버의 청주·부산 주택목록, 저장소 fixture `lh_jeju.xlsx`·`sh_255367.xlsx`)를 `read_sheet_rows`로 읽어 시트·머리글 행·주소·동·호·면적 칸 이름을 표로 적는다. 285의 표본 14개 결과도 함께 인용한다.
- 지오코딩 측정: 표본 주택 주소를 505의 단지 위치 찾기와 같은 경로로 찾는다(도로명주소 검색 → VWorld 좌표, `geo/locate.py`의 `locate_complex`에 주소를 `ComplexInfo`로 넘김).
  - 서버 컨테이너에서 읽기 전용으로 돌린다. 키는 서버 env를 쓴다. DB·S3에는 쓰지 않는다.
  - 측정 스크립트는 저장소에 넣지 않는다(일회성). 실행 방법과 결과만 결과 문서에 남긴다.
  - 주변 시설(카카오)은 부르지 않는다. 위치만 본다.
  - 같은 주소(한 건물 여러 호)는 한 번만 부른다.
- `docs/result/ai/S15P31A303-506-house-list-address.md`: 완료 기준 1·2는 285 근거로, 3은 측정 결과(성공률·실패 유형·예시)로 적는다. 주택 좌표 저장·지도 연동은 후속 제안으로 적는다.

## 검증 — 단계 → 확인 방법

- 칸 조사 → 표본 4개 모두 머리글 행과 주소 칸을 찾는지, 행 수와 주소 있는 행 수
- 지오코딩 → 고유 주소 수, `LOCATED`·`NOT_FOUND`·`FAILED` 건수, 실패 주소의 유형(지번·건물명 섞임·옛 행정구역 등)
- 코드 변경이 없으므로 애플리케이션 검사는 생략하고 이유를 결과 문서에 적는다.

## 하지 않을 것

- 주택 좌표 저장, BE API, 화면 지도(결과를 보고 후속 티켓으로 제안)
- `.xls`·ZIP 안 엑셀·PDF 주택목록 읽기(285·514 범위)
- 주택목록이 없는 매입임대 공고의 주소 찾기
- 주변 생활시설 조회

## 열린 질문

- 없음

## 2차(11/10 추가) — 매입임대 건물 위치 저장

- 브랜치: `feat/S15P31A303-506-house-location`
- 크기: 보통(AI 저장·배치·명령, 문서. BE·FE·DB 스키마는 바꾸지 않는다)
- 추가 완료 기준
  - [ ] 매입임대 주택목록의 건물 주소를 지오코딩해 단지 위치(`notice_complex`)로 저장한다. 건물번호 뒤 글(통·반·건물 이름)은 떼고 찾는다
  - [ ] 배치가 새 공고에 채우고, 이미 저장한 공고는 명령으로 채운다
  - [ ] 서버에서 청주·부산 매입임대를 채우고 앱 공고 상세 지도에서 건물 위치와 주변 시설을 확인한다
  - [ ] 테스트, 결과 문서 보충, 리뷰와 develop Merge

### 왜 이렇게 하나

매입임대는 기관 API에 단지(`dsSbd`)가 없어서 `notice_complex`가 비어 있고, 공고 상세 지도(A28)도 비어 있다. 주택목록에서 읽은 주택(`recruitment_unit.houses_json`)의 건물 주소를 같은 표에 단지처럼 넣으면 A28, 공고 상세 지도(여러 핀), 주변 시설, 출퇴근 칸을 그대로 쓴다. 고유 건물 주소만 찾으면 된다(1차 표본 140채 → 70곳).

### 할 일 — 파일 단위

- `ai/src/oinkoink_ai/store/complex_store.py`
  - `list_house_addresses(conn, notice_version_id)`: 현재 규칙 차수의 `houses_json`에서 건물 주소·건물 이름을 주택 순서대로 읽는다.
  - `has_notice_complexes(conn, notice_version_id)`: 공고 버전에 단지 행이 이미 있는지 본다.
- `ai/src/oinkoink_ai/geo/houses.py`(새)
  - `split_building_address(address)`: 「도로명+건물번호」까지와 나머지로 나눈다(`연수로392번가길 17-1, 6통 4반 (광안동)` → `…연수로392번가길 17-1`).
  - `build_house_complexes(houses)`: 나눈 주소로 묶어 건물마다 `ComplexInfo` 하나를 만든다. 이름은 주택목록의 건물 이름(SH `주택명`)이 있으면 그것, 없으면 비운다. 세대수·입주월은 비운다(주택목록의 호 수는 건물 세대수가 아니다).
- `ai/src/oinkoink_ai/worker/complexes.py`
  - `update_house_complexes(connect, geo, notice_version_id)`: 단지 행이 이미 있으면(기관 API 단지) 건너뛴다. 없으면 주택에서 건물을 만들어 기존 `update_notice_complexes`로 찾고 저장한다(같은 주소 재사용·주변 시설 포함).
- `ai/src/oinkoink_ai/worker/batch.py`: `_save_complexes`에서 기관 단지가 없으면 `update_house_complexes`를 부른다. 실패는 지금처럼 `complex_failed`로만 센다.
- `ai/src/oinkoink_ai/worker/__main__.py`: `fill-house-complexes [--ids NV…]`. 현재 공고 버전 중 주택이 있고 단지 행이 없는 버전을 채운다.
- 테스트: `ai/tests/geo/test_houses.py`(주소 나누기·묶기), `ai/tests/worker/test_complexes.py`(건너뛰기·저장 흐름), `ai/tests/store/…`(DB: 주택 주소 읽기).
- 문서: `ai/src/oinkoink_ai/geo/README.md`, `ai/src/oinkoink_ai/worker` 명령 설명, `docs/api/notice-analysis-api.md` A28(매입임대는 주택목록 건물), 결과 문서 보충.

### 검증 — 단계 → 확인 방법

- `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest`, `uv run pytest -m db`(로컬 pg-test) → 통과
- 배포 뒤 재현님이 `fill-house-complexes --ids` 청주·부산 → DB에서 `notice_complex` 행 수·`LOCATED` 수 확인(읽기 전용)
- 앱 공고 상세 지도에 건물 핀과 주변 시설이 보이는지 재현님 확인

### 하지 않을 것

- DB 스키마·BE·FE 변경. 표 설명(「기관 API 단지」)은 API 명세와 README에 적고 마이그레이션은 만들지 않는다
- 주택 상세(모집단위 「전체」) 화면에 건물 지도 붙이기. 지금 규칙상 단지가 여럿이면 주택 상세 지도는 비고, 공고 상세 지도에서 모두 보인다
- 주택목록이 없는 매입임대 공고

### 열린 질문

- 없음
