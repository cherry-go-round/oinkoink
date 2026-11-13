# S15P31A303-764 — [FE][NTC] 공고 상세 일정 탭을 점 타임라인으로 바꾸고 서류 섹션 빼기

## 1. 머리말

- 티켓: [S15P31A303-764](https://ssafy.atlassian.net/browse/S15P31A303-764)
- 브랜치: `feat/S15P31A303-764-notice-schedule-dots` (`origin/develop` a69a1d75에서 분리)
- 계획서: [S15P31A303-764-notice-schedule-dots.md](../../plan/frontend/S15P31A303-764-notice-schedule-dots.md)
- 한 줄 요약: 공고 상세 「일정·서류」 탭을 「일정」으로 바꾸고 늘 잠겨 있던 「내가 준비할 서류」 카드를 뺐으며, 타임라인을 단계별 아이콘 원에서 점 3종(지남 체크·진행 중 후광 점·예정 회색 점)으로 바꿨어요. 11/13 Figma 확정 시안(`385:246`·`413:315`) 기준이에요.

## 2. 구조

- `frontend/src/features/noticeDetail/components/schedule/ScheduleTimeline.tsx`: 점 3종 마커(`StepMarker`), 「진행 중」 배지 제거, 상태별 제목·날짜 색, 단계 사이 28
- `frontend/src/features/noticeDetail/components/schedule/ScheduleTab.tsx`: 제목 「공고 일정」, 서류 섹션 제거, 제목 아래 24
- `frontend/src/features/noticeDetail/components/schedule/DocumentPreviewCard.tsx`: 삭제
- `frontend/src/features/noticeDetail/components/DetailTabs.tsx`: 탭 라벨 「일정」
- `frontend/src/features/noticeDetail/types.ts`·`mocks.ts`·`api.ts`: `NoticeDocumentPreview`·`mockDocumentPreview`·`documentPreview` 제거. `NoticeSchedule`은 `{ schedule }`만
- `frontend/src/features/noticeDetail/hooks/useNoticeSchedule.ts`·`queryKeys.ts`·`labels.ts`·`screens/NoticeDetailScreen.tsx`: 주석의 「일정·서류」 → 「일정」(동작 변경 없음)
- `frontend/src/theme/spacing.ts`: `spacing[28]`, `sizes.scheduleMarker` 28 → 20, `sizes.scheduleMarkerDot` 10. `sizes.lockIcon` 제거
- `frontend/src/theme/colors.ts`: `scheduleHalo`(남색 15%)

## 3. 코드

- **마커 3종.** 세 상태 모두 20×20 자리를 차지해 연결선이 한 줄로 이어져요. 지남은 `textAccent` 원에 기존 `step-check.svg`(12, 흰색), 진행 중은 `scheduleHalo` 원 안에 `textAccent` 10 점, 예정은 `border` 색 10 점. Figma 후보 A~E 중 D(작은 점 + 연한 후광) 채택이에요. 아이콘 6종(`STEP_ICONS`)과 상태별 바탕·아이콘 색 표는 없앴어요.
- **배지 없음.** 「진행 중」 배지는 점·남색 제목·마감 줄이 같은 말을 해서 뺐어요. 그래서 제목 줄의 좌우 배치(`titleRow`)도 없어지고 이름·조건 배지 줄(`nameRow`)만 남아요.
- **상태별 글자 색.** 지남·진행 중 제목은 `textAccent`, 예정 제목은 `textSecondary`. 날짜는 예정만 `textMuted`. 예정 단계의 `condition` 줄은 그리지 않아요(공고 열자마자 보는 접수 전 화면이 회색 글자로 가득 차지 않게).
- **마감 줄 제거(11/13 화면 확인 때 추가).** 「오늘 17:00 마감」「마감 D-7」 줄을 빼고 날짜 줄만 남겨요. 지금 단계는 점·제목 색이 말해 주고, D-day는 공고 요약·목록 카드에 이미 있어요. `getScheduleDeadlineText`와 그 테스트를 지웠고, Figma ①②·05·05-1 시안에서도 같은 줄을 뺐어요.
- **연결선.** `divider`(#E8EBF0)에서 Figma와 같은 `border`(#E1E5EC)로. 지난 구간은 `textAccent` 유지.
- **간격.** 단계 사이 20 → 28(`spacing[28]`, 4 그리드 값 추가), 제목·날짜 사이 2 → 4, 글 위 3 → 0(20 마커와 22 줄 높이의 가운데가 맞음), 섹션 제목 아래 16 → 24.
- **원문 이름 끝 괄호(11/13 화면 확인 때 추가).** 「서류제출 대상자 발표(17:00 이후)」처럼 원문 표기 끝 괄호가 바로 아래 날짜 줄과 같은 말이면 뗀다(`stripDuplicateNameQualifier`). 시각 괄호는 날짜 줄에 시각이 있을 때만, 「(당첨자 개별 통보)」 같은 괄호는 날짜 줄이 개별 안내·추후 공지일 때만. 「서류 제출(방문)」처럼 날짜 줄에 없는 내용은 그대로. `labels.test.ts`에 세 경우를 더했어요.
- **서류 제거.** 공고 기준 서류 API가 없고(-187·-320) 서류 목록은 신청 기록 기준(B20)이라 실 API 모드에서는 이미 null이었어요. mock 전용 데이터와 타입·카드를 같이 지워 mock 모드에서도 안 보여요. `NoticeSchedule` 래퍼 타입은 hook·screen 시그니처를 건드리지 않으려고 남겼어요.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend`에서 `npm install` | develop에서 들어온 `react-native-keyboard-controller`·`expo-haptics`·`expo-clipboard`가 없어 먼저 설치. 이 변경과 무관 |
| `npm run typecheck` | 통과(오류 없음) |
| `npx eslint --no-cache src` | 통과(exit 0) |
| `npm run lint`(`expo lint`) | 실패 5건. 전부 `import/no-unresolved`(`_layout.tsx`·`SheetModal.tsx`·`HouseLikeButton.tsx`·`ComplexExplorer.tsx`·`DepositSlider.tsx`의 새 패키지). 이 변경에서 손대지 않은 파일이고 `--no-cache`로는 통과해 린트 캐시·resolver 환경 문제로 봄. 설치 때 `unrs-resolver` install script가 allow-scripts에 막힌 것이 원인일 수 있음 |
| `npm test` | 91 suites · 996 tests 통과. develop rebase 뒤 92 suites · 1000 tests 통과 |
| `npx jest src/features/noticeDetail/labels.test.ts` | 괄호 떼기 추가 뒤 102 tests 통과, 마감 줄 제거 뒤 101 tests 통과. 바뀐 파일 `eslint --no-cache`·`npm run typecheck` 통과 |
| 내장 브라우저 웹 mock(8086, 375×812) 접수 단계 | `/announcements/jeju-youth-purchase` 일정 영역: 탭 「일정」, 제목 「공고 일정」, 청약 접수만 후광 점 + 남색 제목, 나머지 회색 점·회색 제목·옅은 날짜, 「대상자로 선정된 경우에만 제출」 줄 없음, 배지·마감 줄 없음. 「서류제출 대상자 발표」「계약 체결」로 끝 괄호 떨어짐. Figma `385:246`과 같음 |
| 같은 화면, mock `asOf`를 2026-11-18로 잠시 바꿈 | 청약 접수·대상자 발표 남색 체크 + 남색 연결선, 서류 제출 후광 점 + 남색 제목 + 조건 줄, 이후 회색 점. Figma `413:315`와 같음. 확인 후 `asOf`를 2026-10-28로 되돌림(diff 없음) |

- 생략·실행 불가 항목과 이유: 접수 방법별 탭(인터넷·현장)이 있는 mock 공고(`lh-wonjong-national-waitlist`)는 화면으로 열어 보지 않았어요. 탭·배지 코드는 손대지 않았고 테스트가 통과해요. Android 실기기 확인은 범위 밖(모션 없음).
- 최신 기준 브랜치 반영 여부: `origin/develop` a69a1d75에서 분리. 결과 작성 시점 `git fetch`에 develop 커밋 6개가 더 있어 커밋 뒤 `git rebase origin/develop`로 반영하고, 겹치는 파일이 있으면 검사를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - `npm run lint`가 이 변경과 무관한 5건으로 실패해요. CI의 lint 단계가 같은 resolver를 쓰면 통과하겠지만, 로컬에서는 `npx eslint --no-cache src`로 확인했어요.
  - `assets/icons/schedule-*.svg`·`lock.svg`는 더 이상 쓰는 곳이 없어요. 파일 정리는 별도 티켓.
- 전달 상태: 코드·문서 커밋 뒤 `origin/develop` 8d456344로 rebase. 괄호 떼기·마감 줄 제거는 별도 커밋. push·MR은 허락 후 진행, 머지는 사람이.
