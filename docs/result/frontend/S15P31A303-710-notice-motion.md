# S15P31A303-710 — [FE][NTC] 공고 목록·필터·검색에 모션 넣기

## 1. 머리말

- 티켓: [S15P31A303-710](https://ssafy.atlassian.net/browse/S15P31A303-710)
- 브랜치: `feat/S15P31A303-710-notice-motion` (`origin/develop` 7eeeb1e에서 분리)
- 계획서: [S15P31A303-710-notice-motion.md](../../plan/frontend/S15P31A303-710-notice-motion.md)
- 한 줄 요약: 공고 목록·검색에 Figma 주석(⓪~⑦)대로 탭 밑줄 이동, 칩 눌림·색 크로스페이드, 건수 크로스페이드, 카드 차례 등장·눌림, 스켈레톤, 빈 화면 페이드인, 최근 검색어 삭제 모션을 넣었어요(공고 목록 11/12 새 버전 6개 중 6번).

## 2. 구조

- `frontend/src/components/FadeInView.tsx`(새, 공용): 마운트 때 페이드인 + 아래 8px → 0(200ms, `delay`, `isLifted`)
- `frontend/src/hooks/useCrossfadeText.ts`(새, 공용): 홈 `HomeHero` 안에 있던 글자 크로스페이드 훅을 옮김
- `frontend/src/features/home/components/HomeHero.tsx`: 옮긴 훅을 import(동작 같음)
- `frontend/src/features/announcements/motion.ts`·`motion.test.ts`(새): 카드 등장 지연·방식 계산
- `frontend/src/features/announcements/components/NoticeCardSkeleton.tsx`·`.test.tsx`(새): 카드 모양 스켈레톤 3장
- `frontend/src/features/announcements/components/StatusTabs.tsx`: 움직이는 밑줄 막대 하나
- `frontend/src/features/announcements/components/FilterChips.tsx`: 칩 하나를 `FilterChip`으로 — 눌림 크기, 색 크로스페이드
- `frontend/src/features/announcements/components/AnnouncementCard.tsx`: 눌림 0.98배 + 약한 그림자
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 스켈레톤, 카드 등장, 목록 크로스페이드·맨 위로, 건수 크로스페이드, 빈 화면·조회 실패 페이드인
- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`: 카드 등장, 결과 없음·조회 실패 페이드인, 최근 검색어 삭제·전체 삭제 모션
- `frontend/src/theme/colors.ts`: `cardPressedShadow`, `skeleton`

## 3. 코드

- **방식(열린 질문 1 추천안).** 앱의 다른 모션처럼 RN `Animated` + 공용 `useReduceMotion`. 이동·크기는 네이티브 드라이버, 색만 JS 드라이버(칩은 크기 층과 색 층을 나눠 한 층에 두 드라이버를 섞지 않음). 시간은 컴포넌트 안 상수(눌림 100 · 바뀜 150 · 들어옴 200).
- **⓪ 동작 줄이기.** 켜져 있으면 탭 밑줄은 바로 옮기고, 칩·카드 눌림 크기 변화와 카드·문구의 8px 떠오름, 최근 검색어 줄 올라옴을 뺀다. 페이드(건수·색·문구·스켈레톤 밝기)는 그대로.
- **① 상태 탭.** 남색 막대 하나가 누른 탭으로 200ms ease-out 미끄러짐(탭 폭은 onLayout). 처음 폭을 잰 순간엔 제자리에 놓음. 글자 굵기·색은 바로 바뀜. 목록 화면은 탭·필터가 바뀌면 목록을 맨 위로 올리고 150ms 크로스페이드(그리기 전에 투명하게 해서 깜빡임 없음). 검색 화면 탭도 같은 컴포넌트라 밑줄이 움직임.
- **② 필터 칩.** 누르는 동안 0.96배(100ms). 고른 상태가 바뀌면 바탕(`bgInfo`↔`textAccent`)·글자(`textPrimary`↔`textInverse`) 150ms 크로스페이드. 칩에 `accessibilityState.selected`를 달았어요.
- **③ 건수.** 「접수 중 공고 n건」에서 숫자만 크로스페이드(홈 지역 제목과 같은 공용 훅). 낭독은 한 줄로 읽도록 묶었어요.
- **④ 카드.** 목록의 위 6장은 40ms 간격으로 아래 8px에서 떠오름(200ms), 7장째부터·더 불러온 카드는 페이드만. 누르는 동안 0.98배 + 그림자 약하게(`cardPressedShadow`). 누름 바탕색 변화(`bgSubtle`)는 Figma대로 그림자 변화로 바꿨어요.
- **⑦ 첫 로딩.** 가운데 로딩 표시 대신 카드 모양 자리 3장(카드와 같은 틀, 옅은 회색 막대 `skeleton`), 1.2초 주기로 밝기 1 ↔ 0.5. 데이터가 오면 카드 등장 모션으로 바뀜. 다음 쪽 로딩은 지금처럼 아래 작은 로딩.
- **빈 화면·검색 0건·조회 실패.** 문구 페이드인(아래 8px → 0, 200ms). 문구가 바뀌면(탭·필터·검색어) 다시 페이드인. 조회 실패는 페이드만.
- **최근 검색어.** ×를 누르면 그 줄 150ms 페이드아웃 → 지우고 아래 줄들이 200ms에 걸쳐 올라옴(`LayoutAnimation`, 홈 달력과 같은 방식). 「전체 삭제」는 목록 전체 150ms 페이드아웃 뒤 비움.
- **⑤·⑧.** 마감 표시·하단 탭은 움직이지 않음(바꾸지 않음). ⑥ 스크랩은 버튼이 없어 하지 않음.

### 추가 — 공고 탭 상단바 알림 아이콘 빼기(11/12 결정)

- **Figma 먼저.** 새 버전 섹션(`2055:494`)의 상단바 9곳(01-1·01-2·01-3, 빈 화면 3, 02-2 칩 시트 3)에서 「알림」 버튼을 숨겼어요. 검색 아이콘이 오른쪽으로 옮겨 x 333~355(아이콘 끝이 화면 여백 20)가 됐어요.
- **코드.** `AnnouncementListScreen.tsx` 상단바에서 알림 버튼(눌러도 동작 없던 TODO)과 묶음 틀을 빼고 검색 버튼만 둬요. 오른쪽 여백(`homeTopBarRightInset`)은 그대로라 검색 아이콘 끝이 화면 여백 20에 맞아요. 알림은 홈 상단바에만 있어요.

## 4. 검증 결과

| 명령·확인 방법                      | 결과                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                 | 성공                                                                                                                   |
| `npm run lint`                      | 성공(경고·오류 없음)                                                                                                   |
| `npm run format:check`              | 성공                                                                                                                   |
| `npm test -- --ci`                  | 성공. 76개 묶음, 896개 테스트. `motion.test.ts` 2개, `NoticeCardSkeleton.test.tsx` 1개 추가                            |
| 웹 mock(375×812) — ① 탭 밑줄        | 접수 중 → 접수 마감: 막대 translateX 125 → 177 → 226 → 244 → 250(약 200ms, ease-out)                                   |
| 웹 mock — ④ 카드 등장               | 탭을 바꾸니 첫 카드부터 차례로 opacity 0 → 1, translateY 8 → 0. 둘째·셋째 카드가 약 40ms씩 늦게 시작                   |
| 웹 mock — ② 칩 눌림·색              | 누르는 동안 scale 0.961, 떼면 1. 「공급주체」 LH 적용 뒤 바탕 rgb(221,226,235) → (101,109,138) → (25,36,77)로 약 150ms |
| 웹 mock — ③ 건수                    | 같은 적용에서 「23」 opacity 0.97 → 0.01 → 「12」 0.26 → 1(약 150ms), 앞뒤 글자는 1 그대로                             |
| 웹 mock — ④ 카드 눌림               | 누르는 동안 scale 0.981, 그림자 `0 2 8 5%`, 떼면 1                                                                     |
| 웹 mock — 빈 화면·목록 크로스페이드 | 필터 결과 없음 상태에서 탭을 바꾸니 목록 opacity 0.06 → 1(150ms), 문구 opacity 0.01 → 1 · translateY 6.6 → 0(200ms)    |
| 웹 mock — 최근 검색어               | 「다산역」 × → 그 줄 opacity 0.88 → 0.51 → 0.14 → 지움(150ms). 「전체 삭제」 → 목록 opacity 0.91 → 0.18 → 지움         |
| 웹 mock — 공고 상단바               | 알림 버튼 없음, 검색 아이콘 x 333~355(Figma와 같음)                                                                    |
| 웹 mock — 홈                        | 공용으로 옮긴 크로스페이드 훅으로 지역 제목 「서울 외 3곳」이 그대로 보임                                              |

- 생략·실행 불가 항목과 이유
  - **Android 확인·녹화를 하지 못했어요.** 이번에는 adb에 에뮬레이터(emulator-5554)만 연결돼 있어 Metro만 띄우고(`expo start --port 8084`, mock) `adb -s emulator-5554`로 Expo Go를 열려 했지만, 에뮬레이터가 응답하지 않았어요(화면 시계가 9:35에서 멈춘 채 예전 개발 빌드 화면만 보임, Expo Go가 앞으로 오지 않음). 이번 세션 앞에서도 같은 에뮬레이터가 멈췄던 적이 있어요. 확인 뒤 Metro를 끄고 포트 연결을 지웠어요.
  - 최근 검색어 「아래 줄 올라옴」은 웹에서 `LayoutAnimation`이 동작하지 않아 줄이 바로 올라와요. Android에서 확인이 필요해요.
  - 스켈레톤은 mock 응답이 빨라 웹 화면에서 보기 어려워 렌더 테스트(3장·불러오는 중 낭독)로 확인했어요.
  - 「동작 줄이기」는 Browser에서 기기 설정을 흉내 낼 수 없어 코드로만 맞췄어요.
  - Browser 창이 좁아 화면 캡처 대신 화면 요소의 transform·opacity 값을 시간 간격으로 재서 확인했어요.
- 확인 뒤 mock의 최근 검색어 저장값을 원래대로 되돌렸어요.
- 최신 기준 브랜치 반영 여부: `origin/develop` 7eeeb1e에서 분리했어요. 커밋 뒤 다시 확인해요.

## 5. 남은 것·위험

- 미충족 완료 기준: 「Android에서 끊김 없이 도는지 확인하고 녹화」는 위 이유로 못 했어요. ⑥ 스크랩 모션은 스크랩 API·버튼이 생긴 뒤에 해요.
- 남은 작업·위험
  - Figma 주석 중 티켓 완료 기준에 없는 것은 하지 않았어요: 전체 필터를 아래에서 올라오는 전체 화면(300ms)으로, 검색어 입력 멈춤 300ms 뒤 자동 검색, ⓧ 페이드인, 「다시 시도」 버튼 로딩 표시, 아래로 당겨 새로고침, 검색 탭 건수 크로스페이드, 결과가 생길 때 빈 화면 문구 페이드아웃
  - 목록이 아주 길어 화면 밖 카드가 내려졌다가 다시 그려지면 그 카드는 다시 페이드인할 수 있어요(FlatList 기본 창 크기 안에서는 거의 생기지 않음)
- 전달 상태: 커밋·push·MR 전이에요. 커밋 승인이 필요해요.
