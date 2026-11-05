# S15P31A303-198 — [FE][NTC] NTC-05·06 주택 탭·주택 상세(임대조건·보증금 전환) (02)

## 티켓·완료 기준

- 티켓: [S15P31A303-198](https://ssafy.atlassian.net/browse/S15P31A303-198)
- 브랜치: `feat/S15P31A303-198-housing-tab` (-343 브랜치 위에서 분리. 앞 티켓 머지 후 develop으로 rebase)
- 완료 기준(Jira, 11/02 수정):
  - [ ] 주택 탭에 내 신청 유형에 배정된 주택 목록과 없음 안내가 보인다
  - [ ] 주택을 누르면 주택 상세로 이동하고 주택형별 임대 조건이 보인다
  - [ ] 금액·면적이 공고 원문과 원 단위까지 같음(목 데이터 기준)
  - [ ] 매입: 보증금 300만 원 증액 → 월 15,000원 감소(목 계산 결과)
  - [ ] 전환 기준이 없는 주택형에 계산기가 없음
- 크기: 큼(SP 5). 새 화면(주택 상세)과 새 라우트가 생긴다.

## 왜 필요한가

공고 상세 '주택' 탭이 비어 있다. Figma 확정 화면에서 임대조건 표와 보증금 전환은 단지(모집단위)별 '주택 상세'에 있어서, 주택 탭 목록과 주택 상세를 함께 만든다(11/02 결정).

## Figma 기준 (`06 최종 Wireframes`)

| 화면 | 프레임 |
| --- | --- |
| 공고 상세 · 주택 (목록 보기) | `385:167` |
| 공고 상세 · 신청 가능한 주택 없음 | `391:450` |
| 주택 상세 · 다산역 행복주택 (전체 내용) | `396:285` |
| 주택 상세 · 보증금 최대로 옮김 (26A) | `435:553` |
| 주택 상세 · 44B 선택 (전환 조건 없음) | `435:687` |
| (제외) 주택 지도 보기 `390:198`, 평면도 보기 `435:511` | — |

## 화면 규칙

- **주택 탭**: "내가 신청할 수 있는 주택 n곳 / 전체 m곳 중 {내 유형} 기준". 카드 = 대표 사진 자리(집 아이콘) · 단지 이름 · 주소 · 보증금 범위 · 월 임대료 범위 · 전용면적 범위 · 총 호수. 금액을 아직 모르면 "주택형·신청 조건에 따라 달라요 / 주택 상세에서 확인". 0곳이면 "현재 선택한 신청 유형에 배정된 주택이 없어요."
- **목록/지도 전환은 만들지 않는다**(지도 1차 제외). 목록만 보여 준다.
- **주택 상세**: 단지 이름 · 주소 · 공고명 링크(공고 상세로) → 주택형별 임대 조건 카드(주택형 · 전용면적 ㎡ · 약 평 · 모집호수 "내 유형 n호 / 전체 m호" · 보증금 · 월 임대료). 값 상태: 값 있음 / 공고 미기재("공고문에 금액이 없어요. 공급기관에 확인해 주세요.") / 해당 없음 / 추후 개별 안내 / 미확인. 평면도 칸은 만들지 않는다.
- **보증금 전환 카드**: 주택형 칩. 전환 기준이 없는 주택형(44B)도 고를 수 있고(Figma `435:687`), 고르면 보증금·월 임대료 자리에 "공고 미기재", 빈 슬라이더 줄, "공급기관에 확인해 주세요"만 보인다(11/02 구현 중 Figma 확인 후 변경). 보증금 큰 숫자 + 슬라이더(최소~최대, 기본값 표시, 100만 원 단위) → 월 임대료와 "100만 원 올리면 월 n원 줄어요". 아래에 전환율·단위·적용 시점 원문과 "44B는 공고문에 전환 조건이 없어요". 계산은 목 데이터의 전환율로 FE에서 한다(실제 계산은 BE -250, 연동 -345). 한도를 넘는 값은 슬라이더 끝점에서 멈춘다.
- **공급 정보 카드**: 공급유형 · 최대 거주기간 · 입주 예정 · 전체 모집호수. **위치 지도는 만들지 않는다.**
- **공고문 근거 줄**: "n쪽 · 공급 대상 및 임대 조건" → 원문 화면(`/documents/[documentId]`, 쪽 이동).

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/types.ts`: `HousingUnitSummary`(주택 탭 카드), `HousingUnitDetail`(주택형 목록·전환 기준·공급 정보·근거), `HouseTypeCondition`(값 상태 포함), `DepositConversion`(최소·최대·기본·단위·전환율·문구). BE 계약(-316) 전 임시 모양.
- `frontend/src/features/announcementDetail/mocks.ts`: Figma 예시(경기 행복주택 단지 3곳, 다산역 26A·36A·44B, 44B 공고 미기재·전환 조건 없음)와 0곳 시나리오. 매입 300만 원 → 15,000원 확인용 전환율(연 6%).
- `frontend/src/features/announcementDetail/labels.ts`: 금액(만 원)·범위·면적(㎡·약 평)·값 상태 문구, 전환 계산(`calculateConvertedRent`).
- `frontend/src/features/announcementDetail/api.ts`·`hooks/`: `listHousingUnits(noticeId, applicantType)`, `getHousingUnit(noticeId, unitId)` 목. 모집호수 기준 유형은 화면 이동 파라미터(`applicantType`)로 넘긴다. TODO(-328·-345).
- `frontend/src/features/announcementDetail/components/housing/`(새 폴더): `HousingTab`, `HousingUnitCard`, `HouseTypeCard`, `DepositConversionCard`, `DepositSlider`, `SupplyInfoCard`.
- `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`(새 파일)
- `frontend/src/app/announcements/[id]/houses/[unitId].tsx`(새 라우트): 주택 상세. 기존 `app/announcements/[id].tsx`와 같이 쓸 수 있는지 구현 때 확인하고, 안 되면 `[id]/index.tsx`로 옮긴다.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: '주택' 탭에 연결(보는 신청 유형 기준).
- 결과 문서: `docs/result/frontend/S15P31A303-198-housing-tab.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`.
- Android 에뮬레이터(mock) → 주택 탭 목록 3곳, 0곳 시나리오에서 없음 안내.
- 주택 상세 → 26A·36A·44B 카드, 44B "공고 미기재"와 안내 문구. 금액·면적이 목 데이터 원문 값과 같다.
- 보증금 전환 → 26A에서 300만 원 올리면 월 임대료가 15,000원 줄어든다. 최소·최대에서 멈춘다. 44B를 고르면 계산 없이 "공고 미기재"와 확인 안내만 보인다.
- 공고문 근거 줄 → 원문 화면이 열린다.

## 하지 않을 것

- 지도 보기·위치 지도·평면도(1차 제외, 11/02 결정)
- 보증금 '직접 입력' 숫자 입력(슬라이더만. 열린 질문)
- 호별형(매입 주택목록)·전세임대 한도 카드 화면 — Figma에 없음
- 실제 API 연동(-328·-345), BE 계산 규칙(절사·한도 예외 5종)은 연동 때

## 열린 질문

1. **목 데이터 공고**: 지금 공고 상세 목은 제주 청년 매입임대(호별형)인데, Figma 주택 화면은 경기 행복주택(단지형)이다. 주택 탭·상세 목은 Figma 예시(단지형)로 만들고, 공고 요약과 어긋나는 것은 개발용 목이라 감수하려 한다.
2. **보증금 '직접 입력'**: Figma에 "직접 입력 ›"이 있다. 이번에 숫자 입력까지 넣을지, 슬라이더만 둘지.

→ 11/02 결정: 1은 Figma 예시(단지형) 목으로, 2는 슬라이더만 둔다(추천안대로).
