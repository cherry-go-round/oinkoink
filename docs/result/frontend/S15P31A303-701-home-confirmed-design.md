# S15P31A303-701 — [FE][NTC·APP] 홈 화면에 확정 디자인 반영

## 1. 머리말

- 티켓: [S15P31A303-701](https://ssafy.atlassian.net/browse/S15P31A303-701)
- 브랜치: `feat/S15P31A303-701-home-confirmed-design`
- 계획서: [S15P31A303-701-home-confirmed-design.md](../../plan/frontend/S15P31A303-701-home-confirmed-design.md)
- 한 줄 요약: 홈을 Figma 확정안대로 바꿨다. 로고·알림 앱 바, 지역 제목, 검색바 위 돼지, 흰 접수 현황 카드, 흰 달력 카드(오늘 연회색·고른 날 남색, 제목 누르면 이번 주)를 넣었다. 계약 완료는 막대가 채워진 뒤 확인 팝업이 뜨고 카드가 빠진다. 「메모 · 홈 모션」 ①~⑨를 넣었다.

## 2. 구조

- `frontend/src/features/home/components/HomeTopBar.tsx`: 글자 → 로고 이미지(64×17), 검색 아이콘 삭제, 알림 `Icon bell` 22.
- `frontend/src/features/home/components/HomeHero.tsx`: 인사 문구 → 지역 제목 ⌄(누르면 관심 지역 선택) + 설명, 공고 검색바(버튼), 검색바 위 돼지와 발 그림자. 모션 ②③④.
- `frontend/assets/images/mascot/pig-shadow.png`(@2x·@3x, 새 파일): 돼지 발 그림자. Figma SVG(타원 48×6, #19244D 14%, 가우시안 흐림 1.5, 바깥 54×12)를 같은 정의로 계산해 그렸다. iOS는 흐림 필터가 없어 View 그림자로는 같은 모양이 나오지 않는다.
- `frontend/src/features/home/components/AnnouncementSummaryStats.tsx`: 회색 칸 셋 → 흰 카드 하나, 위쪽 맞춤, 가운데 구분선 40. 모션 ⑤.
- `frontend/src/features/home/components/ScheduleCalendar.tsx`: 흰 카드, 요일을 날짜 칸 안으로, 오늘·고른 날 모양, 기간 제목 → 이번 주, 고른 날 머리 「10월 30일 (금)」. 모션 ⑥⑦.
- `frontend/src/features/home/components/MyApplicationCard.tsx`: 테두리 → 그림자, 진행 막대 채움 애니메이션, 계약 완료 알림(`onContractComplete`).
- `frontend/src/features/home/components/ContractCompletePopup.tsx`(새 파일): 계약 완료 확인 팝업.
- `frontend/src/features/home/screens/HomeScreen.tsx`: 「내게 맞는 공고」 제목 줄 삭제, 히어로 아래 접수 현황, 흰 면(위 모서리 28·위 여백 28), 빈 상태 E4, 「전체 보기」를 `LinkLabel`로, 팝업 띄우기. 모션 ①⑨.
- `frontend/src/features/schedule/components/ScheduleDayRow.tsx`: 홈 크기(regular) 줄 위아래 여백 8 → 9(Figma). 일정 탭(large)은 그대로.
- `frontend/src/theme/typography.ts`: Body/16 Regular 줄 높이 24 → 25(Figma 텍스트 스타일).
- `frontend/src/utils/date.ts`·`date.test.ts`(새 파일): `formatMonthDayShortWeekday`('10월 30일 (금)')와 테스트.
- 지운 파일: `ContractCompleteNotice.tsx`, `EmptyApplicationCard.tsx`, `InterestRegionButton.tsx`, `assets/icons/bell.svg`, `assets/icons/region-expand.svg`(쓰는 곳 없음).
- 공통: `frontend/src/components/Icon.tsx`(`bell`, 크기 22), `frontend/assets/icons/lucide/bell.svg`, `frontend/src/components/EmptyState.tsx`(card 그림자), `frontend/src/hooks/useReduceMotion.ts`(새 파일), `frontend/src/utils/region/region.ts`·`regionData.ts`·`region.test.ts`(요약 순서·구분 기호).
- 토큰: `colors.ts`(`mistDeep`, `statsDivider`, `mascotShadow`, `popupDim`, `homeGradient`, `cardShadow`, `statsShadow`, `searchBarShadow`), `spacing.ts`(홈 크기 정리, 쓰지 않게 된 `heroCopyWidth`·`heroMascotLeft`·`interestRegionWidth`·`announcementStatHeight`·`calendarRowHeight`·`calendarDayHeight`·`selectedDateMinHeight` 삭제).

## 3. 코드

- **계약 완료 흐름:** 카드가 진행 막대를 칸마다 250ms씩 채우고(`useStepFills`, `transformOrigin: left` + `scaleX`), 다 찬 뒤 300ms에 `onContractComplete`를 부른다. 홈은 그 카드를 `contractReadyIds`에 넣고, 목록에서 먼저 온 계약 완료 카드에 팝업을 띄운다. 확인하거나 바깥을 누르면 홈 목록에서만 뺀다(TODO -186: 상태 변경 API). 토스트는 없다.
- **이미 계약 완료로 온 기록(결정 1):** 막대가 이미 다 차 있으므로 홈에 들어오고 300ms 뒤 같은 팝업이 뜬다.
- **동작 줄이기:** `useReduceMotion`이 켜져 있으면 막대를 바로 채우고 같은 흐름으로 팝업을 띄운다.
- **빈 상태(결정 2):** 종료 사유와 상관없이 E4 하나. 빈 상태 사유 상태(`emptyReason`)를 지웠다.
- **달력:** 고른 날이 오늘이면 고른 날 모양(남색)이 이긴다. 요일 글자는 모두 회색. ‹ ›와 제목 모두 같은 `handleWeekChange`로 주를 바꾸고, 같은 주면 아무것도 하지 않는다.
- **지역 제목:** `getRegionSummary(regions, '·')` → 「서울·경기」. 시·도는 고른 순서가 아니라 `PROVINCE_ORDER` 순서다(내 정보 요약도 같이 바뀜).
- **모션(「메모 · 홈 모션」):** 모두 RN `Animated`로 넣었다. 「동작 줄이기」면 이동·크기 변화는 빼고 페이드만, 반복 애니메이션은 없다.
  - ① 앱을 처음 열 때만(모듈 플래그) 상단 그라데이션·로고·히어로를 200ms 페이드인.
  - ② 돼지: 처음 열 때 −12px → 0(400ms, `Easing.back`으로 약한 스프링)과 발 그림자 0.6 → 1. 누르면 위로 6px 콩(300ms).
  - ③ 지역 제목이 바뀌면 75ms 사라지고 75ms 나타난다(합 150ms). 관심 지역 화면의 페이드는 -700 그대로(RN `Modal` 기본 시간).
  - ④ 검색바 누르는 동안 0.98배(100ms).
  - ⑤ 접수 현황 숫자: 처음 그릴 때 0 → 값(500ms ease-out), 새로고침으로 바뀌면 새 숫자 150ms 페이드인.
  - ⑥ 주 이동·기간 제목: 날짜 줄이 누른 방향에서 24px 밀려 들어오며 페이드(200ms).
  - ⑦ 날짜 고르기: 남색 원 0.8 → 1(150ms), 목록 페이드(150ms), 높이는 `LayoutAnimation` 200ms(웹은 동작 안 함).
  - ⑧ 진행 막대 칸마다 250ms, 계약 완료는 300ms 뒤 팝업.
  - ⑨ 하단 「홈」을 다시 누르면 맨 위로(`useScrollToTop`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공(경고 0) |
| `npx tsc --noEmit` (`frontend/`) | 추적 중인 파일 오류 없음(오류는 추적하지 않는 `* 2.ts`·`* 3.ts`·`components 3/` 중복 파일에서만) |
| `npx prettier --write` (바뀐 파일) | 정렬 반영 |
| `npm test` (`frontend/`) | 72개 스위트, 876개 테스트 통과(지역 요약 1건, 날짜 글자 2건 추가) |
| 웹 mock 실측 vs Figma 좌표(375×812, 11/12 재대조) | 로고 (20,20), 알림 (333,17), 지역 제목 y83·설명 y123(25), 검색 글자 y178·아이콘 (36,180), 접수 현황 이름 y238·「최근 30일」 y296, 「공고 일정」 y378, 기간 y432, 요일 y468, 날짜 y496, 범례 y548, 고른 날 머리 y591, 일정 줄 80 간격, 내 공고 카드 줄(요약 y919·막대 이름 y959·진행 단계 수정 y995)이 Figma와 같다. 돼지 (239,67) 91 |
| 웹 mock 돼지 발 그림자(이미지로 바꾼 뒤) | 중심 (283, 154)로 Figma 타원 중심과 같음(착지 애니메이션 시작 상태 0.6배에서 측정) |
| 웹 mock 모션 실측(rAF로 계산 스타일 기록) | ① 로고 투명도 0 → 1, ② 돼지 −12px → 0 + 페이드, ⑥ 날짜 줄 +24px → 0·투명도 0 → 1(약 200ms), ⑦ 고른 원 0.8 → 1·목록 투명도 0 → 1(약 150ms) |
| 웹 mock(375×812) 홈 기본 | 로고·알림, 「서울·경기 ⌄」·설명, 검색바 위 돼지, 흰 접수 현황(구분선 가운데), 흰 달력 카드가 Figma와 같은 배치 |
| 웹 mock 공고 일정 | › 두 번 → 11월 8일–14일, 기간 제목 → 10월 25일–31일, 30일을 누르면 30일 남색·오늘 28일 연회색 |
| 웹 mock 계약 완료(진행 단계 팝오버) | 남은 막대가 칸마다 채워진 뒤 팝업, 바깥을 눌러도 카드가 빠지고 E4 빈 상태 |
| 웹 mock 계약 완료(mock 시나리오 「계약 완료」) | 들어오자마자 팝업, 「확인」 → 카드 빠짐 → E4 |

- 생략·실행 불가 항목과 이유:
  - 「동작 줄이기」는 웹 미리보기에서 켤 수 없어 확인하지 못했다.
  - ③ 제목 크로스페이드, ④ 검색바 눌림, ⑤ 숫자 올라가기, ⑨ 맨 위로는 실측하지 못했다(미리보기 창이 숨겨져 프레임이 멈춤). ⑦의 높이 변화는 웹에서 동작하지 않아 iOS·Android에서 확인이 필요하다.
  - ①이 앱 시작 화면(LaunchSplash)이 사라지는 시점과 겹치는지는 확인하지 못했다.
  - iOS·Android(돼지 위치, 그림자, 막대 채움의 네이티브 드라이버)는 확인하지 않았다.
  - 지역 제목이 길어 한 줄을 넘는 경우(여러 시·도)는 말줄임으로만 처리했고 화면에서 보지 않았다.
  - 단위 테스트는 지역 요약만 더했다. 「제목 누르면 이번 주」는 기존 `getWeekStart`를 그대로 써서 따로 함수를 만들지 않았다.
- 최신 기준 브랜치 반영 여부: -700 머지 뒤 `origin/develop`(68411225)으로 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(모션 일부는 위 생략 항목처럼 실측 전).
- Figma와 다르게 남긴 것(결정 필요):
  - 내 공고 카드 왼쪽 「서류 제출 마감 10.30 · D-2」: B1 응답에 다음 기한이 없고, 명세가 홈 카드에 다음 일정을 넣지 않기로 했다.
  - 중복신청 안내: Figma는 「중복신청 안내」 제목 + 한 줄 + 「자세히 보기」, 코드는 API 문장(꼬리표·문장·범위 + 「제한 내용 확인」)을 그대로 보인다(-699 공통 컴포넌트).
  - 일정 줄 아래 글자 「10.30 (금) 17:00 마감」: Figma는 괄호 앞 띄어쓰기 없음. 일정 탭과 같이 쓰는 문구라 바꾸지 않았다.
  - 로고: Figma 틀 67×17 안의 잘린 이미지, 코드는 여백 없는 원본을 비율대로 64×17.
- 작업 중 사고: `npx prettier --write`를 폴더 단위로 돌려 추적하지 않는 사용자 파일 `frontend/src/features/announcementDetail/types 3.ts`의 줄 정렬이 바뀌었다(내용은 그대로, git 원본이 없어 되돌리지 못함).
- 남은 작업·위험:
  - 계약 완료 보관은 화면에서만 반영된다(신청 상태 변경 API, -186).
  - 공통 컴포넌트(`Icon`, `EmptyState`)와 `utils/region`을 바꿔서 코드 오너 승인이 필요하다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
