# S15P31A303-814 — SH 주택 묶음 공고의 단지 위치를 모집단위 이름 주소로 넣기

## 1. 머리말

- 티켓: [S15P31A303-814](https://ssafy.atlassian.net/browse/S15P31A303-814)
- 브랜치: `fix/S15P31A303-814-sh-name-address`
- 계획서: [S15P31A303-814-sh-name-address.md](../../plan/ai/S15P31A303-814-sh-name-address.md)
- 한 줄 요약: SH 단지 찾기가 주택 묶음 모집단위도 읽고, SH주택정보에서 못 찾으면 모집단위 이름 속 도로명주소로 단지를 만든다. 서버 SH 공고 4건 중 도전숙(1곳)·강북 신혼부부(3곳)에만 새 단지가 생긴다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/geo/houses.py` | `find_road_address_in_name`: 이름 속 도로명 + 건물번호. 괄호 안을 먼저 본다 |
| `ai/src/oinkoink_ai/store/complex_store.py` | `RecruitUnitPlace`, `list_recruit_unit_places`: 가장 큰 차수의 모집단위를 종류와 상관없이 이름·시도·시군구로 읽는다 |
| `ai/src/oinkoink_ai/worker/complexes.py` | `update_sh_complexes`: 대상 모집단위를 `list_recruit_unit_places`로 읽고, 못 찾으면 이름 속 주소로 단지(`from_name`) |
| `ai/src/oinkoink_ai/geo/README.md` | SH 단지 설명에 이름 속 도로명주소 한 줄 |
| `ai/tests/geo/test_houses.py` | 이름 10개 → 주소 또는 None |
| `ai/tests/worker/test_complexes.py` | 이름 주소로 단지가 되는 시험 1개 더함. 기존 SH 시험 2개는 `list_recruit_unit_places`를 쓰게 고침 |
| `ai/tests/store/test_complex_store_db.py` | `list_recruit_unit_places` DB 시험(제주 표본의 주택 묶음 모집단위) |

## 3. 코드

- **왜 지도가 없었나**: SH 단지 찾기(507)는 모집단위를 `find_floor_plan_target`으로 읽었다. 이 함수는 평면도 찾기용이라 `unit_kind = 'COMPLEX'`만 읽는다. 도전숙·강북 신혼부부는 모집단위가 모두 `HOUSE_GROUP`이라 찾아 볼 모집단위가 0개였다. 그다음 길인 주택목록 건물(506)도 `houses_json`이 비어 아무것도 만들지 않았다.
- **모집단위 읽기를 따로 둔 이유**: `find_floor_plan_target`을 바꾸면 평면도 찾기도 주택 묶음 이름으로 SH주택정보를 검색한다. 평면도 쪽은 그대로 두려고 단지 찾기용 `list_recruit_unit_places`를 새로 두었다. 차수 고르는 규칙(그 버전의 가장 큰 차수)은 같다.
- **순서**: 모집단위마다 SH주택정보 검색을 먼저 하고(지금 규칙 그대로), 못 찾을 때만 이름 속 주소를 본다. SH주택정보에서 찾던 단지 공고(행복주택 2차 등)는 결과가 바뀌지 않는다.
- **이름 속 주소**(`find_road_address_in_name`): 도로명(「…로」, 「…로 N길」, 「…길」, 「…로17길」) + 건물번호(「70」, 「15-18」)만 쓴다. 앞은 이름 시작·공백·괄호, 뒤는 공백·쉼표·괄호·끝이어야 한다. 「구로구」처럼 「로」 뒤에 숫자가 없는 말은 걸리지 않는다. 지번(「가양동 1457-1」, 「(개봉동 199-4)」)은 쓰지 않는다. 지번은 이름 속 숫자와 헷갈리기 쉽고 이번 두 공고에 필요 없다.
- **단지 이름·주소**: 단지 이름은 모집단위 이름 그대로다(784 단지 연결이 이름으로 맞춘다). 주소는 「시도 시군구 도로명 건물번호」이고 시도·시군구가 비면 있는 것만 붙인다. 같은 주소는 한 단지다(지금 규칙).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest -q tests/geo/test_houses.py tests/worker/test_complexes.py`(구현 전) | 새 함수가 없어 수집 오류 2개(실패 확인) |
| `uv run pytest -q tests/geo/test_houses.py tests/worker/test_complexes.py`(구현 후) | 33 passed |
| `TEST_DATABASE_URL=… uv run pytest -q -m db tests/store/test_complex_store_db.py`(로컬 `postgres:18.6`) | 8 passed |
| `TEST_DATABASE_URL=… uv run pytest -q`(DB 시험 포함 전체) | 2846 passed |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 서버 읽기 전용 대조: 새 `find_road_address_in_name`·`list_recruit_unit_places`와 SH주택정보 검색을 현재 SH 공고 4건에 돌림(저장 안 함) | 아래 표 |
| 서버 도로명주소 검색(저장 안 함): 아래 4개 주소 | 4곳 모두 `LOCATED` |

| 공고 버전 | 결과 |
| --- | --- |
| `NV-SH428-1` 행복주택 2차 | 단지 행이 있어 건너뜀(`existing`). 바뀌지 않는다 |
| `NV-SH-311962-1` 구로 도전숙 | 모집단위 1, 이름 주소 1 → 「서울특별시 구로구 경인로 70」 |
| `NV-SH-311965-1` 강북 신혼부부 | 모집단위 3, 이름 주소 3 → 「서울특별시 강북구 인수봉로 72길 15-18」·「삼양로 123길 40-8」·「삼양로 123길 40-12」 |
| `NV-SH-312339-1` 희망하우징 | 모집단위 4, 모두 `unmatched`. 단지 0곳(그대로) |

- 생략·실행 불가 항목과 이유: 배포 뒤 단지 채우기(`fill-complexes --agency SH --ids NV-SH-311962-1 NV-SH-311965-1`)와 화면 지도 확인은 머지·배포 뒤에 한다. 서버 DB 쓰기라 실행 전에 확인을 받는다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `31a7250a`에서 시작했다. 작업 중 812가 머지돼 `origin/develop`이 `c9a8125f`로 바뀌었다. 812는 `extract/bundles.py`·`validate/notice_data.py`만 바꿔 이 브랜치와 겹치는 파일이 없다. 커밋 뒤 rebase하고 테스트를 다시 돈다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「배포 뒤 두 공고 단지를 채워 공고 상세 지도가 나온다」. 머지·배포 뒤 확인 받고 실행한다.
- 남은 작업·위험
  - 희망하우징(`NV-SH-312339-1`)은 여전히 지도가 없다. 이름에 주소가 없고 SH주택정보에도 없어서, 공고문 소재지를 읽는 방법이 따로 필요하다.
  - 단지 행이 이미 있는 SH 공고는 못 찾은 모집단위를 다시 보지 않는다(행복주택 2차의 「두산위브더 프레스티지 (개봉동 199-4)」 등 4곳). 지금 규칙 그대로다.
  - 앞으로 SH 공고에서 모집단위 이름에 다른 건물의 도로명이 섞여 있으면(예: 「○○로 12 인근 △△」) 그 주소로 단지가 생긴다. 지금 서버 SH 공고에는 그런 이름이 없다.
