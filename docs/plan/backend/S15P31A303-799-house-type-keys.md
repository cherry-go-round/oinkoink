# S15P31A303-799 — 주택형 탭·찜 시트·평면도를 저장된 주택형 키로 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-799](https://ssafy.atlassian.net/browse/S15P31A303-799)
- 브랜치: `feat/S15P31A303-799-house-type-keys`
- 파트: AI·BE·FE. API 계약이 가운데라 계획서는 `backend`에 둔다.
- 완료 기준(티켓 원문):
  - [ ] AI가 평면도 문서의 주택형 키를 저장한다(저장 자리·이미 저장한 문서 채우기 포함, 계획서에서 확인)
  - [ ] A15 houseTypes·A17 행·A30 평면도에 주택형 키를 내리고 API 명세를 고친다
  - [ ] FE 주택형 탭·찜 시트·평면도가 키가 있으면 키로 맞추고, 없으면 지금 규칙을 쓴다(SH·GH·매입)
  - [ ] 동탄(958)·평택안성(61206)·경기행복주택(평택 고덕 17 ↔ 17A1)에서 탭·금액·평면도가 맞는지 화면으로 확인한다
    - 11/14 재현님 확인: 경기행복주택은 키가 없어 「지금 동작 그대로」인지 확인한다
  - [ ] AI·BE·FE 테스트, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

같은 주택형을 세 곳이 서로 다른 글자 규칙으로 맞춘다.

| 곳 | 지금 규칙 | 틀리는 예(11/14 서버) |
| --- | --- | --- |
| 찜 카드 금액(BE `HouseLikeService.toLike`) | 배정 주택형과 임대조건 주택형 **글자가 같아야** 함. 없으면 주택형 없는 행 | 동탄 「16AS (주거약자)」↔「16AS」, 「41C(복층)」↔「41C」, 「21AH/21AL」↔「21AH/AL」: 금액 없음. A53 「44A/A-1/ A-2/A-3」: 띄어쓰기 하나로 주택형 없는 행 금액 |
| 주택형 탭(FE `listRowsForHouseType`) | 묶음 키(괄호·공백 뺀 글자)가 같은 행 → 없으면 **앞 숫자만 같은 행** | 동탄 A4-1 「26A」 탭이 「26A-1(주거약자)」 금액, 「41A/41B」 탭이 「41C」 금액. 963 「26B」 탭이 「26A」 금액 |
| 평면도(FE `listPlansByHouseType`) | 묶음 키가 같은 평면도 | 「16A」↔「16(수급자,고령자)」, 「26형」↔「26형 고령자(주거약자용)」, 「24」↔「24A」: 평면도 없음 |

784가 배정·임대조건 행마다 LH 공급 주택형 키를 저장했다(`house_type_complex_link`). 이 키로 세 곳을 맞추면 표기가 달라도 같은 주택형끼리 이어진다.

### 11/14 전체 비교(읽기 전용, 키가 있는 LH 현재 공고 48건, 배정 주택형 156개)

지금 저장된 키로 바꿨을 때 고르는 행·평면도를 지금 규칙과 비교했다.

| 대상 | 같음 | 새로 이어짐 | 다른 것으로 바뀜 | 잃음 | 둘 다 없음 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 찜 카드 금액 행 | 94 | 14 | 4 | 0 | 44 |
| 주택형 탭 행 | 88 | — | 2 | 7 | 59 |
| 평면도 | 80 | 12 | 7 | 2 | 55 |

- 「잃음」은 대부분 지금 규칙이 앞 숫자만으로 **잘못** 이은 것이다(26A → 26A-1, 41A/41B → 41C, 26B → 26A). 나머지는 행 하나에 주택형이 여럿인 경우(「25A 25B」)로, 아래 조각 비교로 다시 이어진다.
- 「바뀜」 일부는 **지금 키가 틀려서**다. 784 키가 범위 표기를 잘라 「44A-S~44R-S(복층)」과 「44A」가 같은 키 「44A」가 된다. 둘은 다른 주택형이고 금액도 다르다. 이번에 키 규칙을 고친다(아래).

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 키 규칙 고치기(AI) | 「-S」 꼬리와 「~」 범위를 키에 남긴다. 「44A-S~44R-S」 → `44A-S~44R-S`, 「23A-S~ 23C-S」·「38A-S~38F -S」처럼 띄어 쓴 것도 붙여 같은 키 | 위 「바뀜」. 동탄 A4-1에서 복층형과 일반형이 섞인다 |
| 평면도 키 저장 자리 | `notice_document.payload_json.house_type_key`. 새 컬럼·표 없음 | 783 `complex_name`과 같은 자리. ai_worker는 이미 이 표를 고친다(`floor_plan_store`) |
| 평면도 키 만드는 법 | 배정과 같은 `find_house_type_keys`로 평면도 주택형을 그 단지(단지를 모르면 공고 모든 단지)의 공급 주택형에 맞춘다 | 배정 키와 같은 규칙이라야 서로 맞는다(충주 「31.32㎡」 → 전용면적으로 `45.26`) |
| 저장 시점 | `save_complex_links`(배치·재추출·`link-complexes`)가 연결을 저장할 때 같은 공고 버전 평면도 키도 채운다 | 한 곳에서 한다. 이미 저장한 문서는 머지 뒤 `link-complexes --apply` 한 번(LLM 호출 없음) |
| 공급 키 다시 쓰기 | `link-complexes`가 공급 주택형 키를 비었을 때만이 아니라 **새로 계산한 값과 다르면** 고쳐 쓴다 | 키 규칙을 고친 뒤 이미 저장된 키를 바꿔야 한다 |
| A15 | 모집단위에 `houseTypeKeys`(주택형 → 키, 키가 있는 것만)를 더한다. `houseTypes`는 그대로 | `houseTypes`는 찜 F2 경로 값이라 바꾸지 않는다 |
| A17 | 행마다 `houseTypeKey`(없으면 null). 공고 단위 행은 그 모집단위 단지의 연결 키 | 공고 단위 행은 단지마다 연결 행이 있다 |
| A30 | 평면도마다 `houseTypeKey`(없으면 null) | 위 저장값 |
| 키 비교 | 키를 `/`로 나눈 조각이 한쪽이 다른 쪽을 모두 포함하면 같다고 본다. 「25A」 ↔ 「25A/25B」 | 행 하나가 여러 주택형 금액인 공고가 있다 |
| 찜 카드(F1) | 글자가 같은 행 → **키가 같은 행** → 주택형 없는 행 | 지금 이어지는 카드는 그대로 두고, 못 잇던 카드만 채운다 |
| 주택형 탭(FE) | 묶음 키가 같은 행 → **키가 같은 행** → 앞 숫자 규칙은 **키가 없을 때만** | 키가 있으면 앞 숫자로 다른 주택형 금액을 붙이지 않는다. 맞는 행이 없으면 지금처럼 행 기준 탭 |
| 평면도(FE) | 묶음 키가 같은 평면도 → **키가 같은 평면도** → 주택형 없는 평면도 | 지금 맞는 평면도는 그대로 |
| 키가 없는 공고 | SH·GH·매입은 지금 규칙 그대로 | LH 공급정보 API에만 공급 주택형이 있다 |

## 할 일 — 파일 단위

- AI
  - `ai/src/oinkoink_ai/store/complex_links.py`
    - `_list_house_type_pieces`·`_build_piece_key`: 「~」 앞뒤·「-」 앞 공백을 붙이고, 「-S」 꼬리·「~」 범위를 키에 남긴다
    - `_update_missing_keys` → 키가 다르면 고쳐 쓰기(이름도 맞게 바꾼다)
    - 평면도 문서 키 채우기: 같은 공고 버전의 평면도(`source_category_label='평면도'`)마다 `find_house_type_keys` → `payload_json.house_type_key`. 맞추지 못하면 키를 지운다
    - `ComplexLinkSummary`에 평면도 키 수
  - `ai/src/oinkoink_ai/worker/__main__.py` `run_link_complexes`: 로그에 평면도 키 수
  - `ai/tests/store/test_complex_links.py`: 범위 표기 키, 키 고쳐 쓰기, 평면도 키(단지명 있음·없음·못 맞춤)
- BE
  - `notice/detail/infrastructure/JdbcNoticeQueryRepository`: 배정 조회에 연결 키(`supply_allocation_id`), 임대조건 조회에 연결 키(그 모집단위 단지, 공고 단위 행은 단지 연결이 하나면 그것)
  - `NoticeDetailService`·`RecruitUnitsResponse.Unit`: `houseTypeKeys`
  - A17 응답 행(`RentConditionsResponse` 등): `houseTypeKey`
  - `notice/document/…` `JdbcNoticeEvidenceQueryRepository`·`NoticeFileService`·`NoticeFloorPlansResponse`: `houseTypeKey`
  - 키 비교 규칙: domain에 작은 규칙 하나(`HouseTypeKeyRule.matches`)
  - `HouseLikeService.toLike`: 글자 → 키 → 주택형 없는 행
  - 테스트: 조회 SQL(Testcontainers 쓰는 기존 테스트에 칸 추가), `HouseTypeKeyRuleTest`, `HouseLikeServiceTest`
- FE
  - `noticeDetail/types.ts`: `RecruitUnit.houseTypeKeys?`, `RentConditionRow.houseTypeKey?`, `FloorPlanItem.houseTypeKey?`(선택 칸, 옛 응답 대비)
  - `floorPlans.ts`: `isSameHouseTypeKey`, `listPlansByHouseType`·`filterFloorPlansByHouseTypes`·`sortFloorPlansByRows`가 키를 같이 본다
  - `housingTypes.ts`: `listRowsForHouseType`·`findLikeHouseType`·`listGroupFloorPlans`가 키를 같이 본다(위 순서)
  - 부르는 곳(`HousingDetailScreen.tsx`, `housingTabList.ts` 등): A15 `houseTypeKeys`를 넘긴다
  - 테스트: `floorPlans.test.ts`·`housingTypes.test.ts`에 동탄·평택안성·963 사례
- 문서
  - `docs/api/notice-analysis-api.md`: A15·A17·A30·F1 칸, 11/14 이력
  - 결과 문서 `docs/result/backend/S15P31A303-799-house-type-keys.md`

## 검증 — 단계 → 확인 방법

- AI 키·평면도 → `ai/`에서 main `.venv`로 `pytest tests/store/test_complex_links.py`, 전체 `pytest`, `ruff check`·`ruff format --check`
- 서버 미리 보기 → `link-complexes`(세기만, 읽기 전용)로 바뀌는 키 수·평면도 키 수. 위 비교 스크립트를 고친 키 규칙으로 다시 돌려 「바뀜」 「잃음」이 무엇인지 하나씩 본다
- BE → `./gradlew test`, `checkstyleMain checkstyleTest`
- FE → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx jest`
- 머지·배포 뒤 → `link-complexes --apply`(재현님 확인 후) → 동탄 A4-1·A53, 평택안성, 963을 화면(로그인은 재현님)이나 서버 조회로 확인: 탭 금액·찜 카드 금액·평면도

## 하지 않을 것

- 동탄처럼 평면도에 단지명이 없는 공고의 블록 가르기(787). 키가 같은 「16A」가 여러 블록에 있으면 지금처럼 섞일 수 있다
- GH·SH·매입 주택형 키. 공급 주택형 원천이 없다
- 단지별 일정 화면(785에서 미룬 것)
- 찜 F2·F3 경로(`{houseType}`)·저장된 찜 바꾸기
- 784 연결 표 구조 바꾸기(DDL 없음)

## 열린 질문

없음. 11/14 재현님 확인:

1. 경기행복주택(N-GH-839) 「17 ↔ 17A1」은 이번에 고치지 않는다. GH 공고는 LH 공급 주택형이 없어 키가 없다(배정 45행 모두 키 없음). 완료 기준 4의 GH 항목은 「지금 동작 그대로」를 확인한다
2. 주택형 탭은 키가 있으면 앞 숫자 규칙을 쓰지 않는다. 배포 뒤 동탄 A4-1 「26A」·「41A/41B」 탭과 963 「26B」 탭을 직접 본다
3. 발표(11/18) 전에 머지한다. 11/16까지 배포와 동탄 화면 확인을 마치지 못하면 발표 뒤로 미룬다
