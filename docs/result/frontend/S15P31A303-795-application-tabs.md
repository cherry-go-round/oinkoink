# S15P31A303-795 — [FE][APP] 신청 관리를 신청 전·진행 중·종료로 나누기

## 1. 머리말

- 티켓: [S15P31A303-795](https://ssafy.atlassian.net/browse/S15P31A303-795)
- 브랜치: `feat/S15P31A303-795-application-tabs`
- 계획서: [S15P31A303-795-application-tabs.md](../../plan/frontend/S15P31A303-795-application-tabs.md)
- 기준 시안: Figma 08 「APP-02 신청 관리 세 탭 (신청 전·진행 중·종료) · 확정 (11/15)」(`2478:2638`)
- 한 줄 요약: 신청 관리를 신청 전(F6) · 진행 중 · 종료 세 탭으로 나누고, 세 카드·중복 신청 안내·빈 화면을 확정 시안대로 바꿨다.

## 2. 구조

경로 앞 `frontend/src/`는 생략한다.

| 영역 | 파일 |
| --- | --- |
| 탭 | `features/housingApplication/types.ts`(`ApplicationListTab`), `listTab.ts`(새), `components/ApplicationTabs.tsx`, `screens/ApplicationListScreen.tsx` |
| 신청 전 카드 | `components/SavedHouseCard.tsx`, `components/SavedHouseMenu.tsx`(새), `savedHouseCard.ts`(새), `hooks/useSavedHouseCardDetail.ts`(새), `hooks/useSavedHouses.ts`(F5 삭제 추가) |
| 진행 중·종료 카드 | `components/ActiveApplicationCard.tsx`, `components/ClosedApplicationCard.tsx`, `components/StatusSteps.tsx`, `cardText.ts`(새), `utils/statusFlow.ts` |
| 중복 신청 안내 | `features/multipleApplication/cardBar.ts`(새), `components/MultipleApplicationNoticeBar.tsx`(새), `components/MultipleApplicationNoticeSheet.tsx`(새), `hooks/useMultipleApplicationNotices.ts`, `hooks/useMultipleApplicationEvidenceSheet.tsx` |
| 빈 화면 | `components/ApplicationListEmpty.tsx`, `components/EmptyState.tsx`(`middle` 크기) |
| 공고 상세 탭 지정 | `app/announcements/[id].tsx`, `features/noticeDetail/screens/NoticeDetailScreen.tsx`, `features/noticeDetail/hooks/useSectionScroll.ts` |
| 공용 | `components/Icon.tsx`(circle-alert·ellipsis-vertical), `components/Button.tsx`(`card` 48), `components/DeleteConfirmDialog.tsx`(설명 생략 가능), `theme/colors.ts`·`theme/spacing.ts`, `features/houseLike/navigation.ts` |
| 아이콘 | `frontend/assets/icons/alert-triangle-filled.svg`, `lucide/circle-alert.svg`, `lucide/ellipsis-vertical.svg` |
| mock | `features/noticeDetail/mocks.ts`(접수 전·마감 공고), `features/houseLike/mocks.ts`(신청 전 카드 셋) |
| 테스트 | `listTab.test.ts`, `savedHouseCard.test.ts`, `multipleApplication/cardBar.test.ts`(새), `screens/ApplicationListScreen.test.tsx`(탭 두 건 추가) |

## 3. 코드

### 탭

- 화면 탭 `ApplicationListTab = 'BEFORE' | 'ACTIVE' | 'CLOSED'`를 B2 `ApplicationScope`와 따로 둔다. B2에는 신청 전이 없어서다.
- 신청 전 탭은 F6만, 진행 중·종료는 B2만 그린다. 예전처럼 F6 카드를 진행 중 맨 위에 섞지 않는다.
- 처음 열 탭은 `?tab=`(예전 `?scope=CLOSED`도 받음)을 먼저 쓰고, 없으면 진행 중 기록 수와 신청 전 수로 고른다(결정 4). effect 안에서 setState하지 않도록 렌더 중에 계산하고, 사용자가 탭을 고르면 그 값을 쓴다.
- 상단 「＋ 추가」 글자를 Figma처럼 `plus` 아이콘 24로 바꿨다. 종료 탭 위 설명 문구는 시안에서 빠져 지웠다.

### 신청 전 카드

- 시안 `2478:2854` 그대로: 공고명(남색)·⋮ / 「신청할 주택」 / 주택 줄(16 Bold) / 금액 줄 / 「접수 2026.11.20~11.24 · 접수 시작 D-6」 / 주요 버튼(48).
- F6에는 단지명·금액·접수 상태·신청 주소가 없어 카드마다 F1(찜 목록)과 A14(공고 요약)를 부른다(결정 2). 공고 상세와 같은 키라 캐시를 같이 쓰고, 실패하면 F6 값만으로 「주택형 21A」·「접수 마감 D-12」를 보인다.
- 접수 줄 뒤쪽 굵은 글자는 공고 카드 윗줄(`getNoticeTopLine`)과 같은 규칙이다. 마감 임박은 빨강, 마감은 회색.
- 주요 버튼은 796에서 만든 `getSavedHouseNextStep`을 쓰고 라벨만 카드 시안(「공고 일정 보기」 밝은 버튼)에 맞췄다. 「신청 기록 남기기」는 공고를 고정한 등록(`/applications/new?noticeId=`)으로 열도록 `openSavedHouseNextStep`을 고쳤다.
- ⋮ 메뉴는 너비 188·줄 48·연한 그림자(Figma `2524:3126`). 「목록에서 삭제」는 「신청 전 목록에서 삭제할까요?」 확인 뒤 F5, 찜은 남는다.
- 「공고 일정 보기」·「신청할 주택 변경」은 공고 상세를 일정·주택 탭으로 연다. 공고 상세는 원래 `tab` 파라미터를 받지 않아, 영역을 잰 뒤 한 번 그 탭으로 스크롤하게 했다(`handleTabPress`가 옮겼는지 돌려준다).

### 진행 중·종료 카드

- 흰 카드 + 홈 카드 그림자(모서리 20). 테두리는 없앴다.
- 진행 중 카드 빈 곳 → 그 공고 상세. 직접 입력 기록은 공고가 없어 신청 상세.
- 주택 줄(14 Medium)을 유형 줄 위에, 간격 4로 묶었다. B2 `house`에 단지명이 없어 「주택형 26B」로 보인다(결정 2).
- 다음 할 일 상자 전체가 버튼이고 ›를 붙였다. 할 일 화면(-804) 전까지는 신청 상세로 간다. 기한 줄은 「10.30 (금) 마감 · 준비한 서류 **2/8**」, 서류 막대는 지웠다.
- 진행 막대 지난 단계·지금 단계 글자를 남색(`textAccent`)으로 바꿨다(홈과 같음). 「서류 제출 대상」 띄어쓰기는 `STATUS_FLOWS`·`STATUS_LABELS`를 고쳐 앱 전체가 같이 바뀐다(결정 3).
- 종료 카드는 「주택 바로보기」 대신 주택·유형 줄, ⋮ 없음. 상태 칩(-803) 전까지는 과거 신청 상세로 간다.

### 중복 신청 안내

- `cardBar.ts`가 B15 한 건을 카드 한 줄로 바꾼다. 모양은 `label` 셋으로 나눈다.
  - 앞으로 영향·지금 제한: 연한 붉은 바 + 빨간 삼각형. 문장은 두 줄로 끊는다(「서류를 내면 / 다른 매입임대에 신청할 수 없어요」). 유형 이름은 `sameTypeNames`가 하나면 그 이름, 아니면 「같은 유형의 다른 공고」.
  - 상태 확인: 연한 남색 줄 + 남색 느낌표, 첫 줄 굵게(「중복 신청이면 당첨돼도 취소될 수 있어요」). 누르면 그 카드의 진행 단계 메뉴를 연다.
  - 기록 간 대조 안내(같은 공고일 등)는 기존 카드 문장(`wording.ts`)을 한 줄로 쓰고, 모르는 코드는 숨긴다.
- 붉은 바를 누르면 「신청할 수 없는 공고가 있어요」 시트. 날짜만 굵게, 신청할 수 없는 유형(이름이 없으면 줄 숨김) · 다시 신청할 수 있는 때 · 확인한 공고문(A8 근거 시트) · 「닫기」.
- 홈·신청 상세는 기존 줄(`MultipleApplicationNoticeRow`)을 그대로 쓴다.

### 빈 화면

- 신청 전 「아직 신청할 주택이 없어요 / 원하는 주택을 찾아보세요.」 + 「공고 둘러보기」, 진행 중·종료는 글자만(진행 중은 상단 + 가 기록 입구). 세 화면 모두 남은 자리 가운데에서 56 위(`EmptyState size="middle"`).
- 진행 중 빈 화면의 「신청한 적 없어요」·「잘 모르겠어요」는 시안에서 빠져 지웠다.

## 4. 검증 결과

작업 트리에 사용자의 추적되지 않는 복제 파일(`… 2.tsx` 등)이 있어 그대로는 번들·검사가 깨진다. 같은 커밋(`329ae25d`)에서 만든 깨끗한 worktree에 바꾼 파일만 복사해 검사했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 성공(문제 없음) |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npm test -- --ci` | 성공, 104 스위트 · 1103 테스트 |
| 웹 목(`expo start --web`, 375×812) 신청 전 탭 | 카드 셋(접수 전·접수 중·마감) 버튼·접수 줄 확인, ⋮ 메뉴 네 줄, 「목록에서 삭제」 확인 창 → 삭제 후 카드 빠짐 |
| 웹 목 진행 중 탭 | 주택·유형 줄, 남색 막대, 「준비한 서류 2/5」, 붉은 바 두 줄 → 안내 시트(유형·다시 신청할 때·공고문·닫기) |
| 웹 목 종료 탭 | ⋮ 없음, 「주택형 26A」 줄 |
| 웹 목 빈 화면(기록 없음 시나리오) | 진행 중·종료 글자만 |
| `/announcements/mock-saved-upcoming?tab=schedule` | 공고 상세가 일정 탭으로 열림 |

- 생략·실행 불가 항목: 실제 기기(Android)·실서버 확인은 하지 않았다. 남색 상태 확인 줄은 mock에 해당 안내가 없어 단위 테스트로만 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`이 `329ae25d` 그대로라 rebase할 것이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 원래 기준 중 「기록 등록 때 주택 확인」·「같은 공고 기록 추가」는 -805로 옮겼다(결정 1).
- 남은 작업·위험
  - 진행 중·종료 카드의 단지명: B2 `house`에 없어 주택형만 보인다. BE에 단지명 추가를 요청해야 한다. 신청 전 카드는 F1·A14를 카드마다 불러 카드가 많아지면 요청이 늘어난다(F6 필드 추가 요청 권장).
  - 상태 확인 줄의 「당첨돼도 취소될 수 있어요」는 예비 지위 교체·대기명부 제외 안내에도 같은 문장을 쓴다(11/15 결정). 문장이 맞지 않는다는 피드백이 오면 문형별로 나눈다.
  - 「신청하러 가기」 버튼에 Figma의 ↗ 표시는 없다(공용 `Button`에 아이콘 자리가 없음).
  - 「서류 제출 대상」 띄어쓰기로 홈 카드도 바뀐다. 홈 Figma는 아직 「서류제출 대상」이다.
  - 종료 카드·다음 할 일 상자는 -803·-804 전까지 신청 상세로 간다.
- 전달 상태: 커밋·push·MR 전. 커밋 승인을 기다린다.
