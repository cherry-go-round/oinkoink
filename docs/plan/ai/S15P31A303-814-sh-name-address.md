# S15P31A303-814 — SH 주택 묶음 공고의 단지 위치를 모집단위 이름 주소로 넣기

## 티켓·완료 기준

- 티켓: [S15P31A303-814](https://ssafy.atlassian.net/browse/S15P31A303-814)
- 브랜치: `fix/S15P31A303-814-sh-name-address`
- 완료 기준:
  - [ ] 모집단위 이름 속 도로명주소(괄호 안 포함)를 떼어 내고, 주소가 없는 이름은 쓰지 않는다(테스트)
  - [ ] SH 단지 찾기가 주택 묶음 모집단위도 보고, SH주택정보에서 못 찾으면 이름 속 주소로 단지를 만든다(테스트)
  - [ ] 서버 SH 공고 전체를 읽기만 해 새로 생길 단지가 두 공고뿐인지 확인한다
  - [ ] 배포 뒤 두 공고 단지를 채워(확인 후) 공고 상세 지도가 나온다

## 왜 필요한가

SH 「구로구 도전숙」(`NV-SH-311962-1`)·「강북구 신혼부부(수요자맞춤형)」(`NV-SH-311965-1`) 공고 상세에 지도가 없다. 두 공고 모두 단지 위치 행(`notice_complex`)이 0개다.

- SH는 기관 단지 목록이 없어 배치가 모집단위마다 SH주택정보를 검색해 주소를 얻는다(507, `update_sh_complexes`). 대상 모집단위는 `find_floor_plan_target`이 읽는데, `unit_kind = 'COMPLEX'`만 본다. 두 공고의 모집단위는 모두 `HOUSE_GROUP`이라 찾아 볼 모집단위가 0개다.
- 그다음 길인 주택목록 건물(506, `update_house_complexes`)도 `houses_json`이 비어 아무것도 만들지 않는다.
- 모집단위 이름에 도로명주소가 있다: 「구로구 도전숙 (경인로 70)」, 「인수봉로 72길 15-18 해피하우스」, 「삼양로 123길 40-8 해피하우스 402호」, 「삼양로 123길 40-12 해피하우스 302호」. 서버에서 시·도·구를 붙여 도로명주소 검색을 돌려 보니(저장하지 않음) 네 곳 모두 `LOCATED`였다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/geo/houses.py`: `find_road_address_in_name(name) -> str | None`을 더한다. 이름에서 도로명(「…로」, 「…로 N길」, 「…길」) + 건물번호(「70」, 「15-18」)를 찾는다. 괄호 안을 먼저 보고, 없으면 이름 전체를 본다. 지번(「개봉동 199-4」)과 주소가 없는 이름(「정릉 희망하우징」, 「강동리엔파크 11단지」)은 None이다.
- `ai/src/oinkoink_ai/store/complex_store.py`: `list_recruit_unit_places(conn, notice_version_id)`(`RecruitUnitPlace` 목록)를 더한다. 가장 큰 차수의 모집단위를 종류와 상관없이 이름·시도·시군구(`payload_json`의 `sido`·`sigungu`)로 읽는다. 차수를 고르는 규칙은 `find_floor_plan_target`과 같다.
- `ai/src/oinkoink_ai/worker/complexes.py` `update_sh_complexes`:
  - 대상 모집단위를 `find_floor_plan_target` 대신 `list_recruit_unit_places`로 읽는다(주택 묶음 포함).
  - 모집단위마다 SH주택정보 검색은 지금과 같다. 못 찾으면(`unmatched`) 이름 속 주소를 보고, 있으면 `ComplexInfo(모집단위 이름, "시도 시군구 도로명 건물번호")`로 단지를 만든다(`from_name` 건수).
  - 이름 속 주소도 없으면 지금처럼 `unmatched`만 센다. 같은 주소는 한 단지다(지금 규칙 그대로).
  - 평면도 찾기(`find_floor_plan_target`)는 바꾸지 않는다.
- 시험
  - `ai/tests/geo/test_houses.py`: 위 네 이름 → 주소, 「정릉 희망하우징」·「강동리엔파크 11단지」·「가양동 1457-1 모듈러 행복주택」 → None.
  - `ai/tests/worker/test_complexes.py`: SH주택정보에서 못 찾은 주택 묶음 모집단위가 이름 속 주소로 단지가 되는 경우, 이름에 주소도 없으면 그대로 `unmatched`인 경우. 기존 두 시험은 `list_recruit_unit_places`를 쓰게 고쳐 그대로 통과시킨다.
- `ai/src/oinkoink_ai/geo/README.md`, `worker/complexes.py` 모듈 docstring: SH 단지 설명에 「못 찾으면 모집단위 이름 속 도로명주소」를 한 줄 더한다.

## 검증 — 단계 → 확인 방법

- 시험 먼저 → `uv run pytest tests/geo/test_houses.py tests/worker/test_complexes.py`가 새 시험에서 실패하는지 본다.
- 고친 뒤 → `uv run pytest -q`, `uv run ruff check .`, `uv run ruff format --check .`
- 서버 영향(읽기만) → 현재 SH 공고 4건(행복주택 2차·도전숙·강북 신혼부부·희망하우징)에 새 규칙을 돌려, 저장하지 않고 만들 단지만 센다. 도전숙 1곳·강북 3곳만 새로 생기고, 행복주택 2차는 단지 행이 있어 건너뛰며(`existing`), 희망하우징은 0곳이어야 한다. LLM은 부르지 않는다(크레딧 0).
- 배포 뒤(서버 DB 쓰기, 실행 전 확인) → `python -m oinkoink_ai.worker fill-complexes --agency SH --ids NV-SH-311962-1 NV-SH-311965-1`. DB에서 `notice_complex` 4행이 `LOCATED`인지 보고, 배포 화면 공고 상세에서 지도를 확인한다.

## 하지 않을 것

- 희망하우징(`NV-SH-312339-1`): 이름(「내발산 공공기숙사」·「정릉 희망하우징」)에 주소가 없고 SH주택정보에도 없다. 공고문 소재지를 읽는 방법이 따로 필요하다.
- 이미 단지 행이 있는 SH 공고의 못 찾은 모집단위 채우기(행복주택 2차의 「두산위브더 프레스티지 (개봉동 199-4)」 등). 지금 규칙상 단지 행이 하나라도 있으면 건너뛴다.
- 지번 주소, LH·GH 단지 찾기, 평면도 찾기 대상 바꾸기.

## 열린 질문

- 없음
