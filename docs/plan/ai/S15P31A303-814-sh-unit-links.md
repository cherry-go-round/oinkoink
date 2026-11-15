# S15P31A303-814 — SH·GH 모집단위를 단지에 잇기 (814 후속)

## 티켓·완료 기준

- 티켓: [S15P31A303-814](https://ssafy.atlassian.net/browse/S15P31A303-814)
- 브랜치: `fix/S15P31A303-814-sh-unit-links`
- 앞 작업: `fix/S15P31A303-814-sh-name-address`(머지됨, [계획서](S15P31A303-814-sh-name-address.md))
- 이 브랜치로 채우는 완료 기준: 「배포 뒤 두 공고 단지를 채워(확인 후) 공고 상세 지도가 나온다」의 강북 신혼부부
  - [ ] SH·GH 공고의 모집단위가 이름으로 단지에 이어진다. SH는 주택 묶음도 잇는다(테스트)
  - [ ] SH·GH 공고에서는 주택형 연결·평면도 키를 건드리지 않는다(테스트)
  - [ ] 배치가 SH·GH 단지를 저장한 뒤 연결을 만든다(테스트)
  - [ ] 서버 SH·GH 공고를 미리 보기로 세고, 확인 뒤 `--apply`해 강북 주택 상세에 지도가 나온다

## 왜 필요한가

앞 작업으로 도전숙(단지 1곳)·강북 신혼부부(단지 3곳)에 단지 행을 넣었다. 도전숙 주택 상세에는 지도가 나오지만 강북은 나오지 않는다.

- 주택 상세는 모집단위 → 단지 연결 표(`recruitment_unit_complex_link`, 784)의 단지 순번으로 지도를 그린다. 연결이 없으면 단지가 하나인 공고만 지도가 나온다.
- 연결은 `save_complex_links`가 만든다. 이 함수는 LH 공고만 본다(`_find_lh_version`이 LH가 아니면 None). 모집단위도 `COMPLEX` 종류만 잇는다. 그래서 `link-complexes --ids NV-SH-311962-1,NV-SH-311965-1` 미리 보기가 「공고 0/2」였다.
- 배치는 기관 단지가 있을 때(`notice.complexes`, LH·GH)만 연결을 부르고, GH는 함수 안에서 None으로 끝난다. SH 단지(507·814)를 저장한 뒤에는 부르지도 않는다.
- 같은 이유로 공개 SH·GH 공고의 연결이 모두 0개다. 단지가 여럿인 공고는 주택 상세 지도가 없다: 강북 신혼부부(단지 3), SH 행복주택 2차(`NV-SH428-1`, 단지 25), GH 경기행복주택 추가모집(`NV-GH-839-1`, 단지 24). GH 나머지 3건은 단지가 하나다.
- GH 839 모집단위 29개를 지금 이름 규칙(`find_complex_index`)으로 로컬에서 맞춰 보면 28개가 이어진다(전체 이름 25, 지명 1, 블록 코드 1, 못 맞춤 1). 못 맞춘 것은 두 단지 이름이 붙은 「안양 관양 화성 진안2」, 블록 코드로 이어진 것은 「광교 원천 다산 지금A5」 → 다산지금A5다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/store/complex_links.py`
  - `_find_lh_version`을 SH·GH도 받게 한다(이름은 `_find_linkable_version`으로 바꾸고 기관을 함께 돌려준다).
  - `save_complex_links`: SH·GH면 모집단위 연결만 만든다. 주택형 키 고치기(`_update_changed_keys`)·주택형 연결·평면도 키는 건너뛴다. SH·GH는 공급 주택형 행이 없고, 평면도 키(799)는 LH 공급 주택형 기준이다.
  - `_build_unit_links`: SH면 모집단위 종류와 상관없이 잇는다(주택 묶음 포함). LH는 지금처럼 `COMPLEX`만이다. 잇는 규칙(`find_complex_index`)은 그대로다. 814 단지 이름이 모집단위 이름 그대로라 전체 이름으로 맞는다.
  - `save_floor_plan_keys`는 LH만 그대로 둔다.
- `ai/src/oinkoink_ai/worker/batch.py`: 단지 저장 뒤 연결을 `notice.complexes`(LH·GH)가 있을 때만이 아니라 SH 단지를 새로 저장했을 때(`found["buildings"]`)도 부른다.
- `ai/src/oinkoink_ai/worker/__main__.py`: `link-complexes` 도움말·docstring에 「`--ids`로 SH·GH 공고도」를 적는다. 기본 대상(LH 현재 버전 전부)은 그대로다.
- 시험
  - `ai/tests/store/test_complex_links.py`(DB): SH 공고에 주택 묶음 모집단위 3개·단지 3곳 → 연결 3행, 주택형 연결 0, 평면도 문서 그대로. GH 공고의 단지형 모집단위가 이어진다. 지금 LH 시험 두 개는 그대로 통과해야 한다.
  - `ai/tests/worker/` 배치 시험: SH 단지를 저장하면 연결 함수가 불린다.
- `ai/src/oinkoink_ai/store/README.md` 또는 모듈 docstring: 「대상은 LH 공고다」를 「LH(모집단위·주택형·평면도), SH·GH(모집단위만)」로 고친다.

## 검증 — 단계 → 확인 방법

- 시험 먼저 → 새 시험이 실패하는지 본다.
- 고친 뒤 → `uv run pytest -q`(로컬 DB 포함), `uv run ruff check .`, `uv run ruff format --check .`
- 서버 영향(읽기만) → 배포 뒤 공개 SH·GH 공고 7건(희망하우징 제외)에 `link-complexes --ids …`를 미리 보기로 돌려 모집단위별로 몇 개가 이어지는지 센다. 강북 3개가 자기 단지에, GH 839가 로컬 계산(28/29)대로 이어지는지 본다. LLM은 부르지 않는다(크레딧 0).
- 배포 뒤(서버 DB 쓰기, 실행 전 확인) → 같은 명령에 `--apply`. 강북 주택 상세 세 곳과 GH 839 주택 상세 몇 곳에 지도가 나오는지 화면에서 본다.

## 하지 않을 것

- SH·GH 주택형 연결·평면도 키
- 이름 맞추기 규칙(`find_complex_index`) 바꾸기
- 희망하우징(단지 행이 없다)

## 열린 질문

- 강북 외 공고(SH 행복주택 2차·GH 4건)도 같이 `--apply`할까요? (추천) 미리 보기에서 잘못 이어지는 것이 없으면 같이 한다. 미리 보기 결과를 보고 다시 묻는다.
- 「광교 원천 다산 지금A5」처럼 두 단지 이름이 붙은 모집단위가 한 단지에 이어지는 것은 그대로 둔다. 이름 규칙을 바꾸지 않는 범위라서다.
