# S15P31A303-803 — 공고 상세에 신청 기록 상태 칩 붙이기(진행 단계 바꾸기·종료 처리)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-803
- 브랜치: `feat/S15P31A303-803-notice-record-chip`
- 계획서: [S15P31A303-803-notice-record-chip.md](../../plan/frontend/S15P31A303-803-notice-record-chip.md)
- 한 줄 요약: 공고 상세 상태 줄 오른쪽에 이 공고의 신청 기록 칩을 붙였다. 기록이 없으면 「+ 신청 기록」으로 기록 등록에 바로 가고, 있으면 칩에서 진행 단계를 바꾸거나 종료·되돌리기를 한다.

## 2. 구조

새 파일(`frontend/src/features/noticeDetail/`)

| 파일 | 하는 일 |
| --- | --- |
| `recordChip.ts` | B2 진행 중·종료 목록에서 이 공고 기록을 골라 칩 상태(없음·1건·2건 이상)와 모양(글자·톤·아이콘)을 정한다 |
| `recordChip.test.ts` | 위 계산 6가지 경우 |
| `hooks/useNoticeRecordChip.ts` | 신청 관리와 같은 B2 캐시 두 개로 칩 상태를 만든다. 받기 전·실패면 `null` |
| `components/RecordChipButton.tsx` | 칩 하나(높이 32, Caption/12 Bold, 아이콘 14). 모양이 바뀌면 칩 전체가 크로스페이드 |
| `components/RecordProgressMenu.tsx` | 기록 하나의 진행 단계 팝오버(기존 `ProgressEditMenu`). 종료 기록이면 결과를 고른 채로, 「그 외 종료」 포함 |
| `components/NoticeRecordListSheet.tsx` | 2건 이상일 때의 기록 목록 시트. 줄의 칩을 누르면 그 기록의 팝오버 |
| `components/ApplicationRecordChip.tsx` | 칩을 누르면 할 일(0건 기록 등록, 1건 팝오버, 2건 이상 시트), 저장, 계약 완료 축하 시트 |

바뀐 파일

| 파일 | 바뀐 것 |
| --- | --- |
| `noticeDetail/components/NoticeSummarySection.tsx` | 상태 줄 오른쪽 끝 자리(`statusTrailing`) |
| `noticeDetail/screens/NoticeDetailScreen.tsx` | 상태 줄에 칩을 넘기고, 저장 실패를 토스트로 |
| `noticeDetail/hooks/useDetailToast.ts` | 신청 기록 문구(`setRecordMessage`) |
| `housingApplicationForm/screens/ApplicationRecordScreen.tsx` | 공고를 고정해 들어온 등록은 마치면 공고 상세로 돌아간다(사용자 의견) |
| `housingApplication/hooks/useHousingApplications.ts` | `useApplicationStatusEditor`에 선택 옵션 `onSaveError` |
| `components/Badge.tsx` | 톤별 색 표를 `BADGE_TONE_COLORS`로 export |
| `theme/spacing.ts` | `recordChipHeight: 32` |
| `housingApplication/mocks.ts` | `mock-record-seoul`에 종료 기록 하나(2건 이상 칩 확인용) |

## 3. 코드

- **칩 상태와 모양은 순수 함수로 뺐다.** 진행 중 글자는 신청 관리 카드 배지(`getStatusBadgeLabel`), 종료 글자·색은 종료 배지(`getClosedBadge`)를 그대로 써서 두 화면이 같은 말·같은 색을 쓴다. 상태 모름은 「신청 완료」, 서류를 냈으면 「서류 제출 완료」가 따라온다.
- **데이터는 신청 관리 목록 캐시를 그대로 쓴다.** `useHousingApplications('ACTIVE'·'CLOSED')`라 진행 단계 저장(`applicationKeys.all` 무효화)과 기록 등록 뒤 새로 받기가 칩에 바로 반영된다. 받는 중·실패면 칩을 숨겨, 기록이 있는데 「+ 신청 기록」이 보이는 일을 막았다.
- **칩 전체 크로스페이드.** 모양(톤·아이콘·글자)을 글자 하나로 묶어 기존 `useCrossfadeText`(150ms, 「동작 줄이기」면 바로)에 넘기고, 보이는 값을 되돌려 그린다. 바탕·글자·아이콘이 따로 바뀌지 않는다(Figma 움직임 메모 ①·②).
- **팝오버는 기존 것을 그대로 쓴다.** `ProgressEditMenu`는 고치지 않았다(-821이 고치고 있음). 종료 기록의 선택값·「그 외 종료」·「같은 값이면 저장 안 함」 규칙은 신청 상세의 `CurrentStatusCard`와 같다. 진행 상태를 고르면 B4로 진행 중으로 되돌아간다.
- **2건 이상 시트 위의 팝오버.** 팝오버를 시트(`SheetModal`) 안에서 그려 시트 위에 뜬다. 시트는 열린 채로 두고 줄 칩만 바뀐다. 줄 사이에는 구분선 없이 여백(위아래 12)만 둔다(사용자 의견).
- **등록을 마친 뒤 돌아갈 곳.** 공고를 고정해 들어온 등록(공고 상세 칩, 주택 탭 「신청할 주택으로 정했어요」 다음에 할 일)은 마치면 신청 관리가 아니라 그 공고 상세로 돌아간다(뒤로 갈 곳이 없으면 공고 상세로 바꿔 연다). 공고를 고르며 들어온 등록은 지금처럼 신청 관리로 간다. 알림 동의 시트는 다음에 신청 관리 탭을 열 때 뜬다.
- **저장 실패 알림.** 목록·상세는 `hasSaveError` 글자 줄을 쓰지만 공고 상세에는 그 자리가 없어 토스트로 알린다. 그래서 `useApplicationStatusEditor`에 선택 옵션 `onSaveError`를 하나 더했다(계획서에 반영).
- **화면 낭독기 이름**은 누르면 무엇을 하는지까지 읽게 했다(「신청 기록 남기기」, 「신청 기록 서류 제출 대상, 진행 단계 바꾸기」, 「신청 기록 2건, 기록 목록 보기」).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과(경고 없음) |
| `npm run format:check` | 통과 |
| `npm test` | 109개 묶음 1219개 통과(`recordChip.test.ts` 포함). 수정 뒤 다시 실행해 같은 결과 |
| 웹 목(`EXPO_PUBLIC_USE_MOCK=true`, 8087) · 기록 없음 `mock-record-jeju` | 「+ 신청 기록」 → `/applications/new?noticeId=mock-record-jeju`, 이 공고가 고정된 「신청한 항목」 단계로 열림 |
| 웹 목 · 진행 중 1건 `mock-notice-happy-a` | 「예비입주자 ⌄」, 팝오버에서 계약 완료(초록 칩)로 바꾸고 다시 당첨으로 되돌리기 |
| 웹 목 · 등록 끝까지 `mock-record-jeju` | 「+ 신청 기록」 → 신청한 항목(2순위) → 현재 상태(신청 완료) → 「등록하기」 → 공고 상세 `/announcements/mock-record-jeju`로 돌아옴 |
| 웹 목 · 2건 `mock-record-seoul` | 「신청 기록 2건 ⌄」 → 「이 공고의 신청 기록 2건」 시트 → 종료 줄 「미선정 ⌄」 → 종료 팝오버(미선정 선택, 그 외 종료 포함) → 「취소·포기」로 바꾸니 줄 칩이 회색 「취소·포기 ⌄」로 |

- 생략·실행 불가 항목과 이유
  - 등록하고 돌아왔을 때 칩이 「+ 신청 기록」에서 진행 단계로 바뀌는 것: 목 등록(B10)이 B2 목록에 기록을 더하지 않아 웹 목에서 볼 수 없다. 같은 캐시 무효화로 바뀌는 단계 변경(진행 중 → 계약 완료 → 당첨)은 확인했다
  - 「동작 줄이기」 켠 상태, 저장 실패 토스트: 웹 목에서 켜거나 B4만 실패시킬 방법이 없어 확인하지 못했다
  - 실기기(안드로이드) 확인: 하지 않았다
- 최신 기준 브랜치 반영 여부: `origin/develop`(0bd5f68d)에서 브랜치를 땄고, 검사 직전 다시 받아 봤을 때도 같은 커밋이다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 「등록 뒤 칩 바뀜」, 「동작 줄이기」, 저장 실패 토스트는 위 이유로 화면에서 확인하지 못했다
- 남은 작업·위험
  - -821(신청 상세 없애기·종료 카드 → 공고 상세)은 이 티켓 뒤에 머지한다. -821이 `ProgressEditMenu`·`ClosedApplicationCard.tsx`를 고치므로, 이 브랜치가 쓰는 `getClosedBadge`가 그대로 남는지 -821 쪽에서 확인이 필요하다
  - 기록 목록 시트의 「+ 이 공고 신청 기록 추가」와 등록 때 신청할 주택 미리 고르기는 -805
  - 신청 관리 종료 탭 목에 카드가 하나 늘었다(`mock-record-seoul` 미선정)
- 전달 상태: 커밋·push·MR 전. 커밋 허락을 기다린다
