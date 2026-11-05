# S15P31A303-198 — [FE][NTC] NTC-05·06 주택 탭·주택 상세(임대조건·보증금 전환) (02)

## 1. 머리말

- 티켓: [S15P31A303-198](https://ssafy.atlassian.net/browse/S15P31A303-198)
- 브랜치: `feat/S15P31A303-198-housing-tab` (-343 브랜치 56560be 위에서 분리)
- 계획서: [S15P31A303-198 계획](../../plan/frontend/S15P31A303-198-housing-tab.md)
- 한 줄 요약: 공고 상세의 '주택' 탭(Figma `385:167`·`391:450`)과 새 화면 '주택 상세'(`396:285`)를 목 데이터로 만들었다. 보는 신청 유형에 배정된 주택 목록, 주택형별 임대 조건, 보증금 전환 계산기, 공급 정보, 공고문 근거 줄이 보인다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | `RentValue`(값 상태 5가지), `HousingUnitSummary`, `HousingUnitList`, `HouseTypeCondition`, `DepositConversionRule`, `HousingUnitDetail` — BE 계약(-316) 전 임시 모양 |
| `frontend/src/features/announcementDetail/mocks.ts` | `findMockHousingUnits`(경기 행복주택 3곳, 대학생은 0곳), `findMockHousingUnitDetail`(다산역 26A·36A·44B, 44B 공고 미기재·전환 조건 없음, 수원은 미확인) |
| `frontend/src/features/announcementDetail/labels.ts` | `getApplicantTypeLabel`, `isApplicantType`, `formatManUnit`, `formatWon`, `formatWonRange`, `getAreaText`, `getRentValueText`, `getRentValueNote`, `calculateConvertedRent`, `getRentChangePerStep` |
| `frontend/src/features/announcementDetail/api.ts` | `listHousingUnits`, `getHousingUnit` — 목. TODO(-328·-345) |
| `frontend/src/features/announcementDetail/hooks/` | 새 파일: `useHousingUnits`, `useHousingUnit` |
| `frontend/src/features/announcementDetail/components/housing/` | 새 폴더: `HousingTab`, `HousingUnitCard`, `HouseTypeCard`, `DepositConversionCard`, `DepositSlider`, `SupplyInfoCard` |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 새 화면 |
| `frontend/src/app/announcements/[id]/houses/[unitId].tsx` | 새 라우트. 기존 `announcements/[id].tsx`와 같이 쓸 수 있어 옮기지 않았다 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | '주택' 탭 연결(보는 신청 유형 기준), 카드 → 주택 상세 이동 |
| `frontend/assets/icons/house.svg` | 새 아이콘(대표 사진 자리) |
| `frontend/src/theme/spacing.ts` | `sizes.housingImageWidth`·`housingImageHeight`·`housingIcon`·`housingHeroHeight`·`housingHeroIcon`·`sliderThumb`·`sliderTrack`·`sliderTouchHeight`·`sliderBaseTick` |

## 3. 코드

- **신청 유형 기준**: 주택 탭은 지금 보는 경로의 `applicantType`으로 목록을 불러온다. 유형을 바꾸면 다시 불러오고, 유형을 모르면 전체 기준. 주택 상세에는 유형을 화면 이동 파라미터로 넘겨 "청년 30호"·"내 신청 유형 청년 기준"에 쓴다. 잘못된 값이면 유형 없이 보여 준다.
- **값 상태**: 금액은 값 있음·해당 없음·공고 미기재·추후 개별 안내·미확인으로 나눠, 값이 없으면 상태 문구와 안내 줄을 보여 준다. 금액을 만들어 넣지 않는다.
- **보증금 전환**: 늘린 보증금 × 연 전환율 ÷ 12만큼 월 임대료를 줄이고 원 미만은 버린다(연 6%에서 300만 원 → 월 15,000원). 슬라이더는 100만 원 단위로 움직이고 최소·최대에서 멈춘다. 주택형별로 옮긴 값을 기억한다. 전환 조건이 없는 44B도 고를 수 있고(Figma `435:687`), 그때는 계산 없이 "공고 미기재"·"공급기관에 확인해 주세요"만 보인다 — 계획서의 "누를 수 없음"에서 Figma대로 바꿨고 계획서도 고쳤다. 실제 계산은 BE(-250), 연동은 -345.
- **슬라이더**: 새 라이브러리 없이 View 터치 응답 props(`onResponderGrant`·`onResponderMove`)로 만들었다. 끄는 동안 바깥 스크롤이 가로채지 않게 했다.
- **1차 제외**: 지도 보기·위치 지도·평면도·보증금 직접 입력(11/02 결정). 대표 사진은 아이콘 자리만 둔다.
- **목 데이터**: 공고 요약은 제주 매입임대지만 주택 목은 Figma 예시(경기 행복주택)다. 개발용 목이라 감수했다(계획서 열린 질문 1). 36A 전환 범위는 100만 원 단위에 맞게 2,880만~6,380만으로 잡았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| Android 에뮬레이터(Pixel_8, Expo Go) 주택 탭 · 우선공급 청년 | "내가 신청할 수 있는 주택 3곳 / 전체 4곳 중 청년 기준". 구리갈매·다산역 카드에 보증금·월 임대료 범위와 면적·호수, 수원광교는 "주택형·신청 조건에 따라 달라요 / 주택 상세에서 확인" |
| 같은 화면 · 우선공급 대학생으로 변경 | "주택 0곳 / 전체 4곳 중 대학생 기준", "현재 선택한 신청 유형에 배정된 주택이 없어요." |
| 다산역 → 주택 상세 | 이름·주소·공고명 링크, "내 신청 유형 청년 기준 · 공고일 2026.10.16", 26A 3,120만 원/12만 원·청년 30호/전체 40호, 36A 4,280만 원/16만 원, 44B 공고 미기재와 안내 문구. 공급 정보 4줄, "8쪽 · 공급 대상 및 임대 조건" 근거 줄 |
| 보증금 전환 26A | 기본 3,120만 원 → 월 12만 원. 슬라이더를 3,380만 원(+260만)으로 옮기면 월 10만 7,000원(−13,000원). "100만 원 올리면 월 5,000원 줄어요" |
| 보증금 전환 44B 선택 | 보증금·월 임대료 "공고 미기재", 빈 슬라이더 줄, "공급기관에 확인해 주세요", "44B는 공고문에 전환 조건이 없어요." |

- 생략·실행 불가 항목과 이유:
  - 정확히 +300만 원 지점은 에뮬레이터에서 끌어 맞추지 못했다. 같은 계산 함수로 3,420만 원 → 월 105,000원(−15,000원)이 나오는 것은 확인했고, 화면에서는 +260만 원 → −13,000원(100만 원당 5,000원)으로 같은 규칙이 맞는 것을 봤다.
  - 근거 줄 → 원문 화면 이동과 최소·최대 끝점 멈춤은 화면에서 눌러 보지 않았다. 이동은 공고 정보 탭과 같은 `/documents/[documentId]` 경로를 쓴다.
  - 실제 API 연동은 -328·-345.
- 최신 기준 브랜치 반영 여부: -344 → -343 위에 쌓은 브랜치다. 앞 티켓 머지 후 develop으로 rebase가 필요하다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(목 데이터 기준). 실제 데이터 확인은 -328·-345.
- 남은 작업·위험:
  - 주택 목록·상세 API 모양은 BE 계약(-316) 전 임시라 연동 때 바뀔 수 있다.
  - `frontend/src/theme/spacing.ts`는 공통 파일이라 크기 이름 추가를 리뷰에서 확인받아야 한다.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
