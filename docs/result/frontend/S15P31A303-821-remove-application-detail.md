# S15P31A303-821 — 신청 상세 화면 없애고 입구를 신청 관리·공고 상세로 돌리기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-821
- 브랜치: `feat/S15P31A303-821-remove-application-detail`
- 계획서: [S15P31A303-821-remove-application-detail.md](../../plan/frontend/S15P31A303-821-remove-application-detail.md)
- 요약: 신청 상세(07-6) 화면과 라우트를 지우고, 그 화면으로 오던 입구 6곳을 할 일 화면·공고 상세·신청 관리 진행 중 탭·홈으로 돌렸다. -803(공고 상세 신청 기록 칩)보다 먼저 만들었고, 머지는 -803 뒤에 한다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `app/applications/[applicationId].tsx` · `housingApplication/screens/ApplicationDetailScreen.tsx` | 지움. 할 일·서류 라우트(`[applicationId]/tasks.tsx`, `documents.tsx`, `documents/[requirementId].tsx`)는 남음 |
| `housingApplication/components/` `DetailHeader`·`HouseViewLink`·`NextTaskCard`·`CurrentStatusCard`·`ClosedRecordSection` | 신청 상세에서만 써서 지움 |
| `housingApplication/components/ActiveApplicationCard.tsx` | 공고 없는 직접 입력 기록은 할 일 화면을 여는 상태(다음 할 일 상자와 같은 기준)만 할 일 화면으로, 기다리기·상태 모름은 누를 수 없음 |
| `housingApplication/components/ClosedApplicationCard.tsx` | 종료 카드 → 공고 상세. 공고 없는 직접 입력은 누를 수 없음 |
| `schedule/scheduleRows.ts` | 내 신청 줄 → 공고 상세 일정 탭(`tab=schedule`). 서류 제출 줄은 찾은 신청 기록의 서류 탭, 못 찾으면 공고 상세 일정 탭 |
| `statusConfirmation/components/StatusConfirmationPrompt.tsx` | 「다른 상태예요」 → 신청 관리 진행 중 탭 |
| `multipleApplication/hooks/useMultipleApplicationEvidenceSheet.tsx` · `noticeDetail/hooks/useNoticeMultipleApplication.tsx` | 중복신청 「상태 등록·결과 등록」 → 신청 관리 진행 중 탭. 함수 이름 `openApplicationDetail` → `openApplicationStatusEdit` |
| `notification/push/notificationRoute.ts` | 서류 마감 → `tasks?tab=documents`, 신청 마감 → `tasks`, 상태 확인 → 홈(`/`) |
| `multipleApplication/hooks/useMultipleApplicationNotices.ts` | 신청 상세만 쓰던 `useApplicationNoticeLines` 지움 |
| `housingApplicationForm/components/ManualNoticeSteps.tsx` · `RecordConfirmStep.tsx` | 등록 확인 안내 「언제든지 신청 상세에서 수정할 수 있어요.」 → 「진행 단계는 언제든지 신청 관리에서 바꿀 수 있어요.」 |
| 그 밖 주석 | 신청 상세를 가리키던 주석을 새 경로로 고침(`ScheduleDayRow`·`ScheduleCalendar`·`HomeScreen`·`NotificationListScreen`·`ProgressEditMenu`·`listTab`·`ApplicationListScreen`·`documents.tsx`·`multipleApplication/types.ts`·`wording.ts`·`MultipleApplicationNoticeRow`) |

## 3. 코드

- **-803보다 먼저.** -803은 다른 세션이 진행 중이다. 그쪽이 쓸 기록 삭제 훅(`useDeleteApplication`), 종료 처리(`terminate`), `ProgressEditMenu`(종료 기록용 「그 외 종료」 포함), `DeleteConfirmDialog`, `ContractCelebrationSheet`, 목록의 `?deleted=1` 토스트 처리는 남겼다. 공고 상세 파일은 중복신청 이동 함수 이름 한 줄만 바꿨다.
- **상태를 바꾸러 가는 곳.** 홈 상태 확인 팝업과 중복신청 「상태 등록」은 그 기록의 상태를 바꾸러 가는 길이다. 지금 상태를 바꿀 수 있는 곳은 신청 관리 진행 중 카드의 「수정」이라 진행 중 탭으로 보낸다(`router.navigate`로 탭 화면을 다시 보인다). -803 뒤에는 공고 상세 기록 칩으로 바꿀 수 있다.
- **직접 입력 카드.** 처음엔 늘 할 일 화면으로 보냈지만, 「결과 발표 기다리기」처럼 볼 게 없는 상태도 들어가져 사용자 지적으로 고쳤다(11/16). 다음 할 일 상자를 누를 수 있는 기준(`isNextTaskOpenable`, -804)과 같게 할 일이 있을 때만 카드도 누를 수 있다.
- **다음 할 일 상자 누름(11/16 사용자 결정).** 할 일 화면이 없는 상자(「입주 순번 기다리기」「결과 발표 기다리기」 등)를 누르면 카드 누름이 번져 공고 상세로 갔다. 「안 넘어가기」로 정해, 이런 상자는 누름을 받아 버리고 아무 데도 가지 않는다(초점·화면 낭독기에는 잡히지 않음). 카드의 다른 빈 곳은 그대로 공고 상세로 간다.
- **「진행 단계 알려 주기」 화살표.** 글자 바로 옆에 붙던 ›를 다른 할 일처럼 상자 오른쪽 끝 화살표로 바꿨다. Figma 08 로컬 컴포넌트 「5.2/신청 카드」에 숨긴 「열기 화살표」(Chevron Right, 회색)를 더하고, 이 상태를 그린 확정 프레임 4곳에서 켜고 글자의 ›를 뺐다.
- **푸시 상태 확인 → 홈.** 상태 확인 팝업(07-5)은 홈이 앱을 켤 때 한 번 띄운다. 푸시로 앱이 새로 켜지면 팝업이 뜨지만, 이미 켜져 있고 이번 실행에 팝업을 한 번 띄웠으면 홈만 보인다(아래 위험).
- **등록 확인 안내 문구.** 신청 상세가 없어져 문구가 틀리게 됐다. 「입력 내용 수정」 화면은 없고(지금도 준비 중 토스트뿐이었다), 바꿀 수 있는 건 진행 단계라 그렇게 고쳤다. Figma 08에는 이 문구가 없어 시안은 고치지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 108개 묶음, 1213개 통과 |
| 신청 상세 주소 검색(`'/applications/[applicationId]'`, `` `/applications/${` ``) | 할 일 화면 주소만 남음 |
| 웹 목 화면(8086) | 종료 카드 → `/announcements/mock-notice-daegu`, 공고 없는 직접 입력 진행 중 카드(신청 완료 · 결과 발표 기다리기)는 링크가 아니고 눌러도 그대로, 「입주 순번 기다리기」 상자를 눌러도 신청 관리에 그대로, 「진행 단계 알려 주기」 화살표가 다른 할 일과 같은 오른쪽 끝, 옛 주소 `/applications/mock-record-1` → expo-router 기본 「Unmatched Route」 |

- 생략·실행 불가 항목과 이유:
  - 일정 달력 줄·홈 상태 확인 팝업·공고 상세 중복신청 「상태 등록」은 웹 목 화면에서 그 줄·팝업을 띄우지 못해 직접 누르지 못했다. 일정 경로·푸시 경로는 단위 테스트(`scheduleRows.test.ts`, `notificationRoute.test.ts`)로 확인했다.
  - 실기기 푸시는 확인하지 못했다.
- 최신 기준 브랜치 반영 여부: `0bd5f68d`(develop, -840 머지)에서 땄다. MR 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 아래처럼 -803 머지 전까지 비는 기능이 있다.
- 남은 작업·위험:
  - **머지 순서**: -803 전에 머지하면 종료 기록 사유 바꾸기·진행 상태로 되돌리기와 「앱에서 기록 삭제」를 할 곳이 없다. -821 MR은 -803 머지 뒤 머지한다.
  - 이미 켜진 앱에서 상태 확인 푸시를 누르면, 이번 실행에 팝업을 띄웠다면 홈만 보이고 팝업은 다시 뜨지 않는다.
  - 옛 신청 상세 주소(밖에서 저장해 둔 링크)는 「Unmatched Route」가 뜬다. 앱 안 입구와 받은 알림 목록은 새 경로를 쓴다.
  - 홈 상태 확인 팝업·중복신청 「상태 등록」은 진행 중 탭까지만 가고, 그 기록의 「수정」 팝오버를 자동으로 열지는 않는다.
- 전달 상태: 커밋·push·MR 전.
