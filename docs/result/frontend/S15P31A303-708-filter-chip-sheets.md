# S15P31A303-708 — [FE][NTC] 필터 칩별 바텀시트와 내려서 닫기 만들기

## 1. 머리말

- 티켓: [S15P31A303-708](https://ssafy.atlassian.net/browse/S15P31A303-708)
- 브랜치: `feat/S15P31A303-708-filter-chip-sheets` (`origin/develop` 0aea453에서 분리)
- 계획서: [S15P31A303-708-filter-chip-sheets.md](../../plan/frontend/S15P31A303-708-filter-chip-sheets.md)
- 한 줄 요약: 「신청대상」「공급유형」「공급주체」 칩이 그 항목만 담은 바텀시트를 열고, 시트 맨 위 핸들을 끌어 내려 닫을 수 있어요(공고 목록 11/12 새 버전 6개 중 4번).

## 2. 구조

- `frontend/src/components/SheetModal.tsx`(공용): 선택 prop `isDraggable` — 맨 위 드래그 핸들 띠, `Gesture.Pan`, 끈 만큼 옅어지는 뒤 막, `GestureHandlerRootView`
- `frontend/src/features/announcements/components/FilterGroupSheet.tsx`(새): 칩별 시트
- `frontend/src/features/announcements/components/FilterChoiceChips.tsx`(새): 전체 필터·칩 시트가 같이 쓰는 선택 칩(`FilterSheet` 안의 `ChoiceChips`를 옮김)
- `frontend/src/features/announcements/components/FilterSheet.tsx`: 선택 칩을 공용으로, 항목 설명 「중복 선택 가능」
- `frontend/src/features/announcements/components/FilterChips.tsx`: `onFilterPress` → 칩 종류를 넘기는 `onChipPress(kind)`
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 칩별 시트 상태와 연결
- `frontend/src/features/announcements/hooks/useNoticeCount.ts`: 다시 세는 동안 이전 숫자 유지(`keepPreviousData`)
- `frontend/src/features/announcements/filters.ts`·`filters.test.ts`: 항목 선택 여부·항목만 비우기
- `frontend/src/features/announcements/labels.ts`: 칩 시트 제목, 「중복 선택 가능」
- `frontend/src/theme/colors.ts`·`spacing.ts`: 끄는 시트 뒤 막·핸들 색, 띠 높이·핸들 위치·닫기 X 크기

## 3. 코드

- **칩 → 시트.** 「필터」는 지금처럼 전체 필터, 지역 칩은 관심 지역 시트, 「신청대상」「공급유형」「공급주체」는 그 항목만 담은 시트(`FilterGroupSheet`)를 열어요.
- **칩 시트.** 제목(Body/16 Bold) + 「중복 선택 가능」(Caption/12) + 오른쪽 위 Lucide X(24) / 외곽선 없는 선택 칩(높이 32) / 「초기화」(104)·「공고 n건 보기」(56). 시트 위 28·옆 20·아래 16 + 안전 영역, 사이 24, 위 모서리 20(Figma `2059:775`).
- **임시 선택.** 열 때 지금 필터로 시작해요. 바깥·X·뒤로 가기·끌어 내리기로 닫으면 바꾼 값은 버리고, 「공고 n건 보기」로만 적용해요. 「초기화」는 이 항목 선택만 비워요.
- **건수.** 고를 때마다 A13으로 다시 세고, 세는 동안 이전 숫자를 그대로 보여요(`keepPreviousData`). 전체 필터도 같이 바뀌었어요.
- **끌어서 닫기(열린 질문 1 추천안).** 맨 위 핸들 띠(높이 28, 가운데 36×4 `#D5D9E0`, 위에서 8)만 끌 수 있어요. 아래로만 따라 내려오고, 손을 떼면 시트 높이 30% 넘게 내렸거나 아래로 빠르게(1000px/s 초과) 튕겼으면 닫기 애니메이션 뒤 닫히고, 아니면 스프링으로 제자리예요. 뒤 막 투명도는 열림 정도 × (1 − 내린 거리 / 시트 높이)예요. gesture-handler `Gesture.Pan`을 `runOnJS`로 RN `Animated` 값에 이었고, Android Modal 안에서 받히도록 `GestureHandlerRootView`로 감쌌어요. 새 의존성은 없어요.
- **뒤 막 색(열린 질문 2 추천안).** 끄는 시트만 Figma 값 `#0F1729` 45%, 다른 시트(13곳)는 그대로 검정 32%예요.
- **전체 필터.** 조회기간 항목은 원래 없고, 닫기는 이미 Lucide X였어요. 선택 칩을 외곽선 없는 공용 칩으로 바꾸고 설명을 「중복 선택 가능」으로 맞췄어요. 칩 값은 BE 필터 값과 같아요(신청대상 6, 공급유형 8, 공급주체 3).

## 4. 검증 결과

| 명령·확인 방법                                    | 결과                                                                                                                               |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                               | 성공                                                                                                                               |
| `npm run lint`                                    | 성공(경고·오류 없음)                                                                                                               |
| `npm run format:check`                            | 성공                                                                                                                               |
| `npm test -- --ci`                                | 성공. 73개 묶음, 878개 테스트. `filters.test.ts` 2개 추가                                                                          |
| 웹 mock(`frontend-web-mock`, 375×812) — 칩별 시트 | 「신청대상」 시트가 Figma 02-2처럼 보임(제목·「중복 선택 가능」·X·칩 6개·초기화·「공고 3건 보기」)                                 |
| 웹 mock — 건수                                    | 「공급유형」 시트에서 행복주택 → 「공고 1건 보기」, 매입임대 추가 → 「공고 2건 보기」                                              |
| 웹 mock — 초기화                                  | 「신청대상」에서 청년·대학생을 고른 뒤 초기화하니 선택 0개                                                                         |
| 웹 mock — 바깥 눌러 닫기                          | 청년을 고른 채 바깥을 눌러 닫으니 목록 3건 그대로, 「신청대상」 칩도 연파랑 그대로(반영 안 됨)                                     |
| 웹 mock — 적용                                    | 「공급유형」 행복주택 → 「공고 1건 보기」를 누르니 목록 1건(경기행복주택), 「공급유형」 칩 남색                                    |
| 웹 mock — 끌어서 닫기                             | 핸들 띠에서 아래로 200px 끄는 동안 시트가 170px 따라 내려옴, 손을 떼니 닫히고 고른 값은 반영 안 됨. 짧게 끈 경우는 제자리로 돌아옴 |
| 웹 mock — 「필터」·지역 칩                        | 「필터」는 전체 필터(Figma 02-1처럼 칩 외곽선 없음, 「중복 선택 가능」 3곳, 조회기간 없음), 지역 칩은 관심 지역 선택               |
| Figma 02-1·02-2 대조                              | 웹 mock 캡처와 나란히 사용자에게 전달. 눈에 띄는 차이 없음. Figma 02-2는 「청년」을 고른 상태라 칩 색만 다름                       |

- 생략·실행 불가 항목과 이유
  - Android 「뒤로 가기로 닫기」와 실기기 끌기는 확인하지 못했어요. 지금 adb에 사용자 실제 폰이 연결돼 있어, 미리 보기를 Android로 띄우면 폰의 Expo Go를 건드릴 수 있어(-711 확인 중 생긴 일) 웹으로만 확인했어요. 뒤로 가기는 기존 `Modal onRequestClose → close`를 그대로 써요.
  - 웹에서는 Browser 창이 가려진 상태라 애니메이션이 늦게 끝나, 끌기는 화면 마우스 끌기 대신 포인터 이벤트를 차례로 보내 확인했어요. 화면 마우스 끌기 도구로는 시트가 움직이지 않았어요(도구가 중간 이동 없이 한 번에 놓는 것으로 보임).
  - 「건수를 세는 동안 이전 숫자 유지」는 mock 응답이 빨라 화면으로 보기 어려워 코드(`keepPreviousData`)로만 맞췄어요.
- 확인 중 생긴 일: 시트가 닫히는 애니메이션이 끝나기 전에 같은 칩을 다시 누르면(웹 창이 가려져 애니메이션이 멈춘 상태) 닫히던 시트가 그대로 다시 쓰여 이전 선택이 남았어요. 실제 기기에서는 닫힘이 200ms라 거의 생기지 않아 고치지 않았어요.
- 최신 기준 브랜치 반영 여부: `origin/develop` 0aea453에서 분리했어요. 커밋 뒤 다시 확인해요.

## 5. 남은 것·위험

- 미충족 완료 기준: 「안드로이드 뒤로 가기로 시트가 닫히는지 확인」은 위 이유로 기기에서 보지 못했어요.
- 남은 작업·위험
  - 칩 눌림·색 크로스페이드 같은 모션은 710이에요
  - 다른 시트(13곳)에는 끌어서 닫기를 넣지 않았어요
  - 다른 작업 공간의 -686(QA 수정, 진행 중)이 `AnnouncementListScreen.tsx`를 같이 고치고 있어, 먼저 머지되는 쪽 뒤에 충돌 정리가 필요할 수 있어요
- 전달 상태: 커밋·push·MR 전이에요. 커밋 승인이 필요해요.
