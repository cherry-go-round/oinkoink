# S15P31A303-821 — 신청 상세 화면 없애고 입구를 신청 관리·공고 상세로 돌리기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-821
- 브랜치: `feat/S15P31A303-821-remove-application-detail`
- 완료 기준:
  - [ ] 신청 상세 화면과 라우트(`src/app/applications/[applicationId].tsx`)를 지운다. 할 일·서류 라우트(`[applicationId]/tasks.tsx`, `documents.tsx`, `documents/[requirementId].tsx`)는 남긴다
  - [ ] 들어오는 입구를 모두 돌린다. 돌릴 곳이 마땅치 않은 입구는 먼저 확인받는다
  - [ ] 신청 상세에만 있던 것(서류 기록 읽기 전용, 「입력 내용 수정」, 「앱에서 기록 삭제」, 계약 완료 「확인된 이력」)의 갈 곳을 정한다
  - [ ] 쓰이지 않게 된 컴포넌트를 지운다. 다른 화면이 쓰는 것은 남긴다
  - [ ] 푸시 알림으로 들어오는 경로가 깨지지 않는다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

신청 상세(07-6)에 있던 칸이 모두 다른 화면으로 옮겨졌다. 진행 단계 바꾸기·중복신청 안내는 신청 관리 카드, 다음 할 일·서류는 할 일 화면(-804·-840), 기록 칩·종료 처리·기록 삭제는 공고 상세(-803)다. 한 번 더 거치는 화면이 돼서 없애고, 들어오던 입구를 맞는 화면으로 보낸다.

## -803보다 먼저 하는 것(11/16 사용자 결정)

-803(공고 상세 신청 기록 칩)은 다른 세션이 진행 중이다. -821을 먼저 만들되 다음 두 가지를 지킨다.

- **머지 순서**: 신청 상세가 없어지면 종료 기록의 사유 바꾸기·진행 상태로 되돌리기와 「앱에서 기록 삭제」를 할 곳이 -803 전까지 없다. -821 MR은 -803이 develop에 머지된 뒤 머지한다(열린 질문 1).
- **-803이 쓸 코드는 남긴다**: 기록 삭제 훅(`useDeleteApplication`), 종료 처리(`useApplicationStatusEditor.terminate`), 진행 단계 팝오버(`ProgressEditMenu`, 종료 기록용 「그 외 종료」 포함), 삭제 확인 창(`DeleteConfirmDialog`), 계약 축하 시트(`ContractCelebrationSheet`). 공고 상세 파일(`features/noticeDetail/`)은 중복신청 줄의 이동 함수 이름 외에는 건드리지 않는다.

## 할 일 — 파일 단위

입구 돌리기(지금 develop 기준 6곳. 7번째였던 서류 체크리스트 화면은 -840에서 없어졌다)

| 입구 | 지금 | 바꿀 곳 |
| --- | --- | --- |
| `housingApplication/components/ActiveApplicationCard.tsx` 진행 중 카드 | 공고 있으면 공고 상세, 공고 없는 직접 입력은 신청 상세 | 공고 상세 그대로. 직접 입력은 할 일 화면(열린 질문 2) |
| `housingApplication/components/ClosedApplicationCard.tsx` 종료 카드 | 과거 신청 상세 | 공고 상세(Figma 08 종료 탭 확정 주석 ①). 공고 없는 직접 입력 종료 카드는 누를 수 없게(눌림 표시 없음, 같은 주석) |
| `schedule/scheduleRows.ts` 일정 달력 내 신청 줄 | 신청 상세 | 공고 상세 일정 탭(`/announcements/[id]?tab=schedule`, 11/16 결정). 서류 제출 줄은 할 일 화면 서류 탭 그대로 |
| `statusConfirmation/components/StatusConfirmationPrompt.tsx` 홈 상태 확인 팝업 「다른 상태예요」 | 신청 상세 | 신청 관리 진행 중 탭(`/applications?tab=ACTIVE`). 카드 「수정」에서 고른다(열린 질문 3) |
| `notification/push/notificationRoute.ts` 푸시 3종 | 모두 신청 상세 | 서류 마감 → 할 일 화면 서류 탭, 신청 마감 → 할 일 화면, 상태 확인 → 홈(상태 확인 팝업이 뜨는 곳)(열린 질문 4) |
| `multipleApplication/hooks/useMultipleApplicationEvidenceSheet.tsx` 중복신청 「상태 등록·결과 등록」(공고 상세 중복신청 묶음에서 씀) | 신청 상세 | 신청 관리 진행 중 탭(열린 질문 3과 같게). 함수 이름 `openApplicationDetail` → `openApplicationStatusEdit` |

신청 상세에만 있던 것

- 「앱에서 기록 삭제」 → -803 공고 상세 칩으로 간다(이 티켓에서는 옮기지 않음, 훅은 남김)
- 종료 기록 사유 바꾸기·진행 상태로 되돌리기 → -803 공고 상세 칩
- 「입력 내용 수정」 → 지금도 「준비 중이에요」 토스트뿐이라 뺀다
- 과거 기록의 서류 기록(읽기 전용) → 뺀다. 할 일 화면은 진행 중 기록만 연다
- 계약 완료 「확인된 이력」 → 값이 FE 고정이라 뺀다(열린 질문 5)

지우는 파일

- `app/applications/[applicationId].tsx`, `housingApplication/screens/ApplicationDetailScreen.tsx`
- 신청 상세에서만 쓰던 `DetailHeader.tsx`, `HouseViewLink.tsx`, `NextTaskCard.tsx`, `CurrentStatusCard.tsx`, `ClosedRecordSection.tsx`(각 테스트가 있으면 함께)
- `useApplicationNoticeLines`(신청 상세 중복신청 줄만 썼다)는 쓰는 곳이 없어지면 지운다. `useApplicationDetail`·`useReviewSubmission`은 할 일 화면이 써서 남긴다

테스트

- `scheduleRows.test.ts`(내 신청 줄 → 공고 상세 일정 탭), `notificationRoute.test.ts`(종류별 경로), 지운 컴포넌트의 테스트, `ApplicationListScreen.test.tsx`의 `openApplicationDetail` 목 이름

## 검증 — 단계 → 확인 방법

- 신청 상세를 가리키는 주소가 남지 않았다 → `grep`으로 `'/applications/[applicationId]'`, `` `/applications/${`` 검색(할 일·서류 주소만 남아야 함)
- 로컬 검사 4종 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 목 화면(8086) → 진행 중 카드·직접 입력 카드, 종료 카드(공고 있음·없음), 일정 달력 내 신청 줄·서류 제출 줄, 홈 상태 확인 팝업 「다른 상태예요」, 공고 상세 중복신청 「상태 등록」, 옛 주소 `/applications/{id}` 직접 열기(없는 화면 처리)
- 푸시 → `notificationRoute.test.ts` 단위 테스트(실기기 푸시는 확인 못 할 수 있음)

## 하지 않을 것

- 공고 상세 신청 기록 칩·종료 처리·기록 삭제(-803)
- 「입력 내용 수정」 화면(B12·B13)
- 서버 푸시 `data` 형식 바꾸기, 문서 정리(`docs/notification-policy.md`에는 알림을 눌렀을 때 열 화면이 적혀 있지 않아 고칠 곳이 없다)

## 열린 질문

없음. 11/16 사용자가 제안대로 정했다.

1. -821 MR은 -803이 develop에 머지된 뒤 머지한다.
2. 공고 없는 직접 입력 진행 중 카드는 할 일 화면으로 보낸다. 단, 기다리기 상태처럼 볼 게 없으면 누를 수 없다(다음 할 일 상자와 같은 기준, 11/16 추가).
3. 홈 상태 확인 팝업 「다른 상태예요」와 중복신청 「상태 등록·결과 등록」은 신청 관리 진행 중 탭으로 보낸다.
4. 푸시: 서류 마감 → 서류 탭, 신청 마감 → 할 일 화면, 상태 확인 → 홈.
5. 계약 완료 「확인된 이력」은 뺀다.
