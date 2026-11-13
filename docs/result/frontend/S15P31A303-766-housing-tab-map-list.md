# S15P31A303-766 — 공고 상세 주택 탭을 목록·지도로 다시 짜기

## 1. 머리말

- 티켓: [S15P31A303-766](https://ssafy.atlassian.net/browse/S15P31A303-766)
- 브랜치: `feat/S15P31A303-766-housing-tab-map-list`
- 계획서: [S15P31A303-766-housing-tab-map-list.md](../../plan/frontend/S15P31A303-766-housing-tab-map-list.md)
- 디자인: [Figma 주택 탭 확정 섹션](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2271-19668) (Dev Mode 주석 ⓪~⑧)
- 한 줄 요약: 주택 탭을 「모집 주택 N」 + 「목록 | 지도」로 바꾸고, 내 유형 모집이 없는 주택은 맨 아래 접는 줄로, 지도는 주택 핀만(누르면 아래 카드 → 주택 상세) 보이게 했다. 월드컵 입구는 🏆 띠로 맨 아래에 둔다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `frontend/src/features/noticeDetail/housingTabList.ts` (새) | 전체·내 유형 A15 목록을 맞대어 위(모집 구분별)·아래(접힘)로 나누고, A28 좌표로 지도 핀 목록을 만드는 순수 함수 |
| `frontend/src/features/noticeDetail/housingMap.ts` (새) | 주택 핀만 그리는 지도 HTML(카카오·Leaflet)과 화면↔지도 메시지 |
| `components/housing/HousingTab.tsx` | 머리 → 세그먼트 → 목록/지도 → 월드컵 입구로 다시 짬 |
| `components/housing/HousingViewSwitch.tsx` (새) | 「목록 \| 지도」 세그먼트(흰 칸 미끄러짐) |
| `components/housing/HousingFoldList.tsx` (새) | 「청년 유형으로는 신청할 수 없는 주택 N」 접는 줄 |
| `components/housing/HousingMapView.tsx` (새) | 지도 + 고른 주택 카드 한 장 |
| `components/housing/HousingPinMap.tsx` · `.web.tsx` (새) | 지도 HTML을 띄우는 WebView·iframe 껍데기 |
| `components/housing/RecruitUnitCard.tsx` | 사진·지역 줄을 빼고 공고 목록 카드 틀(모서리 20, `cardShadow`, 0.98 누름)로. 모집 없는 주택은 하트 없이 차분한 색, 지도용 ⓘ 안내 |
| `components/housing/ComplexLocationSection.tsx` (삭제) | 주택 탭의 단지 위치·생활시설 칸. 주택 탭에서만 썼다(주택 상세는 `ComplexExplorer`를 그대로 씀) |
| `screens/NoticeDetailScreen.tsx` | A15를 신청 구분 없이 한 번 더 불러 주택 탭에 전체·내 유형 목록을 함께 넘김 |
| `features/houseLike/likeEntry.ts`, `components/HouseLikeEntry.tsx` | 입구를 맨 아래로 옮기고, 찜 2개 이상이면 🏆 「주택 이상형 월드컵」 + 설명 띠. 0·1개·저장한 주택 상자는 지금 문구 그대로 같은 틀 |
| `components/Tossface.tsx`, `assets/icons/tossface/u1F3C6.svg`, `LICENSE.md` | 토스페이스 트로피 원본 SVG 추가 |
| `components/Icon.tsx`, `assets/icons/lucide/info.svg` | Lucide info 아이콘 추가(지도 카드 ⓘ) |
| `theme/colors.ts`, `theme/spacing.ts` | `countAccent`(숫자 파랑), 주택 탭 크기값 추가. 쓰지 않게 된 `housingImageWidth/Height` 삭제 |
| `features/noticeDetail/mocks.ts` | 신청 구분을 주면 「수원광교 행복주택」이 빠지게 해 접는 줄을 목에서 볼 수 있게 함 |
| `complexMap.ts` | 지도 HTML에서 같이 쓰는 상수(`PIN_PATH` 등)만 `export` |

## 3. 코드

- **API는 그대로.** A15는 `trackId`를 주면 그 신청 구분 배정 주택만, 안 주면 전체를 준다. 두 번 불러(신청 구분을 모르면 같은 요청이라 한 번) 전체에 있고 내 목록에 없는 주택을 「모집 없음」으로 본다. 위 주택 금액은 내 신청 구분 행 기준인 내 목록 값을 쓴다. 전체 목록을 못 받으면 내 목록만 보인다.
- **지도는 단지 지도와 HTML을 나눴다.** 주택 상세의 단지 지도(반경·시설·출퇴근)는 그대로 두고, 주택 탭은 핀만 그리는 `housingMap.ts`를 따로 둔다. 핀 모양(물방울 `PIN_PATH`, 집 아이콘)은 같은 상수를 쓴다. 고른 핀만 44 + 이름표 + 그림자, 나머지 26, 모집 없는 주택은 불투명도 30%(고르면 45%). 핀 크기 전환은 지도 HTML 안 CSS 전환(200ms 약한 스프링), 이름표는 150ms 페이드다.
- **지도는 처음 열 때 한 번만 만든다.** 목록으로 돌아가도 지도는 숨겨 둔 채 남겨 고른 핀과 지도 위치가 유지된다.
- **모션(Figma 주석).** ⓪ `useReduceMotion`이면 이동·크기 없이 바로 바꾸거나 페이드만 / ① 숫자는 `useCrossfadeText` / ② 세그먼트 흰 칸 200ms + 내용 150ms 페이드 / ③ 카드는 공고 목록과 같은 `getCardEntrance`·`FadeInView`와 0.98 누름 / ⑤ 접는 줄 화살표 180°, 펼침 200·접힘 150ms(접는 동안 카드를 남겼다가 지움) / ⑥ 지도 핀 / ⑦ 아래 카드 페이드 / ⑧ 월드컵 띠 0.98 누름.
- **열린 질문 처리(계획서).** 1) 「모집 주택 5」 숫자 파랑은 Figma 그대로 새 토큰 `countAccent`(#5873C9)로 넣었다. Figma에는 변수가 아직 없다. 2) 찜 0·1개·저장한 주택은 같은 자리·틀에 지금 문구 그대로. 3) 좌표를 못 찾은 주택은 지도에서 조용히 뺀다(핀이 하나도 없으면 「지도에 표시할 수 있는 주택 위치가 없어요.」).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run format:check` (frontend) | 통과 |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npx jest` (전체, rebase 전) | 94개 중 93개 통과. `ScheduleScreen.test.tsx` 1건이 20초 시간 초과로 실패. 따로 다시 돌리면 통과(2/2)해, 웹 목 서버를 함께 띄운 채 돌려 느려진 것으로 봤다 |
| rebase 뒤 `npm run format:check`·`npm run lint`·`npm run typecheck` | 모두 통과 |
| rebase 뒤 `npx jest` (전체) | 95개 묶음, 1020개 모두 통과 |
| 새 테스트 `housingTabList.test.ts`(6), `housingMap.test.ts`(5), `likeEntry.test.ts` 수정 | 통과 |
| 웹 목 화면(8086, 이 작업 폴더) — 공고 상세 → 주택 탭 | 「모집 주택 3」, 세그먼트, 「신규 공급 2」 카드 2장(사진·주소 없음, 금액·「신청 조건에 따라 금액이 달라요」·「전용 26~44㎡ · 120호」), 「청년 유형으로는 신청할 수 없는 주택 1」 접는 줄, 「찜한 주택 1개 저장하기」 띠 확인 |
| 접는 줄 누름 | 화살표가 위로 돌고 「수원광교 행복주택」 카드가 하트 없이 펼쳐짐 |
| 「지도」 누름 | OSM 지도에 주택 핀 2개, 첫 주택만 크게 + 이름표. 다른 핀을 누르면 그 핀이 커지고 아래 카드가 「다산역 행복주택」으로 바뀜. 카드를 누르면 `/announcements/notice-gh-happy-waitlist/houses/unit-dasan`(주택 상세)로 이동 |
| 목록 ↔ 지도 오가기 | 지도의 고른 핀·위치 유지 |

- 생략·실행 불가 항목과 이유
  - 흐린 핀(내 유형 모집 없음)이 지도에 실제로 그려지는 모습: 목 단지 좌표(A28)에 「수원광교」가 없어 핀이 생기지 않았다. HTML의 클래스·불투명도는 `housingMap.test.ts`로만 확인했다.
  - 찜 2개 이상 🏆 띠: 목 찜 개수가 1개라 화면으로는 보지 못했다. 문구·분기는 `likeEntry.test.ts`로 확인했다.
  - 실기기·카카오 지도: 이번에는 웹 목(OSM)만 확인했다. 안드로이드 실기기와 카카오 키 지도는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(73f36a00) 위로 rebase했다. 충돌은 없었고, 겹치던 `Icon.tsx`에는 develop의 `download`와 이번 `info`가 함께 들어갔다. rebase 뒤 검사를 위 표처럼 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「안드로이드 실기기 또는 에뮬레이터 확인」은 하지 않았다(완료 기준에는 웹 목 확인만 적었지만, 지도 WebView는 앱에서 따로 확인이 필요하다).
- 남은 작업·위험
  - 웹에서 지도 위에서 마우스 휠을 굴리면 페이지 대신 지도가 확대된다(기존 단지 지도와 같은 동작).
  - 여러 모집단위가 같은 단지로 맞으면 핀이 같은 자리에 겹친다.
  - `countAccent`는 Figma 변수에 없는 색이다. 디자인 토큰으로 남길지 정해야 한다.
  - 주택 카드 대표 이미지(-739)를 뺐다. `filterFloorPlansByHouseTypes`는 이제 화면에서 쓰지 않는다(테스트는 남아 있음).
  - 찜 0·1개일 때 띠는 지금 문구(♡·♥) 그대로라 🏆 띠와 모양이 다르다. 통일은 후속 [S15P31A303-769](https://ssafy.atlassian.net/browse/S15P31A303-769)에서 한다.
- 전달 상태: 커밋 완료(rebase 뒤). push·MR은 허락을 받고 진행한다. 머지는 사람이 한다.
