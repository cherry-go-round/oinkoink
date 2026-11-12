# S15P31A303-708 — [FE][NTC] 필터 칩별 바텀시트와 내려서 닫기 만들기

## 티켓·완료 기준

- 티켓: [S15P31A303-708](https://ssafy.atlassian.net/browse/S15P31A303-708)
- 브랜치: `feat/S15P31A303-708-filter-chip-sheets` (`origin/develop` 0aea453에서 분리, 705 머지 포함)
- 완료 기준:
  - [ ] 「신청대상」「공급유형」「공급주체」 칩 → 그 항목만 담은 바텀시트(`SheetModal`, 열기 250ms·닫기 200ms). 「필터」 칩 → 지금처럼 전체 필터. 지역 칩 → 관심 지역 선택
  - [ ] 시트 맨 위 드래그 핸들(36×4, 모서리 2, `#D5D9E0`, 위에서 8). 끌면 따라 내려오고, 시트 높이 30% 넘게 내리거나 빠르게 튕기면 닫힘, 아니면 제자리. 뒤 어둡게(최대 45%)도 내린 만큼 옅어짐. `react-native-gesture-handler`(새 의존성 없음)
  - [ ] 바깥을 누르거나 내려서 닫으면 바꾼 값은 버린다. 「공고 n건 보기」로만 적용, 고를 때마다 건수를 다시 세고 세는 동안 이전 숫자 유지. 「초기화」는 시트 안 선택만 지운다
  - [ ] 항목 이름 옆 「중복 선택 가능」. 칩 값은 BE 필터 값과 같게(신청대상 6, 공급유형 8, 공급주체 3)
  - [ ] 전체 필터: 조회기간 없음, 닫기 Lucide X, 칩은 외곽선 없는 모양
  - [ ] 안드로이드 뒤로 가기로 시트가 닫힌다
  - [ ] Figma 02-1·02-2와 웹 mock을 나란히 캡처해 결과 문서에 남긴다

크기: 보통~큼. 칩 시트 새 컴포넌트, 공용 `SheetModal`에 끌어서 닫기, 목록 화면 시트 상태. 공고 목록 11/12 새 버전 6개 중 4번.

## 왜 필요한가

- 지금은 어떤 칩을 눌러도 전체 필터 화면이 열려, 「신청대상」만 바꾸려 해도 전체 화면을 거친다. 11/12 시안(`2059:775`)은 누른 칩의 항목만 담은 바텀시트다.

## 할 일 — 파일 단위

- `frontend/src/components/SheetModal.tsx`(공용): 선택 prop `isDraggable`
  - 켜면 시트 맨 위에 드래그 핸들 띠(높이 28, 가운데 36×4 막대 `#D5D9E0`, 위에서 8)를 그리고, 이 띠를 끄는 `Gesture.Pan`(gesture-handler, `runOnJS`로 RN `Animated` 값을 움직임)을 단다
  - 아래로만 따라 내려오고, 손을 떼면 시트 높이(onLayout) 30% 넘게 내렸거나 아래 속도가 빠르면 닫힘(기존 닫기 애니메이션 → `onClose`), 아니면 스프링으로 제자리
  - 뒤 막 투명도 = 열림 정도 × (1 − 내린 거리 / 시트 높이)
  - 켰을 때 뒤 막은 Figma 값(`#0F1729` 45%), 끈 시트(지금 13곳)는 그대로 둔다
  - Android Modal 안에서 제스처가 받히도록 `GestureHandlerRootView`로 감싼다
- `frontend/src/features/announcements/components/FilterGroupSheet.tsx`(새): 칩별 시트
  - 제목(Body/16 Bold) + 「중복 선택 가능」(Caption/12) + 오른쪽 Lucide X(24) / 칩(높이 32, 외곽선 없음, 선택 남색) / 「초기화」(104)·「공고 n건 보기」(나머지) 56
  - 시트 위 여백 28·옆 20·아래 16 + 안전 영역, 사이 24, 위 모서리 20
  - 열 때 지금 필터로 시작하는 임시 선택. 「초기화」는 이 항목 선택만 비움. 적용은 「공고 n건 보기」만
- `frontend/src/features/announcements/components/FilterChoiceChips.tsx`(새): 전체 필터와 칩 시트가 같이 쓰는 선택 칩(지금 `FilterSheet` 안의 `ChoiceChips`를 옮김), 외곽선 없는 모양
- `frontend/src/features/announcements/components/FilterSheet.tsx`: 칩을 `FilterChoiceChips`로, 항목 설명 「여러 개 선택」 → 「중복 선택 가능」. 조회기간·닫기 X는 지금도 맞음
- `frontend/src/features/announcements/components/FilterChips.tsx`: `onFilterPress` 하나 → 칩 종류를 넘기는 `onChipPress(kind)`(`all`·`region`·`applicant`·`supply`·`agency`)
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 열린 시트 상태를 「전체 / 항목 하나 / 없음」으로, 지역 칩은 관심 지역 시트
- `frontend/src/features/announcements/hooks/useNoticeCount.ts`: 다시 세는 동안 이전 숫자를 유지(`placeholderData: keepPreviousData`). 전체 필터도 같이 좋아짐
- `frontend/src/features/announcements/filters.ts` + 테스트: 항목 하나만 비우는 함수, 항목별 제목·라벨 표

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test -- --ci`
- 웹 mock(`frontend-web-mock`, 375×812) → 칩 세 개가 각 시트를 열고 「필터」는 전체, 지역 칩은 관심 지역. 고를 때 건수가 바뀌고 세는 동안 숫자 유지, 바깥 누름으로 닫으면 반영 안 됨, 「공고 n건 보기」로 반영, 「초기화」가 이 항목만 비움
- 끌어서 닫기 → 웹에서 마우스로 핸들을 끌어 30% 미만은 복귀, 넘으면 닫힘. Android 실기기·에뮬레이터 확인은 미리 보기가 연결된 폰을 건드리는 문제가 있어(-711) 에뮬레이터만 연결된 것을 확인한 뒤 시도하고, 못 하면 결과 문서에 적는다
- Figma 02-1·02-2와 웹 mock 캡처를 나란히 사용자에게 전달하고 차이를 결과 문서에 적는다

## 하지 않을 것

- 모션 다듬기(칩 눌림 0.96배·색 크로스페이드 등, 710)
- 다른 시트(13곳)에 끌어서 닫기 넣기
- 「내 판정」 항목(Figma 보류·숨김)

## 열린 질문

1. **끌 수 있는 곳.** 핸들 띠(맨 위 28)만 끌 수 있게 하는 안을 추천해요. 시트 전체를 끌게 하면 칩을 누르려다 시트가 움직이기 쉬워요. 티켓의 「핸들·시트 위쪽」에 맞춰, 띠 높이를 제목 줄까지 넓히는 것도 가능해요.
2. **뒤 어둡게 색.** Figma 값(#0F1729 45%)은 끌어서 닫는 시트에만 쓰고, 다른 시트(지금 검정 32%)는 그대로 두는 안을 추천해요. 앱 전체 시트를 맞추려면 따로 정해야 해요.
