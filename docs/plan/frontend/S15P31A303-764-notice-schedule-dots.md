# S15P31A303-764 — [FE][NTC] 공고 상세 일정 탭을 점 타임라인으로 바꾸고 서류 섹션 빼기

## 티켓·완료 기준

- 티켓: [S15P31A303-764](https://ssafy.atlassian.net/browse/S15P31A303-764)
- 브랜치: `feat/S15P31A303-764-notice-schedule-dots` (`origin/develop` a69a1d75에서 분리, -730 도메인 용어 정리 머지 포함)
- 완료 기준:
  - [ ] 탭 이름 「일정·서류」 → 「일정」, 섹션 제목 「전체 일정」 → 「공고 일정」
  - [ ] 「내가 준비할 서류」 섹션·`DocumentPreviewCard`·`documentPreview` 타입·mock 제거(mock 모드에서도 안 보임)
  - [ ] 타임라인 점: 지남 = accent 채움 20 + 흰 체크, 진행 중 = accent 10 점 + accent 15% 후광 20, 예정 = border 색 10 점. 연결선은 지난 구간 accent·나머지 border
  - [ ] 「진행 중」 배지 없음. 제목 body14Bold(지남·진행 중 accent, 예정 secondary), 날짜 caption12Regular(예정은 textMuted), 단계 사이 28, 제목 아래 24
  - [ ] 예정 단계의 보조 설명 줄(`condition`)은 표시하지 않음. 진행 중 단계의 마감 줄(「오늘 17:00 마감」「마감 D-3」)은 유지
  - [ ] 접수 방법별 탭(인터넷·현장)·순위 배지·서버 기준 시각(asOf) 계산은 그대로
  - [ ] 웹 mock(375)에서 접수 단계·서류 제출 단계 화면을 Figma `385:246`·`413:315`와 대조

크기: 보통. 화면 1개(일정 탭)의 컴포넌트 2개 수정, 1개 삭제, 토큰 3개 추가.

## 왜 필요한가

- 「내가 준비할 서류」 잠김 카드는 공고 기준 서류 API가 없고(-187·-320) 서류 목록은 신청 기록 기준(B20, 08 신청 관리)으로 정리돼 공고 상세에서는 풀릴 날이 없다. 실 API 모드에서는 이미 null이라 안 보이는데 탭 이름만 「서류」를 달고 있다.
- 단계마다 다른 아이콘 원(연필·확성기·서류·트로피)은 단계 이름이 이미 분명해 뜻을 더하지 않고 화면만 무겁게 한다. 11/13 Figma에서 점 3종으로 확정했다(05-3 ③ 검토 기록에 후보 A~E, D 채택).
- 공고 상세는 "공고가 뭔지", 신청 관리는 "내가 뭘 했고 뭘 해야 하는지"로 역할을 가른다. 공고 상세 일정은 내 신청 상태(신청 완료 등)를 표시하지 않는다.

## 할 일 — 파일 단위

- `frontend/src/theme/spacing.ts`: `spacing[28]` 추가(4 그리드 값, 단계 사이). `sizes.scheduleMarker` 28 → 20, `sizes.scheduleMarkerDot` 10 추가. `sizes.lockIcon` 제거(서류 카드 전용).
- `frontend/src/theme/colors.ts`: `scheduleHalo: 'rgba(25, 36, 77, 0.15)'` 추가(진행 중 점 후광, Figma accent 15%).
- `frontend/src/features/noticeDetail/components/DetailTabs.tsx`: 탭 라벨 `일정·서류` → `일정`.
- `frontend/src/features/noticeDetail/components/schedule/ScheduleTimeline.tsx`:
  - `STEP_ICONS`·`MARKER_COLORS`·`Badge` 「진행 중」 제거.
  - 마커를 상태별 3종으로: `done` = accent 20 원 + `step-check.svg`(흰색 tint), `current` = 후광 20(`scheduleHalo`) 안에 accent 10 점, `upcoming` = border 색 10 점(20 자리 안 가운데).
  - 연결선 `colors.divider` → `colors.border`(Figma border/default), 지난 구간은 accent 유지.
  - 제목 색: `done`·`current` accent, `upcoming` secondary. 날짜 색: `upcoming` textMuted, 그 외 secondary.
  - `condition` 줄은 `upcoming`이 아닐 때만. `deadlineText`는 지금처럼 `current`만(라벨 함수가 이미 그렇게 준다).
  - `content.paddingTop` 3 → 0(20 마커와 22 줄 높이 가운데 맞춤), `contentGap.paddingBottom` 20 → 28.
  - 주석의 Figma 참조를 `385:246`(11/13 점 타임라인)으로.
- `frontend/src/features/noticeDetail/components/schedule/ScheduleTab.tsx`: 제목 「공고 일정」, 섹션 gap 16 → 24, 서류 섹션·`documentHeader`·`unlockLabel` 스타일·`DocumentPreviewCard` import 제거. 주석을 「일정 탭」으로.
- `frontend/src/features/noticeDetail/components/schedule/DocumentPreviewCard.tsx`: 삭제.
- `frontend/src/features/noticeDetail/types.ts`: `NoticeDocumentPreview` 제거, `NoticeSchedule`에서 `documentPreview` 제거(주석도 「일정 탭」으로).
- `frontend/src/features/noticeDetail/mocks.ts`: `mockDocumentPreview`와 타입 import 제거.
- `frontend/src/features/noticeDetail/api.ts`: `getNoticeSchedule`이 `{ schedule }`만 돌려주게, `mockDocumentPreview`·`isMockApi` 분기 제거(다른 곳에서 안 쓰면 import도).
- `frontend/src/features/noticeDetail/hooks/useNoticeSchedule.ts`, `queryKeys.ts`, `screens/NoticeDetailScreen.tsx`, `labels.ts`: 주석의 「일정·서류」를 「일정」으로. 동작 변경 없음.
- `docs/result/frontend/S15P31A303-764-notice-schedule-dots.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 타입·린트·테스트 → `frontend`에서 `npm run typecheck`, `npm run lint`, `npm test` 각 1회. 삭제한 타입·mock을 참조하는 곳이 남지 않았는지 typecheck로 확인.
- 화면 대조 → 내장 브라우저 `frontend-web-mock`(8083, 375 폭)으로 공고 상세 일정 탭을 열어 Figma `385:246`(접수 단계)과 비교. mock의 asOf를 서류 제출 기간으로 바꿔 `413:315`(지남 체크·진행 중 후광·연결선 accent)도 확인. 캡처를 결과 문서에 남긴다.
- 서류 섹션 → mock 모드에서도 「내가 준비할 서류」가 없고 탭이 「일정」인지 확인.
- 접수 방법별 탭 → mock 공고 중 인터넷·현장 접수일이 다른 공고에서 탭과 순위 배지가 그대로 나오는지 확인.
- 실제 폰 미리 보기(`--android`)는 쓰지 않는다(폰 연결 시 Expo Go를 바꿀 수 있음).

## 하지 않을 것

- 신청 관리(08)의 서류 체크리스트·진행 타임라인은 건드리지 않는다. 마커를 공용 컴포넌트로 뽑는 것도 신청 관리가 같은 모양을 쓰게 될 때 한다.
- `assets/icons/schedule-*.svg`·`lock.svg`는 지우지 않는다(다른 화면에서 쓸 수 있고, 파일 삭제는 별도 정리 때).
- 날짜 형식(`2026.10.26 10:00`)·요일 표시는 바꾸지 않는다. 신청 관리·일정 달력과 같은 형식을 유지한다.
- `NoticeSchedule` 래퍼 타입은 유지한다(hook·screen 시그니처 변경을 피함). 필드가 하나뿐이라 나중에 `ScheduleResponse`로 합칠 수 있다.
- 타임라인 모션은 넣지 않는다.

## 열린 질문

- 없음. 단계 사이 28은 4 그리드 값이라 `spacing[28]`로 추가한다(기존 24·32 사이).
