# S15P31A303-799 — 주택형 탭·찜 시트·평면도를 저장된 주택형 키로 맞추기

## 1. 머리말

- 티켓: [S15P31A303-799](https://ssafy.atlassian.net/browse/S15P31A303-799)
- 브랜치: `feat/S15P31A303-799-house-type-keys`
- 계획서: [S15P31A303-799-house-type-keys.md](../../plan/backend/S15P31A303-799-house-type-keys.md)
- 한 줄 요약: AI가 저장한 주택형 키를 A15·A17·A30으로 내리고, 찜 카드(F1)·주택형 탭·찜 시트·평면도가 표기가 달라도 같은 주택형끼리 잇는다.
  - 784 키 규칙이 범위 표기(「44A-S~44R-S」)를 「44A」로 자르던 것을 고쳤다.
  - 평면도 문서에도 키를 저장한다(`payload_json.house_type_key`).

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| AI `store/complex_links.py` | 범위·`-S` 꼬리를 키에 남김, 공급 키가 지금 규칙과 다르면 고쳐 씀, 평면도 키 채우기(`save_complex_links`·새 `save_floor_plan_keys`) |
| AI `worker/floor_plans.py` | 평면도를 더하거나 고친 뒤 `save_floor_plan_keys` |
| AI `worker/__main__.py` `run_link_complexes` | 로그에 고친 공급 키 수·평면도 키 수 |
| BE `notice/detail/domain/HouseTypeKeyRule.java`(새) | 키 비교: `/`·`,` 조각이 한쪽에 모두 들면 같다 |
| BE `NoticeQueryRepository`·`JdbcNoticeQueryRepository` | `findAllocationHouseTypeKeys`, `findRentHouseTypeKeys` |
| BE `NoticeDetailService` | A15 `houseTypeKeys`, A17 `houseTypeKey`(행의 모집단위, 공고 단위 행은 요청 모집단위 단지의 키) |
| BE `notice/document/…` `NoticeEvidenceQueryRepository`·`JdbcNoticeEvidenceQueryRepository`·`NoticeFileService` | A30 `houseTypeKey` |
| BE 응답 `RecruitUnitsResponse`·`RentConditionsResponse`·`NoticeFloorPlansResponse`, `*Examples` | 키 칸 |
| BE `HouseLikeService.toLike` | F1 금액: 글자 → 키 → 주택형 없는 행 |
| FE `noticeDetail/types.ts` | `houseTypeKeys?`·`houseTypeKey?`(선택 칸) |
| FE `floorPlans.ts` | `isSameHouseTypeKey`, `listPlansByHouseType`·`listUnitFloorPlans`·`sortFloorPlansByRows`가 키를 같이 본다 |
| FE `housingTypes.ts` | `listRowsForHouseType`·`listHouseTypeGroups`·`findLikeHouseType`·`listGroupFloorPlans`가 키를 같이 본다. 탭에 `houseTypeKey` |
| FE `photoSlides.ts`, `HousingDetailScreen.tsx`, `HousingTab.tsx`, `houseLike/likeEntry.ts`·`useHouseLikes.ts`·`HouseLikeButton.tsx` | A15 `houseTypeKeys`·A17 키를 넘긴다 |
| `docs/api/notice-analysis-api.md` | A15·A17·A30·F1 칸, 11/14 이력 |
| 테스트 | AI `test_complex_links.py`·`test_floor_plans.py`, BE `HouseTypeKeyRuleTest`·`NoticeDetailServiceTest`·`HouseLikeIntegrationTest` 등, FE `housingTypes`·`floorPlans`·`likeEntry` |

## 3. 코드

- **키 규칙(AI)**
  - 784는 「44A-S~44R-S(복층)」을 `44A`로 잘라, 일반형 「44A」와 같은 키가 됐다. 동탄 A4-1에서 복층형과 일반형 금액이 섞였다.
  - `~` 범위는 양 끝 키를 `~`로 잇고, 꼬리 `-S`도 남긴다. `~` 앞뒤와 꼬리 `-` 앞 공백은 붙인다(「23A-S~ 23C-S」, 「38A-S~38F -S」).
  - 범위는 키가 같을 때만 잇는다. 면적·정수로 한 타입에 붙이지 않는다.
  - 서버에서 범위 표기는 동탄 공급 주택형 5개뿐이다.
- **이미 저장된 키**: `link-complexes`가 공급 키를 비었을 때만이 아니라 지금 규칙과 다르면 고쳐 쓴다(`_update_changed_keys`). 세기만 할 때도 고칠 수를 센다.
- **평면도 키(AI)**
  - 저장 자리는 `notice_document.payload_json.house_type_key`다. 783 `complex_name`과 같은 자리라 DDL이 없다.
  - 배정과 같은 `find_house_type_keys`로 맞춘다. 단지명이 기관 단지명과 같으면 그 단지만, 모르면 모든 단지에서 찾는다.
  - 단지를 모를 때 가장 강한 규칙으로 맞은 키가 하나일 때만 쓴다. 처음에는 「키가 모두 같을 때만」이었는데, 동탄처럼 단지명 없는 평면도는 다른 블록의 정수 맞추기(「16AS」 → 「16A」)가 끼어 49장 중 많은 수가 비었다. 바꾼 뒤 49장 모두 맞는 키를 얻었다.
  - 배치는 단지 연결을 저장한 뒤에 평면도를 더한다. 그래서 `update_notice_floor_plans`가 평면도를 더하거나 고친 뒤 따로 키를 채운다. 실패해도 평면도는 그대로다.
- **BE**
  - 배정 키: 한 배정 행이 여러 단지에 이어져 키가 다르면 뺀다(SQL `having count(distinct …) = 1`). A15는 같은 주택형 배정끼리 키가 다르면 그 주택형을 뺀다.
  - 배정이 없는 공고는 A15 `houseTypes`가 임대조건 행 주택형이라 그 행 키를 쓴다.
  - 임대조건 키: 공고 단위 행은 그 주택형이 있는 단지마다 이어져 있다. 행의 모집단위(공고 단위 행이면 요청 모집단위)가 이어진 단지의 키를 쓰고, 모르면 이은 키가 모두 같을 때만 쓴다.
  - 키 비교는 domain 규칙 `HouseTypeKeyRule` 하나에 두고 F1이 쓴다. FE `isSameHouseTypeKey`와 같은 규칙이다.
- **FE**
  - 탭(배정 기준): 묶음 키 → 키 → 앞 숫자 규칙. 배정에 키가 있으면 앞 숫자 규칙을 쓰지 않는다(11/14 재현님 확인). 맞는 행이 없는 배정이 하나라도 있으면 지금처럼 행 기준 탭으로 돌아간다.
  - 행 기준 탭의 찜 주택형: 묶음 키 → 키가 같은 A15 주택형.
  - 찜 시트: 탭과 같은 `listRowsForHouseType`에 키를 넘긴다.
  - 평면도: 묶음 키 → 키 → 주택형 없는 평면도. 행 순서 정렬도 이름이 안 맞으면 키가 같은 행 자리에 둔다.
  - 키가 없는 공고(SH·GH·매입)와 옛 응답은 칸이 비어 지금 규칙 그대로다.
- **가독성**
  - BE 키 고르기는 `NoticeDetailService`의 작은 static 메서드 넷(`allocationHouseTypeKeys`·`rentHouseTypeKeys`·`onlySingleKeys`·`findRentKey`)이다. 서비스가 이미 길어 별도 조립 클래스도 생각했지만, A15·A17 두 곳만 쓰고 저장소 결과를 그대로 받아 이 파일에 두었다.
  - FE는 함수마다 키 인자를 기본값 있는 마지막 인자로 더했다. 부르는 곳을 바꾸지 않아도 지금 규칙이고, 키를 넘기는 곳만 새 규칙이다.
  - 남은 한계: `filterFloorPlansByHouseTypes`(카드 대표 이미지용)는 지금 부르는 곳이 없어 키를 더하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 main `.venv`로 `pytest`(로컬 PostgreSQL `TEST_DATABASE_URL`, `-m db` 포함) | 2820 passed |
| `ruff check .`, `ruff format --check .` | 통과 |
| `backend/`에서 `./gradlew test checkstyleMain checkstyleTest` | 1707 tests, 실패 0. checkstyle은 import 순서 하나를 고친 뒤 통과 |
| `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check` | 통과(`floorPlans.ts` prettier 한 번 고침) |
| `npx jest` | 100 suites, 1090 tests 통과 |
| 서버 미리 보기(읽기 전용, 고친 `complex_links.py`를 컨테이너에 얹어 `save_complex_links(apply=False)`) | 아래 |

서버 미리 보기(11/14, DB 쓰기 없음). LH 현재 공고 69건.

- 고쳐 쓸 공급 키: 5행(동탄 범위 표기)
- 평면도 163장 중 키를 얻는 것 132장, 못 맞춘 것 31장. 동탄(958) 49장은 모두 맞는 키를 얻는다(「23A-S~23C-S형(청년)」 → `23A-S~23C-S`, 「16AS형」 → `16AS`).

새 규칙으로 배정 주택형마다 지금 규칙과 비교했다(키 있는 배정 148개, 없는 배정 22개).

| 대상 | 같음 | 새로 이어짐 | 다른 것으로 바뀜 | 잃음 | 둘 다 없음 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 찜 카드 금액 행(BE) | 109 | 18 | 3 | 0 | 40 |
| 주택형 탭 행(FE) | 100 | — | 0 | 3 | 67 |
| 평면도(FE) | 89 | 12 | 0 | 0 | 69 |

- 찜 카드 「새로 이어짐」 18개: 동탄 「16AS (주거약자)」·「41C(복층)」·「21AH/21AL」·「23A-S~23C-S」·「44A-S~44R-S (복층)」, 1045 「25A」 ↔ 「25A 25B」 등
- 찜 카드 「바뀜」 3개: 동탄 A53 「21A/A-1 (주거약자)」 등이 주택형 없는 행 금액 → 그 주택형 행 금액
- 탭 「잃음」 3개는 지금 규칙이 앞 숫자만으로 **잘못** 이은 것이다. 동탄 A4-1 「26A」 → 「26A-1 (주거약자)」, 「41A/41B (복층)」 → 「41C」, 963 B10-2 「26B (주거약자)」 → 「26A」. 이 모집단위는 행 기준 탭으로 바뀐다.
- 평면도 「새로 이어짐」 12개: 정관7단지 「24」 → 「24A」, 철원갈말 「16A」 → 「16(수급자,고령자)」, 양산·창원·의령 「26」 → 「26형 고령자(주거약자용)」 등
- 생략·실행 불가 항목과 이유
  - 화면 확인(완료 기준 4)은 머지·배포와 서버 `link-complexes --apply` 뒤에 한다. 로그인은 재현님이 한다.
  - 경기행복주택(N-GH-839) 「17 ↔ 17A1」은 키가 없어 이번에 바뀌지 않는다(11/14 재현님 확인). 화면에서 지금 동작 그대로인지 본다.
- 최신 기준 브랜치 반영 여부
  - `origin/develop` `108192ed`에서 땄다.
  - 11/14 지금 `origin/develop`은 `0e24ae3a`이고, 800·801 두 건이 더 있다. 이번 변경과 겹치는 파일은 없다. push 전에 다시 맞춘다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「동탄·평택안성·경기행복주택에서 탭·금액·평면도가 맞는지 화면으로 확인한다」: 배포 뒤에 한다.
  - 「리뷰와 develop Merge」
  - 「이미 저장한 문서 채우기」: 코드는 됐고, 머지·배포 뒤 서버에서 `link-complexes --apply`를 한 번 돌려야 한다(LLM 호출 없음, 재현님 확인 후).
- 남은 작업
  - 배포 뒤 `link-complexes --apply` → 동탄 A4-1·A53, 963, 평택안성, N-GH-839 화면 확인
  - 동탄 평면도 블록 가르기는 787이다. 키가 같은 「16A」가 여러 블록에 있으면 지금처럼 섞일 수 있다.
- 위험
  - 동탄 A4-1·963 B10-2는 주택형 탭이 배정 기준에서 행 기준으로 바뀐다. 시연 화면이 바뀐다(맞는 쪽으로).
  - 배포 순서: BE를 배포하고 `link-complexes --apply`를 돌리기 전에는 범위 표기 연결 키가 옛 값(`44A`)이다.
    - 탭은 묶음 키가 같은 행이 먼저 맞아(「44A」 ↔ 「44A」, 「44A-S~44R-S (복층)」 ↔ 「44A-S~44R-S」) 그대로다.
    - 찜 카드 「44A-S~44R-S (복층)」은 글자가 같은 행이 없어 키 `44A`로 고르므로, 그 사이에는 일반형 「44A」 행이 섞여 금액 범위로 보일 수 있다(지금은 금액 없음).
    - 평면도는 키가 아직 없어 지금 그대로다.
    - 배포 직후 `--apply`를 돌리면 된다.
  - 새 BE를 옛 FE가 받아도 칸이 더해질 뿐이라 깨지지 않는다.
