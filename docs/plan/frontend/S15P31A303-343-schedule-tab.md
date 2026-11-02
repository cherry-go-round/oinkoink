# S15P31A303-343 — [FE][NTC·PRE] 공고 상세 일정·서류 탭 (02)

## 티켓·완료 기준

- 티켓: [S15P31A303-343](https://ssafy.atlassian.net/browse/S15P31A303-343)
- 브랜치: `feat/S15P31A303-343-schedule-tab` (-344 브랜치 위에서 분리. 앞 티켓 머지 후 develop으로 rebase)
- 완료 기준(Jira):
  - [ ] 일정이 원문 순서대로, 날짜 상태 3종(확정·추후 공지·개별 안내)이 구분되어 보인다
  - [ ] 선정 전 서류 잠김 안내와 예상 서류 목록이 보인다
  - [ ] 판정 실패·미지원이어도 탭 내용은 그대로 보인다
- 크기: 보통.

## 왜 필요한가

공고 상세 '일정·서류' 탭이 비어 있다(-197에서 범위 밖으로 둠). 명세 4.2의 주요 일정과 제출서류 미리보기를 신청 전 공고 기준으로 보여 준다.

## Figma 기준 (`06 최종 Wireframes` › `384:161`)

| 화면 | 프레임 |
| --- | --- |
| 일정·서류 (접수 단계 · 서류 잠김) | `385:246` |
| 예상 서류 미리보기 | `413:444` |
| (참고, 이번 범위 밖) 서류제출 대상자 선정 후 체크리스트 | `413:315` |

- 전체 일정: 세로 타임라인. 단계마다 아이콘·이름·날짜 줄·보조 줄. 지금 단계는 남색 원 + '진행 중' 배지 + "오늘 17:00 마감" 같은 안내.
- 내가 준비할 서류: 오른쪽에 "대상자 발표 2026.11.04". 잠김 카드 "서류제출 대상자로 선정되면 준비할 수 있어요 / 지금은 제출하지 않아도 돼요. 선정되면 내 신청 유형에 맞는 서류를 알려드려요" + "예상 서류 3가지" 목록.

## 화면 규칙

- 단계는 공고에 적힌 순서 그대로. 단계 코드: 접수 · 서류제출 대상자 발표 · 서류 제출 · 당첨자·예비입주자 발표 · 계약 · 입주 · 기타. 공고에 없는 단계는 만들지 않는다.
- 날짜 상태: 확정(`FIXED`)은 날짜(기간이면 `~`), 추후 공지(`TBD`)는 "추후 공지", 개별 안내(`INDIVIDUAL_NOTICE`)는 "개별 안내". 원문에 없는 날짜를 만들지 않는다.
- 보조 줄: 원문 문구(예: "대상자로 선정된 경우에만 제출")를 그대로.
- 진행 중: 오늘이 기간 안이면 그 단계를 진행 중으로. 마감일이 오늘이면 "오늘 HH:mm 마감", 아니면 "마감 D-n". 오늘은 기존 목 데이터와 같은 2026-10-28로 둔다(테스트 날짜 고정).
- 서류 잠김: 신청 기록이 없으면 항상 잠김 카드. 예상 서류는 목 데이터 목록을 그대로 보여 준다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/types.ts`: `NoticeScheduleStep`(코드·이름·날짜 상태·시작·끝·원문 보조 문구), `NoticeDocumentPreview`(잠김 해제 기준 문구·예상 서류 이름 목록). BE 계약(-316) 전 임시 모양.
- `frontend/src/features/announcementDetail/mocks.ts`: 제주 청년 매입임대 공고 기준 일정·예상 서류 목 데이터. '추후 공지'·'개별 안내' 단계를 하나 이상 넣는다.
- `frontend/src/features/announcementDetail/labels.ts`: 날짜 줄·진행 중·마감 문구 함수.
- `frontend/src/features/announcementDetail/api.ts`·`hooks/useNoticeSchedule.ts`: `getNoticeSchedule(noticeId)` 목. TODO(-346).
- `frontend/src/features/announcementDetail/components/schedule/`(새 폴더): `ScheduleTab`, `ScheduleTimeline`, `DocumentPreviewCard`.
- `frontend/assets/icons/`: 단계 아이콘 6종(접수·발표·서류 제출·당첨 발표·계약·입주)과 자물쇠 아이콘을 Figma에서 SVG로 내보내 추가.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: '일정·서류' 탭에 연결.
- 결과 문서: `docs/result/frontend/S15P31A303-343-schedule-tab.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`.
- 웹 미리보기(mock) → 일정이 원문 순서로, 확정·추후 공지·개별 안내가 서로 다르게 보인다. 접수 단계에 '진행 중'과 마감 안내가 보인다.
- 서류 잠김 카드와 예상 서류 목록이 보인다.
- 판정 시나리오를 '분석 실패'·'미지원'으로 바꿔도 탭 내용은 그대로다.

## 하지 않을 것

- 서류제출 대상자 선정 후 체크리스트·서류 상세(-210·-211)
- 순위별 접수일 분리 표시(목 공고에 없음. 데이터 모양만 열어 둠)
- 실제 API 연동(-346)

## 열린 질문

- 예상 서류 목록의 원천: 신청 전 공고 기준 서류를 주는 BE API가 없다. 연동(-346) 때 범위를 지영님과 정한다(지금은 목).
