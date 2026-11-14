# S15P31A303-785 — 단지·사진·평면도 연결을 저장된 키로 바꾸기

## 티켓·완료 기준

- 티켓: [S15P31A303-785](https://ssafy.atlassian.net/browse/S15P31A303-785)
- 브랜치: `feat/S15P31A303-785-complex-links-api`
- 완료 기준(티켓 원문):
  - [ ] A15·A17·A28·A30(필요하면 찜)이 저장된 단지 키·주택형 키로 연결된 값을 내리고, API 명세를 고친다
  - [ ] FE가 키로 단지 사진·단지별 일정·평면도를 붙이고, 키가 없는 공고(SH·GH·매입)는 지금 동작을 유지한다
  - [ ] 동탄처럼 다단지 공고에서 다른 단지 사진·평면도가 섞이지 않는 것을 확인한다
  - [ ] BE·FE 테스트, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

- 모집단위 ↔ 기관 단지를 세 곳이 따로 맞춘다. 순서가 서로 달라, 같은 공고에서 찜 카드는 단지가 이어지는데 주택 상세는 끊기는 일이 생긴다.
  - BE `ComplexMatchRule`(찜 F1): 전체 이름 → 지명 → 단지 하나 → 블록 코드
  - FE `findComplexForUnit`(주택 탭 지도 핀·주택 상세 위치): 블록 번호 → 지명 → 단지 하나. 전체 이름 단계가 없다
  - FE `listUnitFloorPlans`(평면도): 지명 포함 + 이름 숫자
- 단지 사진은 단지가 하나인 공고에만 보인다(`NoticeComplexService.findPhoto`). 783 전에는 사진이 어느 단지 것인지 몰랐기 때문이다.
- 784로 서버에 연결이 저장됐다(11/14).
  - 모집단위 → 단지: 128행
  - 배정·임대조건 → 단지·주택형 키: 775행
  - LH 단지 이미지 문서에 기관 단지명 174장(`payload_json.complex_name`, 783)
- 11/14 서버(읽기 전용): LH 현재 공고의 단지 이미지·평면도 문서 중 단지명이 있는 240건은 모두 같은 공고 버전의 기관 단지명과 글자까지 같다. 단지가 둘 이상인 공고 버전은 25개다.
  - 구현 중 다시 세어 보니 평면도만 보면 LH 167장 중 단지명이 있는 것은 43장(42장이 글자까지 같음)이다. 동탄(958) 평면도 49장은 단지명이 없어, 평면도 단지 순번으로는 블록을 가르지 못한다(수집 쪽 일, 787).
- 이 값을 BE가 내려주고 FE는 받은 대로 붙인다. 연결이 없을 때만 지금 이름 규칙으로 돌아간다.

## 범위 나누기(추천)

이번 785는 **단지 키**만 하고, **주택형 키**는 새 티켓으로 나누기를 권한다.

| 묶음 | 내용 | 이번에 |
| --- | --- | --- |
| 단지 키 | A15 모집단위 → A28 단지, A28 단지별 사진, A30 평면도 → 단지, 찜(F1) 단지 | 한다 |
| 주택형 키 | A15 `houseTypes`·A17 행·A30 평면도의 주택형을 키로 맞추기 | 새 티켓 |

- 주택형 키를 화면까지 쓰려면 평면도 문서에도 키가 있어야 한다. 그러려면 AI가 평면도 문서의 주택형 키를 저장해야 하고(AI 적재 변경), FE 주택형 탭(779·793)도 다시 짜야 한다.
- 발표(11/18)가 가까워, 화면을 크게 흔드는 주택형 쪽은 따로 둔다.
- 「단지별 일정」(783 `schedule_json`)은 지금 화면이 쓰지 않는다. 이번에는 A28에 내리지 않고, 화면을 만들 때 같이 내린다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 단지를 가리키는 값 | A28 목록 순번 `complexIndex`(0부터, `notice_complex.complex_order`) | A28은 이미 이 순서로 내리고, FE 지도는 이 순번(`LocatedComplex.index`)으로 단지를 고른다. 새 id 꼴을 만들지 않는다 |
| A15 | 모집단위에 `complexIndex`를 더한다. 연결이 없으면 null | 784 `recruitment_unit_complex_link` |
| A28 | 단지마다 `complexIndex`를 더한다. 사진은 단지명이 같은 이미지에서 고른다(여러 단지 공고도) | 783 이미지 문서 `complex_name`이 기관 단지명과 같은 글자다 |
| A30 | 평면도에 `complexIndex`를 더한다. 평면도 `complexName`이 단지명과 **글자까지 같을 때만** 채운다 | 이름을 추측하지 않는다. 다르면 null이고 FE가 지금처럼 거른다 |
| 찜(F1) | 연결이 있으면 그 단지, 없으면 지금 `ComplexMatchRule` | 찜 카드와 주택 상세가 같은 단지를 보이게 한다 |
| FE | `findComplexForUnit`·`listUnitFloorPlans`가 `complexIndex`가 있으면 그것을 먼저 쓴다. 없으면 지금 이름 규칙 | SH·GH·매입과 못 맞춘 모집단위(11개)는 지금 그대로 |
| 이름 규칙 삭제 | 지우지 않는다. 키가 없을 때 쓰는 대비로 남긴다 | 티켓 「키가 없는 공고는 지금 동작 유지」. LH만 키가 있다 |

## 할 일 — 파일 단위

- BE
  - `notice/detail/infrastructure/Jdbc*QueryRepository`: A15 모집단위 조회에 `recruitment_unit_complex_link` → `notice_complex.complex_order`를 붙인다. A28 단지 조회에 `complex_order`, 단지 이미지 조회에 `complex_name`
  - `NoticeComplexService`: 단지마다 사진을 고른다(단지명이 같은 이미지만 → `ComplexPhotoRule`). 단지가 하나면 지금처럼 그 공고 이미지 전부에서 고른다
  - `RecruitUnitsResponse.Unit`·`NoticeComplexesResponse.Complex`·`NoticeFloorPlansResponse` 항목에 `complexIndex`
  - `NoticeFileService`(A30): 평면도 `complexName`이 단지명과 같으면 `complexIndex`
  - `HouseLikeService`: 연결이 있으면 그 단지를 쓰고, 없으면 `ComplexMatchRule`
  - 테스트: 서비스·저장소 테스트(연결 있음·없음, 단지 둘에 사진 각각, 평면도 단지명 같음·다름)
- FE
  - `types.ts`: `RecruitUnit.complexIndex`, `NoticeComplex.complexIndex`, `FloorPlanItem.complexIndex`(모두 선택)
  - `complexMap.ts` `findComplexForUnit(complexes, unit)`: `complexIndex`가 있으면 그 단지. 부르는 곳(`housingTabList.ts`·`HousingTab.tsx`·`HousingDetailScreen.tsx`·찜)
  - `floorPlans.ts`·`photoSlides.ts`: 모집단위 단지의 `complexIndex`와 같은 평면도를 먼저 고른다
  - 테스트: `complexMap.test.ts`·`floorPlans`·`photoSlides`·`housingTabList`
- 문서: `docs/api/notice-analysis-api.md` A15·A28·A30·F1 칸과 이력

## 검증 — 단계 → 확인 방법

- BE: `backend/`에서 `./gradlew test checkstyleMain checkstyleTest`
- FE: `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx jest`
- 서버 데이터(읽기 전용): 동탄(958)·평택안성(61206)·과천(20960)에서 모집단위 → 단지·사진·평면도가 연결대로 나오는지 BE 조회를 SQL로 재현해 본다
- 화면: 배포 뒤 oinkoink.kr에서 동탄 블록 두세 곳의 주택 상세 위치·사진·평면도가 그 블록 것인지, SH 공고 하나가 지금과 같은지 본다

## 하지 않을 것

- 주택형 키로 탭·찜 시트·평면도 주택형 맞추기(새 티켓)
- 단지별 일정 화면
- SH·GH·매입 공고의 단지 연결(784가 LH만 잇는다)
- 찜 키(`natural_key`+주택형) 바꾸기

## 열린 질문

- 범위: 단지 키만 하고 주택형 키는 [S15P31A303-799](https://ssafy.atlassian.net/browse/S15P31A303-799)로 나눴다(11/14 재현님 확인. 둘 다 할 일이다).
- 머지 시점: 연결이 없으면 지금 동작이라 화면이 나빠지지는 않는다. 다만 시연 공고(동탄)의 위치·사진·평면도가 바뀐다(맞는 쪽으로). 발표 전에 머지할지, 발표 뒤로 미룰지
