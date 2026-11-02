# S15P31A303-343 — [FE][NTC·PRE] 공고 상세 일정·서류 탭 (02)

## 1. 머리말

- 티켓: [S15P31A303-343](https://ssafy.atlassian.net/browse/S15P31A303-343)
- 브랜치: `feat/S15P31A303-343-schedule-tab` (-344 브랜치 dc7a006 위에서 분리)
- 계획서: [S15P31A303-343 계획](../../plan/frontend/S15P31A303-343-schedule-tab.md)
- 한 줄 요약: 공고 상세의 '일정·서류' 탭을 Figma `385:246`대로 목 데이터로 만들었다. 전체 일정 타임라인(진행 중·마감 안내, 확정·추후 공지·개별 안내 구분)과 신청 전 서류 잠김 안내·예상 서류 목록이 보인다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | `NoticeScheduleStep`(단계 코드·날짜 상태·시작/끝 날짜·시각·시작만 정해짐·원문 보조 문구), `NoticeDocumentPreview`, `NoticeSchedule` |
| `frontend/src/features/announcementDetail/mocks.ts` | `findMockNoticeSchedule`(제주 청년 매입임대, 확정·추후 공지·개별 안내 모두 포함), `MOCK_TODAY`(2026-10-28) |
| `frontend/src/features/announcementDetail/labels.ts` | `getScheduleDateText`, `getScheduleStepState`, `getScheduleDeadlineText` |
| `frontend/src/features/announcementDetail/api.ts` | `getNoticeSchedule` — 목. TODO(-346) |
| `frontend/src/features/announcementDetail/hooks/useNoticeSchedule.ts` | 새 파일 |
| `frontend/src/features/announcementDetail/components/schedule/` | 새 파일: `ScheduleTab`, `ScheduleTimeline`, `DocumentPreviewCard` |
| `frontend/assets/icons/` | 새 파일: `schedule-receipt`·`schedule-announce`·`schedule-submit`·`schedule-winner`·`schedule-contract`·`schedule-move-in`·`lock` SVG(Figma `430:529` 등에서 내보내 아이콘 선만 남김) |
| `frontend/src/theme/spacing.ts` | `sizes.scheduleMarker`(28), `sizes.lockIcon`(20) |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | '일정·서류' 탭 연결 |

## 3. 코드

- **날짜는 원문대로**: 확정(`FIXED`)만 날짜를 쓰고(기간은 `~`, 시작만 정해졌으면 "이후"), 추후 공지(`TBD`)·개별 안내(`INDIVIDUAL_NOTICE`)는 그 표기 그대로. 날짜가 없으면 "날짜 미확인"으로 두고 만들어 넣지 않는다.
- **단계 상태**: 오늘(`MOCK_TODAY`)과 날짜를 비교해 지난 단계·진행 중·남은 단계로 나눈다. 진행 중이면 남색 점과 '진행 중' 배지, 기간이면 "오늘 17:00 마감" 또는 "마감 D-n". 확정 날짜가 아닌 단계는 항상 남은 단계로 본다. 오늘은 공고 목록·홈 목 데이터와 같은 날로 고정했고, 연동 때 실제 날짜로 바꾼다(TODO -346).
- **아이콘**: Figma 내보내기에는 배경 조각이 섞여 있어 아이콘 선만 남긴 SVG로 정리했다. 색은 회색으로 두고 `tintColor`로 진행 중(흰색)·지난 단계(남색)를 칠한다.
- **서류 잠김**: 신청 기록이 없으니 항상 잠김 카드와 예상 서류 목록. 선정 후 체크리스트(`413:315`)는 -210·-211(11/02 결정).
- **판정과 분리**: 판정 상태와 무관하게 탭이 보인다. 불러오기 실패 시 탭 자리에 '다시 시도'(공통 오류 컴포넌트 전까지 임시).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| Android 에뮬레이터(Pixel_8, Expo Go) 일정·서류 탭 | 6단계가 원문 순서로 보임. 접수에 '진행 중'·"마감 D-7", 서류제출 대상자 발표 "2026.11.13 17:00 이후", 서류 제출 보조 문구, 계약 "개별 안내", 입주 "추후 공지". 아이콘 색이 단계 상태대로 칠해짐 |
| 같은 화면 '내가 준비할 서류' | "대상자 발표 2026.11.13", 잠김 안내, 예상 서류 3가지 |
| 판정 시나리오 '분석 실패' | 히어로는 "이 공고를 분석하지 못했어요", 일정·서류 탭은 그대로 보임 |

- 생략·실행 불가 항목과 이유: 순위별 접수일 분리는 목 공고에 없어 확인하지 않았다(데이터 모양만 열어 둠). 실제 API 연동은 -346.
- 최신 기준 브랜치 반영 여부: -344 위에 쌓은 브랜치다. 작업 직후 origin/develop이 3커밋 앞서 있어, -344 머지 후 develop으로 rebase가 필요하다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(목 데이터 기준). 실제 데이터 확인은 -346.
- 남은 작업·위험: 신청 전 공고 기준 서류를 주는 BE API가 없다. 예상 서류의 원천은 -346에서 지영님과 정한다.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
