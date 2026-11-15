# S15P31A303-814 — SH·GH 모집단위를 단지에 잇기 (814 후속)

## 1. 머리말

- 티켓: [S15P31A303-814](https://ssafy.atlassian.net/browse/S15P31A303-814)
- 브랜치: `fix/S15P31A303-814-sh-unit-links`
- 계획서: [S15P31A303-814-sh-unit-links.md](../../plan/ai/S15P31A303-814-sh-unit-links.md)
- 한 줄 요약: 단지 연결(784)이 SH·GH 공고도 받아 모집단위를 단지에 잇는다. SH는 주택 묶음 모집단위도 잇는다. 주택형 연결과 평면도 키는 LH만이다. 배치도 SH 단지를 저장한 뒤 연결을 만든다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/store/complex_links.py` | `_find_lh_version` → `_find_linkable_version`(LH·SH·GH, 기관을 함께 돌려줌). `save_complex_links`는 SH·GH면 모집단위 연결만 만든다. `_build_unit_links`에 `any_kind`(SH 주택 묶음). `save_floor_plan_keys`는 LH만 |
| `ai/src/oinkoink_ai/worker/batch.py` | `_save_complexes`: SH 단지를 저장했으면(`found["buildings"]`) 연결을 부른다 |
| `ai/src/oinkoink_ai/worker/__main__.py` | `link-complexes` docstring·도움말에 SH·GH(`--ids`) |
| `ai/tests/store/test_complex_links.py` | SH(주택 묶음 1개 → 연결 1, 주택형·평면도 키 그대로), GH(단지형 2개 연결) DB 시험 |
| `ai/tests/worker/test_batch.py` | SH 단지를 넣으면 연결 함수가 불린다 |

## 3. 코드

- **왜**: 주택 상세는 모집단위 → 단지 연결 표의 단지 순번으로 지도를 그린다. `save_complex_links`가 LH만 받아 공개 SH·GH 공고는 연결이 모두 0개였다. 단지가 여럿인 공고(강북 신혼부부 3곳, SH 행복주택 2차 25곳, GH 경기행복주택 추가모집 24곳)는 주택 상세 지도가 없었다.
- **SH·GH는 모집단위만**: 주택형 연결은 LH 공급 주택형(`notice_complex_house_type`)과 맞추는데, SH·GH는 그 행이 없다. 평면도 키(799)도 공급 주택형 기준이다. 그대로 돌리면 평면도 키를 「못 맞춤」으로 지울 수 있어서, SH·GH는 `_update_changed_keys`·주택형 연결·평면도 키를 부르지 않는다. `save_floor_plan_keys`도 LH가 아니면 None이다.
- **SH만 종류 무관**: SH 수요자맞춤형은 모집단위가 주택 묶음이고, 814 앞 작업이 단지 이름을 모집단위 이름 그대로 넣었다. GH 모집단위는 모두 단지형이라 LH와 같이 `COMPLEX`만 잇는다.
- **배치**: 지금까지는 기관 단지(`notice.complexes`, LH·GH)가 있을 때만 연결을 불렀다. SH 단지(507·814)를 저장한 경우를 더했다. 매입임대 주택목록 건물(506)은 이름이 모집단위와 달라 부르지 않는다(LH 경로의 주택형 키 고치기가 건물 단지에 돌지 않게).
- 이름 맞추기 규칙(`find_complex_index`)은 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 새 시험 먼저(`pytest tests/store/test_complex_links.py tests/worker/test_batch.py`, 로컬 DB) | 새 시험 3개 실패 확인 |
| 같은 명령(구현 후) | 100 passed |
| `TEST_DATABASE_URL=… uv run pytest -q`(DB 시험 포함 전체) | 2860 passed |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 서버 읽기 전용: 새 `complex_links.py`를 컨테이너에 표준 입력으로 넘겨 `save_complex_links(apply=False)`, 읽기 전용 연결 | 아래 표. 저장한 것 없음 |

| 공고 | 이어짐 | 못 맞춤 | 주택형·평면도 |
| --- | --- | --- | --- |
| `NV-SH-311962-1` 구로 도전숙 | 1(전체 이름) | 0 | 0 |
| `NV-SH-311965-1` 강북 신혼부부 | 3(전체 이름, 해피하우스 세 곳이 각자 자기 단지) | 0 | 0 |
| `NV-SH428-1` SH 행복주택 2차 | 25(전체 이름 24, 지명 1: 「푸르내(서울리츠1호)」 → 강일푸르내) | 6(SH주택정보에서 못 찾아 단지 행이 없는 모집단위) | 0 |
| `NV-GH-839-1` 경기행복주택 추가모집 | 28(전체 이름 26, 블록 코드 1, 지명 1) | 1(「안양 관양 화성 진안2」) | 0 |
| `NV-GH-843-1` 안성공도 참아름 | 4(단지 하나) | 0 | 0 |
| `NV-GH-845-2` 탑석센트럴자이 | 1(단지 하나) | 0 | 0 |
| `NV-GH-850-1` 다산메트로3단지 | 2(전체 이름) | 0 | 0 |

- SH 행복주택 2차 25개 연결은 이름을 하나씩 보았고 잘못 이어진 것은 없었다.
- 생략·실행 불가 항목과 이유: `--apply`와 화면 지도 확인은 머지·배포 뒤에 한다(서버 DB 쓰기, 실행 전 확인).
- 최신 기준 브랜치 반영 여부: `origin/develop` `171c03d6`에서 시작했다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「서버 SH·GH 공고를 미리 보기로 세고, 확인 뒤 `--apply`해 강북 주택 상세에 지도가 나온다」의 `--apply`·화면 확인. 머지·배포 뒤에 한다.
- 남은 작업·위험
  - GH 839 「광교 원천 다산 지금A5」(두 단지 이름이 붙은 모집단위)는 블록 코드로 다산지금A5에 이어진다. 이름 규칙을 바꾸지 않는 범위라 그대로 둔다.
  - SH 행복주택 2차의 못 맞춘 6개는 단지 행이 없어서다(SH주택정보 검색 실패 4곳 등). 이번 범위 밖이다.
  - 새 규칙에서 못 맞추게 된 옛 연결 행은 지우지 않는다(784 그대로). SH·GH는 지금 연결이 0개라 해당 없다.
