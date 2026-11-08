# S15P31A303-209 — [FE][APP] 과거 신청 상세·기록 관리 구현

## 1. 머리말

- 티켓: [S15P31A303-209](https://ssafy.atlassian.net/browse/S15P31A303-209)
- 브랜치: `feat/S15P31A303-209-closed-application-detail`
- 계획서: [S15P31A303-209-closed-application-detail.md](../../plan/frontend/S15P31A303-209-closed-application-detail.md)
- 한 줄 요약: 종료 카드를 누르면 과거 신청 상세가 열린다. 확인된 이력·서류 체크 기록(읽기 전용)을 보이고, 앱 기록 삭제(B7) 뒤 종료 탭과 토스트로 돌아간다. mock 모드에서도 같은 흐름이다.

## 2. 구조

- `frontend/src/features/application/`
  - `api.ts`: `deleteHousingApplication` — B7
  - `mocks.ts`: B7 처리(종료 기록만 삭제, 진행 중이면 409 `APPLICATION_NOT_CLOSED`)
  - `hooks/useApplicationDetail.ts`: `useDeleteApplication`
  - `hooks/useHousingApplications.ts`: 종료 사유에 「그 외 종료」(`OTHER`)도 받는다
  - `components/ClosedRecordSection.tsx`(새 파일): 확인된 이력·서류 체크 기록·입력 내용 수정·앱에서 기록 삭제
  - `components/CurrentStatusCard.tsx`: 종료 기록이면 「종료」+사유 배지, 종료용 팝오버 선택지, 같은 값이면 저장하지 않음
  - `components/ClosedApplicationCard.tsx`: 누르면 상세로. `getClosedBadge`를 내보내 상세와 같이 쓴다
  - `screens/ApplicationDetailScreen.tsx`: B3 `completed`면 과거 신청 상세(제목 「과거 신청 상세」), 삭제 확인 창, 토스트
  - `screens/ApplicationListScreen.tsx`: 삭제 뒤 「앱 기록을 삭제했어요.」 토스트
- 공용으로 옮김(`git mv`)
  - `features/announcementDetail/components/Toast.tsx` → `components/Toast.tsx`
  - `features/additionalQuestions/components/DeleteConfirmDialog.tsx` → `components/DeleteConfirmDialog.tsx`. 작은 안내 한 줄(`note`)을 더했다
  - import만 바꾼 파일: `AnnouncementDetailScreen.tsx`, `PeriodQuestion.tsx`, `HouseholdMemberQuestion.tsx`
- `components/ProgressEditMenu.tsx`: 종료 기록용 「그 외 종료」·「현재 상태 모름」 줄(`onOtherClose`)과 골라 둔 종료 사유(`selectedReason`). 넘기지 않으면 지금과 같다
- `api/mocks/index.ts`: `DELETE /me/housing-applications/{id}` 연결

## 3. 코드

- **같은 라우트에서 나누기:** B3 하나가 진행 중·종료를 모두 내리므로(명세 B3) `/applications/{id}` 하나에서 `completed`로 화면을 나눴다. 진행 단계를 바꿔 종료↔진행 중이 되면 같은 화면이 그 자리에서 바뀐다.
- **확인된 이력:** 명세 「신청 관리 FE 고정 항목」대로 계약 완료로 종료한 기록만 보인다(계약 완료 이력 있음 / 실제 계약일 미입력 / 종료 사유). 미선정·취소·포기는 칸 없이 상태 배지만(결정 3).
- **서류 체크 기록:** 「서류 준비 n / m · 읽기 전용」. 값은 -208과 같이 B17의 mock 전용 `documentProgress`(TODO -382)다.
- **진행 단계 수정(종료 기록):**
  - Figma `1060:3238`대로 「그 외 종료」·「현재 상태 모름」이 더 있다. 계약 완료로 종료한 기록은 「계약 완료」가 골라진 채로 연다.
  - 고른 값이 지금과 같으면 저장하지 않는다. 진행 중 상세도 같은 규칙을 쓰게 됐다.
  - 진행 상태를 고르면 B4 진행 상태를 보내고, mock은 진행 중으로 되돌린다(결정 2). 이미 종료한 기록의 사유만 바꾸면 화면에 남는다.
- **삭제:** 확인 창 문구는 명세 B7 FE 고정 문구에 Figma 안내 한 줄을 더했다.
  - 성공하면 지운 기록의 상세·다음 할 일 캐시를 지운다. 다시 부르면 404이기 때문이다.
  - 그다음 목록을 다시 받고 종료 탭에 토스트를 띄운다.
  - 마지막 기록이면 -206의 종료 0건 화면이 보인다.
- **입력 내용 수정:** 수정 화면(B12·B13)이 없어 「입력 내용 수정은 준비 중이에요.」 토스트만 띄운다(결정 1).
- **공용 이동:** 토스트와 삭제 확인 창이 두 기능에서 쓰이게 되어 `components/`로 옮겼다. -206에서 진행 단계 표를 옮긴 것과 같은 이유(기능끼리 서로 import하지 않기)다. 삭제 확인 창 공용화는 계획서에 더해 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공 |
| `npm run typecheck` (`frontend/`) | 이번 변경 파일은 오류 없음. 오류는 추적하지 않는 기존 중복 파일(`* 2.ts`·`* 3.ts`)에서만 난다 |
| `npm run format:check` (`frontend/`) | 이번 변경 파일은 통과. 추적하지 않는 기존 파일 `announcementDetail/types 3.ts`만 경고 |
| `npm test` (`frontend/`) | 43개 스위트, 588개 테스트 통과(B7·되돌리기 mock 테스트 포함) |
| 웹 mock(375×812) 완료 기준 1 | 계약 완료 기록: 「종료」+계약 완료 배지, 확인된 이력 3줄. 미선정·취소·포기: 사유 배지, 이력 칸 없음 |
| 웹 mock 완료 기준 2 | 「입력 내용 수정」 → 준비 중 토스트, 「앱에서 기록 삭제」 → 확인 창(Figma `986:2323` 문구) |
| 웹 mock 완료 기준 3 | 종료 기록 3건을 차례로 삭제. 첫 삭제 뒤 종료 탭 + 「앱 기록을 삭제했어요.」 토스트(Figma `998:2578`과 같은 모양), 마지막 삭제 뒤 「종료된 신청이 없어요」 |
| 웹 mock 완료 기준 4 | 「서류 체크 기록 · 서류 준비 0 / 8 · 읽기 전용」 |
| 웹 mock 진행 단계 수정 | 종료 기록 팝오버에 「그 외 종료」·「현재 상태 모름」, 계약 완료가 골라진 채로 열림. 같은 값을 다시 골라도 저장 안 함 |
| 종료 카드 탭 | 카드 본문을 누르면 과거 신청 상세로 이동 |

- 생략·실행 불가 항목과 이유:
  - 실제 BE: mock 모드만 확인했다. 로그인이 필요하고 로컬 BE를 띄우지 않았다.
  - iOS·Android는 확인하지 않았다.
  - 마지막·두 번째 삭제 뒤 토스트는 스크린숏(삭제 2초 뒤)에 남아 있지 않았다. 토스트가 2초 뒤 사라지는 시간과 겹친다. 첫 삭제(1초 뒤)에서는 확인했다.
  - 공용으로 옮긴 토스트(공고 상세)와 삭제 확인 창(추가 질문)은 화면에서 다시 열어 보지 않았다. 바뀐 것은 import 경로와 선택 prop 하나이고 typecheck·lint로 확인했다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`에 앞선 커밋이 없다(0개).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(mock 기준). 단, 완료 기준 2의 「수정 흐름」은 진입 버튼과 준비 중 안내까지다(결정 1).
- 남은 작업·위험:
  - 입력 내용 수정 화면(B12·B13) 담당 티켓이 없다. 새 티켓이 필요하다.
  - BE 확인: 종료 기록에 B4 진행 상태를 보내면 다시 진행 중(`completed: false`)이 되는지 명세에 없다.
  - 서류 진행 값은 -382 API가 생기면 바꾼다.
  - 실제 BE(B3·B4·B7) 연동 확인
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
