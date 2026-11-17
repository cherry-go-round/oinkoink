# S15P31A303-766 — 공고 상세 주택 탭을 목록·지도로 다시 짜기

## 티켓·완료 기준

- 티켓: [S15P31A303-766](https://ssafy.atlassian.net/browse/S15P31A303-766)
- 브랜치: `feat/S15P31A303-766-housing-tab-map-list`
- 디자인: [Figma 확정 섹션](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2271-19668) (Dev Mode 주석 ⓪~⑧이 모션 원본), [작업 기록](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2236-4289)
- 완료 기준:
  - [ ] 「모집 주택 N」 + 「목록 | 지도」 세그먼트. 기본은 목록
  - [ ] 목록: 내 유형 모집이 있는 주택을 모집 구분별로 위에, 없는 주택은 맨 아래 「청년 유형으로는 신청할 수 없는 주택 N」 한 줄로 접고 눌러서 펼침(하트 없음). 신청 유형을 모르면 접는 줄 없이 전체
  - [ ] 주택 카드: 사진·주소 빼기, 공고 목록 카드와 같은 틀. 이름 / 보증금·월 임대료 / 전용면적·호수
  - [ ] 지도: 주택 핀만(주택 상세와 같은 남색 물방울). 고른 핀만 크게 + 이름표, 내 유형 모집이 없는 주택 핀은 흐리게. 핀을 누르면 아래 카드가 바뀌고, 카드를 누르면 주택 상세. 흐린 핀 카드에는 「청년 유형으로는 신청할 수 없어요」
  - [ ] 목록·지도 맨 아래 「주택 이상형 월드컵」 띠(🏆 토스페이스)
  - [ ] Figma 주석 ⓪~⑧ 모션(애니메이션 줄이기면 페이드만)
  - [ ] 관련 테스트 추가·수정, frontend 검사 통과, 웹 목 화면(8083)에서 확인

## 왜 필요한가

지금 주택 탭은 단지 지도·출퇴근·생활시설과 신청 유형 주택 목록이 한 화면에 쌓여 길고, 지도에서 주택을 눌러도 주택 상세로 갈 수 없다. 또 내 유형 주택만 보여서 공고에 어떤 주택이 있는지 알 수 없다. 확정안은 「목록 | 지도」로 나누고, 공고의 주택을 모두 보이되 내 유형 모집이 없는 주택은 아래로 접는다.

## 할 일 — 파일 단위

데이터(API는 그대로)

- `screens/NoticeDetailScreen.tsx`: A15를 신청 구분 없이(전체) 한 번 더 부른다(`useRecruitUnits(noticeId, null)`). 둘 다 오면 주택 탭에 넘긴다. 신청 구분을 모르면 전체 하나만.
- `housingTabList.ts`(새) + `housingTabList.test.ts`: 전체·내 유형 목록을 합쳐 「위(모집 있음, 모집 구분별 묶음)」와 「접힘(모집 없음)」으로 나누고, 각 주택의 A28 단지 좌표를 `findComplexForUnit`으로 붙여 지도 핀 목록을 만든다. 저장한 주택 맨 위·고른 지역 맨 위(-327) 정렬은 지금 규칙 유지. 순수 함수라 단위 테스트로 확인.

화면

- `components/housing/HousingTab.tsx`: 머리 「모집 주택 N」(숫자만 색) → 세그먼트 → 목록 또는 지도 → 월드컵 띠로 다시 짠다. 지금의 「내가 신청할 수 있는 주택 N곳 · 전체 N곳 중 청년 기준」 머리와 단지 위치·생활시설 칸(`ComplexLocationSection`)은 주택 탭에서 뺀다.
- `components/housing/HousingViewSwitch.tsx`(새): 「목록 | 지도」 세그먼트(Figma `1776:556` 모양, 높이 48·모서리 12, 고른 칸 흰 바탕 + `colors.border` 선). 흰 칸 미끄러짐(②).
- `components/housing/HousingFoldList.tsx`(새): 접는 줄 + 펼친 카드(⑤). 처음엔 늘 접힘.
- `components/housing/RecruitUnitCard.tsx`: 대표 이미지(-739)·지역 줄을 빼고 공고 목록 카드 틀(흰 바탕, 모서리 20, 여백 16·8·16·16, 줄 사이 6, `cardShadow`)로 바꾼다. 이름 `body16Bold` `textAccent`, 「보증금·월 임대료」 이름표 + 금액 `body14Bold`, 아래 줄 「전용 36㎡ · 12호」 `caption12Regular` `textSecondary`. 「조건에 따라 달라요」·금액 없음 안내·저장됨 띠는 지금 규칙 유지. 모집이 없는 주택이면 하트 없이 금액을 흐리게, 지도용이면 아래에 ⓘ 안내 상자.
- `components/housing/HousingMapView.tsx`(새): 지도 + 아래 카드 한 장(⑦). 처음엔 첫 주택이 골라진 채, 핀을 누르면 카드만 바뀜.
- `complexMap.ts` + `complexMap.test.ts`: 주택 핀만 그리는 지도 HTML을 더한다(카카오·Leaflet 둘 다). 핀은 주택 상세와 같은 물방울(`PIN_PATH`), 고른 핀 44 + 이름표 + 그림자, 나머지 26, 모집 없는 주택은 불투명도 30%(고르면 45%). 핀 누름 → 화면으로 주택 순번 메시지. 지금 단지 지도 HTML(주택 상세가 씀)은 그대로 둔다.
- `components/housing/HousingPinMap.tsx` · `HousingPinMap.web.tsx`(새): 위 HTML을 WebView·iframe에 띄우는 껍데기. 지금 `ComplexMap(.web).tsx`와 같은 방식(데이터는 처음 한 번, 고른 핀만 메시지로).
- `houseLike/components/HouseLikeEntry.tsx`, `houseLike/likeEntry.ts`(+테스트): 입구를 목록·지도 맨 아래로 옮기고 띠 모양을 바꾼다 — `bgInfo` 바탕, 모서리 20, 🏆 32, 제목 「주택 이상형 월드컵」 `body16Bold`, 설명 「찜한 주택 중 가장 마음에 드는 곳을 골라보세요.」 `caption12Regular`, 오른쪽 Chevron Right.
- `components/Tossface.tsx`, `assets/icons/tossface/u1F3C6.svg`, `assets/icons/tossface/LICENSE.md`: 트로피 원본 SVG를 그대로 더하고 표에 한 줄.

모션(Figma 주석, 기존 `useReduceMotion`·`useCrossfadeText`·`FadeInView`와 공고 목록 -710 방식 재사용)

- ⓪ 애니메이션 줄이기면 페이드만 / ① 숫자·접는 줄 문구 크로스페이드 150 / ② 세그먼트 흰 칸 200 ease-out + 내용 크로스페이드 150, 지도는 처음 한 번만 불러오고 유지 / ③ 카드 첫 6장 페이드업(8px, 200, 40 간격) + 누름 0.98 / ④ 하트는 지금 그대로 / ⑤ 접는 줄 화살표 180° + 펼침 200·접힘 150 / ⑥ 핀 26→44 약한 스프링 200 + 이름표 페이드 150(지도 HTML 안 CSS 전환) / ⑦ 아래 카드 크로스페이드 150 / ⑧ 월드컵 띠 누름 0.98

## 검증 — 단계 → 확인 방법

- 데이터 나누기·핀 목록 → `housingTabList.test.ts` (모집 있음/없음 나누기, 신청 유형 모를 때 전체, 저장한 주택 맨 위, 좌표 없는 주택은 핀 없음)
- 지도 HTML → `complexMap.test.ts` (주택 핀 HTML에 고른 핀·흐린 핀 표시, 메시지 해석)
- 월드컵 띠 문구 → `likeEntry.test.ts`
- 검사 → `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` (frontend)
- 화면 → 웹 목 화면(`frontend-web-mock`, 8083)에서 목록·접힘 펼침·지도 핀 누름·흐린 핀·주택 상세 이동·애니메이션 줄이기를 확인하고 스크린샷을 결과 문서에 남긴다. 실기기 확인은 폰 연결 상태를 보고 따로 묻는다(EAS 빌드 쓰지 않음)

## 하지 않을 것

- 백엔드·API 변경(공급면적 추가, 동·읍·면 주소 등)
- 주택 상세의 단지 지도·생활시설·출퇴근(지금 그대로)
- 이상형 월드컵 화면·찜 직후 팝업의 이름과 흐름(지금 「이상형 월드컵」 그대로)
- 찜 하트 동작 자체(④, 지금 그대로)

## 열린 질문

1. 「모집 주택 5」의 숫자 파랑(#5873C9)은 색 토큰에 없다. 남색(`textAccent`)으로 할지, 이 색을 새 토큰으로 더할지.
2. Figma 확정안은 찜 2개 이상(월드컵 가능) 띠만 그렸다. 찜 0개(「마음에 드는 주택을 찜해 봐요!」)·1개(「찜한 주택 1개 저장하기」)·저장한 주택이 있을 때(저장한 주택 상자)는 같은 자리·같은 틀에 지금 문구를 넣는 것으로 할지.
3. 단지 좌표를 못 찾은 주택(A28 이름이 안 맞음)은 지도에 핀이 없다. 지도 아래에 「위치를 찾지 못한 주택 N」을 작게 알릴지, 조용히 빼둘지.
