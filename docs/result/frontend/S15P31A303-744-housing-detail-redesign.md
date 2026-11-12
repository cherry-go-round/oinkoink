# S15P31A303-744 — [FE][NTC] 주택 상세를 새 확정 시안으로 바꾸기 (주택형 탭·금액 상자·보증금 전환 막대·공급 정보)

## 1. 머리말

- 티켓: [S15P31A303-744](https://ssafy.atlassian.net/browse/S15P31A303-744)
- 브랜치: `feat/S15P31A303-744-housing-detail-redesign`
- 계획서: [S15P31A303-744-housing-detail-redesign.md](../../plan/frontend/S15P31A303-744-housing-detail-redesign.md)
- 한 줄 요약: 주택 상세를 「헤더 → 주택형 탭 + 금액 상자·평면도 → 공급 정보 → 위치」로 바꿨다. 주택형 하나를 고르면 금액·보증금 전환·평면도가 같이 바뀌고, 보증금 전환 막대는 칸을 넘을 때 진동한다(`expo-haptics`).

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 화면 순서·상단 바(`variant="page"`)·주택형 탭 상태·탭 전환 페이드. 대표 이미지·공고 제목 링크·「내 신청 유형 기준」 줄·접기 줄·따로 있던 평면도 칸·전환 카드 삭제 |
| `frontend/src/features/announcementDetail/housingTypes.ts`(새 파일)·`housingTypes.test.ts` | A17 행을 주택형 탭으로 묶기(순서·내 조건 행 고르기), 탭별 보증금 전환·평면도 고르기 |
| `frontend/src/features/announcementDetail/components/housing/HousingDetailHeader.tsx`(새 파일) | 이름 · 지역 · 요약 알약 |
| `frontend/src/features/announcementDetail/components/housing/HouseTypeTabs.tsx`(새 파일) | 밑줄 주택형 탭. 밑줄 0.2초 이동, 화면 밖 탭이면 넘기기 |
| `frontend/src/features/announcementDetail/components/housing/RentAmountBox.tsx`(새 파일) | 금액 상자: 호수 → 보증금 \| 월 임대료 → 보증금 전환 막대 → 공고문에서 보기 |
| `frontend/src/features/announcementDetail/components/housing/DepositSlider.tsx` | 최소·「기본」·최대 글자, 회색 빈 막대(기준 없음), 손잡이 그림자, 칸을 넘을 때 진동 |
| `frontend/src/features/announcementDetail/components/housing/FloorPlanSection.tsx` | 가로 목록 → 평면도 상자(220, 상자 안 넘기기 + 「1 / n」). 출처·원문 보기 줄 삭제. 크게 보기는 지금 것 그대로 |
| `frontend/src/features/announcementDetail/components/housing/SupplyInfoCard.tsx` | 카드 → 섹션(제목 18, 이름 14 Regular · 값 14 Medium 오른쪽) |
| `frontend/src/features/announcementDetail/components/housing/DepositConversionCard.tsx`·`HouseTypeCard.tsx` | 삭제(금액 상자로 합침) |
| `frontend/src/features/announcementDetail/floorPlans.ts` | `listPlansByHouseType`·`getHouseTypeGroupKey`를 내보낸다(탭별 평면도) |
| `frontend/src/features/announcementDetail/labels.ts`·`labels.test.ts` | 쓰지 않게 된 전환 이율·변화 문장·제한 안내·적용 대상 문구 함수와 테스트 삭제. 면적 문구(`getAreaText`)는 -748에서 쓰려고 남겼다 |
| `frontend/src/theme/colors.ts`·`spacing.ts` | `sliderThumbShadow`, `rentAmountDividerHeight`·`floorPlanBoxHeight` 추가, 쓰지 않게 된 `housingHeroHeight`·`housingHeroIcon`·`floorPlanCardWidth`·`floorPlanImageHeight` 삭제 |
| `frontend/package.json`·`package-lock.json` | `expo-haptics ~57.0.3` 추가(잠금 파일은 이 패키지 항목만) |

## 3. 코드

- **주택형 탭 묶기:** 주택형 키(`getHouseTypeGroupKey`)가 같은 행은 한 탭이다(「16A형」·「16A(대학생,청년)」). 탭 순서는 모집단위 주택형(A15) 순서, 거기 없는 주택형은 A17 순서로 뒤에 둔다. 같은 주택형에 행이 여럿이면 내 조건(TRUE) → 판정 없음 → 첫 행 순으로 하나를 보인다. 주택형이 없는 행은 행 이름(「공통」·「주택 n」)으로 묶는다(결정 2).
- **금액 상자·막대:** 보증금 전환(A18)이 계산 가능하면 막대가 「기본」에서 시작하고, 끄는 동안 위 보증금·월 임대료가 그 단계 값으로 바뀐다. 다른 주택형을 고르면 상자를 새로 그려 「기본」으로 돌아간다. 전환 기준을 늦게 받아도 「기본」에서 시작하도록, 고르기 전에는 단계 번호를 비워 둔다. 계산할 수 없으면 회색 빈 막대와 상태 문구(없으면 「전환 기준을 확인하지 못했어요. 공고문에서 확인해 주세요.」)를 둔다.
- **진동(결정 1):** 막대가 다른 칸으로 옮겨질 때만 `Haptics.selectionAsync()`. 진동 모듈이 없는 앱(새 빌드 전)·웹에서는 실패를 삼킨다(`expo-haptics`가 `requireOptionalNativeModule`이라 불러오기만으로는 죽지 않는다).
- **막대 폭:** 기준 없는 회색 막대에서 기준 있는 막대로 바뀔 때 같은 요소를 재사용해 웹에서 폭(onLayout)을 다시 재지 않는 문제가 있어, 막대 틀을 늘 같은 요소로 두었다.
- **탭 전환 페이드:** 금액 상자·평면도를 감싼 묶음의 투명도를 0 → 1(0.15초)로 바꾼다. 안쪽 상자만 주택형 키로 새로 그린다(묶음을 새로 그리면 애니메이션이 끊긴다).
- **보증금 전환과 행:** A18은 주택형마다 첫 행으로 부르므로(-345 결정 2), 같은 주택형에 행이 여러 개이고 내 조건 행이 첫 행이 아니면 막대 단계는 첫 행 기준이다. 실서버 세 공고에는 이 경우가 없었다.
- **위치·주변 시설(결정 3):** 칸을 맨 아래로 옮기기만 했다. 모양은 -746.
- **근거 링크:** 「공고문에서 보기」는 임대 조건 근거(A8 `RENT_CONDITION`)만 연다. 전환 규칙 근거 링크는 확정 메모 「뺀 것」에 따라 뺐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | 추적 중인 파일 오류 없음(로컬 오류는 추적하지 않는 중복 파일과 자동 생성 경로 타입 `/notifications`에서만) |
| `npx eslint --no-cache src/features/announcementDetail src/theme` | 성공(경고 0) |
| `npx prettier --check src` | 성공 |
| `npx jest` | 87개 묶음, 962개 통과(주택형 묶기 8건 추가, 지운 문구 함수 테스트 정리) |
| 웹 mock(375×812) 다산역 26A · Figma A 좌표 대조 | 제목 15, 이름 64, 지역 100, 알약 138, 「주택형별 임대 조건」 192, 탭 230, 호수 303, 보증금 339·359, 보증금 전환 420, 「기본」 486, 공고문에서 보기 518, 평면도 상자 가운데 675, 공급 정보 816·854 — Figma와 1px 안 |
| 웹 mock 탭 전환 | 36A: 전체 50호, 4,280만 원 / 16만 원, 전환 2,880만~6,380만. 44B: 공고 미기재·안내 줄·회색 빈 막대 + 「공고 미기재 · 공급기관에 확인해 주세요.」. 밑줄이 고른 탭(36A, x 74·폭 36)으로 옮겨감 |
| 웹 mock 막대 끌기 | 36A 막대를 오른쪽으로 끌면 5,880만 원 / 8만 원으로 바뀜. 다른 탭에 갔다 오면 4,280만 원 / 16만 원(기본) |
| 웹 mock 콘솔 | 새로 불러온 뒤 탭 전환에서 오류 없음(경고는 웹의 `useNativeDriver` 안내뿐) |

- 생략·실행 불가 항목과 이유:
  - 실서버(화성 동탄 A4-1블록, 여수 미평): 배포 전이라 볼 수 없다. 머지·배포 뒤 Figma B와 대조한다.
  - 안드로이드 폰(진동·막대 끌기·스크롤 중 막대): `expo-haptics`가 들어간 새 개발용 앱·APK가 있어야 해서 확인하지 못했다(결정 1: 새 빌드 후 확인).
  - 탭 전환 페이드·밑줄 이동의 움직임 자체는 미리보기 창이 숨겨진 동안 프레임이 멈춰 눈으로 끝까지 보지 못했다. 끝난 상태(밑줄 위치, 투명도 1, 새 탭 금액)는 DOM으로 확인했다.
  - mock에 평면도 이미지가 없어 상자 안 넘기기·「1 / n」·크게 보기는 화면에서 보지 못했다(평면도 있는 구리갈매는 별도 확인 필요).
- 최신 기준 브랜치 반영 여부: `origin/develop`(b1084875)에서 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 동작 ③의 진동: 새 빌드 전이라 실제 진동은 확인하지 못했다.
  - 실서버·안드로이드 폰 대조: 배포·새 빌드 뒤.
- 남은 작업·위험
  - `expo-haptics`(네이티브 모듈)로 `runtimeVersion: fingerprint`가 바뀐다. 이미 깔린 앱에는 이후 EAS Update가 가지 않으므로 개발용 앱·preview APK를 새로 빌드해 다시 깔아야 한다(사용자 확인).
  - 면적 단위(-748), 크게 보기 전체 화면(-745), 위치 다듬기(-746), 건물 미정 공고(-747)는 그 티켓에서 한다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
