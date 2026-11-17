# S15P31A303-840 — 할 일 화면 할 일·서류 탭과 서류 제출 완료 표시

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-840
- 브랜치: `feat/S15P31A303-840-task-document-tabs`
- 완료 기준:
  - [ ] 할 일 화면 머리: 상태 배지 + 굵은 공고명(얇은 「공고명 · 상태」 줄 대체)
  - [ ] 서류가 있는 할 일 화면(서류 제출 대상·당첨 먼저 공고의 당첨·당첨)에 「할 일 | 서류 n/m」 탭. 서류 탭은 그 단계 서류만, 준비 요약 + 묶음 없는 한 목록(마이데이터로 대체 서류 맨 아래, 구분선 없음, 체크 칸 세로 가운데) + 「해당하는 경우 제출 · n개」 접기·펼치기(조건별, Chevron 아이콘)
  - [ ] 서류 체크리스트 화면의 「제출했어요」를 없애고 서류 탭으로 합친다. 일정 달력 내 신청 「서류 제출」 줄과 서류 상세 뒤로 가기는 서류 탭으로 간다
  - [ ] 「지금 할 일」은 하나만: 당첨은 기한이 안 지난 것 중 가장 빠른 것, 물색형은 「입주할 주택 찾기」. 나머지는 이후 할 일. 진행 단계 바꾸라는 안내 문구·물색형 「지원 한도·조건 보기」 링크를 뺀다
  - [ ] 마감 줄은 마감만, 방법은 따로 한 줄(넘치면 말줄임). 이후 할 일 점은 공고 상세 일정 탭과 같은 회색. 「공고 원문에서 확인 · 공고 원문 보기 ›」 → 「공고문에서 확인하기 ›」
  - [ ] 「제출했어요」 뒤: 할 일 화면 배지·진행 중 카드 배지·진행 막대 칸이 「서류 제출 완료」. 「발표되면 결과를 알려 주세요」 제거, 「제출 기록 취소」는 화면 아래 가운데 링크
  - [ ] 진행 중 카드 다음 할 일 문구는 B2 `nextTaskGuide`(-837)가 있으면 그것으로, 없으면 지금처럼 상태로 정한다
  - [ ] 서류 상세: 마이데이터 가능 서류에 「마이데이터로 대체」 버튼(누르면 저장하고 서류 탭으로)
  - [ ] 종료 기록 진행 단계 팝오버에서 「현재 상태 모름」 제거
  - [ ] 움직임은 Figma 주석대로(탭 전환·체크·펼치기·제출), 동작 줄이기 설정 존중
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

-804로 만든 할 일 화면과 따로 있는 서류 체크리스트 화면을 11/16 Figma 확정안(08 「APP-02 진행 중 · 다음 할 일 → 할 일 화면 · 확정 (11/16)」 `2829:6848`)에 맞춘다. 지금은 서류를 보려면 화면을 한 번 더 넘어가야 하고, 카드 문구·상자 줄·안내 문구가 실제 상태와 어긋나는 곳이 있다(「제출했어요」 뒤에도 「서류 제출하기」, 당첨 먼저 공고에서 「계약 준비하기」를 누르면 「서류 제출하기」, 마감 줄이 methodText 원문으로 길어짐). -837(B2 `nextTaskGuide`)이 develop에 들어와 카드 문구도 맞출 수 있다.

## 할 일 — 파일 단위

할 일 화면
- `features/housingApplication/screens/NextTaskScreen.tsx`: 머리(배지+공고명), 탭(서류가 있을 때만), 탭별 내용, 공통 하단 버튼. `?tab=documents`로 서류 탭을 바로 연다. 「제출 기록 취소」를 화면 아래 가운데 링크로. 물색형 체크리스트(`useHouseSearchChecklist`)·지원 한도 링크 사용을 뺀다
- `features/housingApplication/components/TaskTabs.tsx`(새로): 「할 일 | 서류 n/m」 두 탭. 모양은 `ApplicationTabs`(Figma 5.2/신청 탭)와 같게, 밑줄은 reanimated로 200ms 이동, 동작 줄이기면 바로
- `features/housingApplication/components/NowTaskBox.tsx`: 할 일 한 개만, 마감 줄과 방법 줄(1줄 말줄임) 분리, 서류 줄·막대·체크·링크 제거
- `features/housingApplication/nextTaskScreen.ts`: 「지금 할 일」 고르기(당첨: 기한이 안 지난 것 중 가장 빠른 것, 물색형: `HOUSE_SEARCH`), 나머지를 이후 할 일로. 진행 단계 안내 문구(`getNowTaskNote`) 제거
- `features/housingApplication/nextTaskGuide.ts`: 「발표되면 결과를 알려 주세요」·진행 단계 수정 안내 문구 정리
- `features/housingApplication/components/UpcomingTaskList.tsx`: 점·선을 일정 탭(`ScheduleTimeline` dotUpcoming·connector)과 같은 색·크기로, 「공고문에서 확인하기 ›」 문구

서류 탭(서류 체크리스트 합치기)
- `features/documentCheck/components/DocumentChecklistPanel.tsx`(새로): `DocumentChecklistScreen` 본문을 옮긴 서류 탭 내용. 준비 요약 + 한 목록 + 「해당하는 경우 제출 · n개」(접힘 기본, Chevron down/up 아이콘, 펼치면 조건별). 줄의 「공고문에서 확인하기 ›」·준비 전/완료 칩·묶음 테두리·구분선과 「모두 내는 서류만 세요…」 문구 제거, 줄 위아래 여백 8, 체크 칸 세로 가운데
- `features/documentCheck/checklist.ts`: 한 목록 정렬(일반 → 마이데이터로 대체 맨 아래), 서류 설명을 출처·방법으로(「공고에서 제출하도록 한 서류예요」 대신)
- `features/documentCheck/screens/DocumentChecklistScreen.tsx`·`app/applications/[applicationId]/documents.tsx`: 화면을 없애고 라우트는 할 일 화면 `?tab=documents`로 넘긴다(옛 주소·딥링크 보호)
- `features/documentCheck/screens/DocumentDetailScreen.tsx`·`hooks/usePrepareDocument.ts`: 마이데이터 가능 서류에 「마이데이터로 대체」(Light 버튼) 추가, 저장(B16 `REPLACED_BY_MYMY`) 뒤 뒤로 가기. 이미 대체면 버튼 하나 「마이데이터로 대체함」(누를 수 없음)
- `features/schedule/scheduleRows.ts`: 내 신청 「서류 제출」 줄 → 할 일 화면 `?tab=documents`

서류 제출 완료·카드 문구
- `features/housingApplication/types.ts`·`api.ts`·`mocks.ts`: B2 항목에 `nextTaskGuide`(없을 수 있음)
- `features/housingApplication/nextTask.ts`: `nextTaskGuide`가 있으면 그 안내 문구, 없으면 지금처럼 상태로
- `utils/statusFlow.ts`(또는 housingApplication 안 작은 함수): 「서류제출 대상 + 안내 `WAIT_RESULT_ANNOUNCE`」면 보이는 이름 「서류 제출 완료」. `ActiveApplicationCard`(홈 카드도 같은 부품)·`StatusSteps`·할 일 화면 배지가 이 함수를 쓴다
- `components/ProgressEditMenu.tsx`: 종료 기록용 「현재 상태 모름」 줄 제거

움직임(Figma 주석 ①~⑤)
- 탭 밑줄 200ms·내용 150ms 교차 페이드, 체크 칸 120~160ms·요약 막대 250ms, 「해당하는 경우 제출」 높이 220ms·화살표 회전 200ms, 제출 뒤 상자·배지 150ms 교차 페이드. reanimated `useReducedMotion`이면 바로 바꾼다
- (11/16 추가, 사용자 요청) 신청 관리 세 탭 화면: Figma 08 세 탭 확정 섹션에 주석 ①~⑤를 달고 그대로 넣는다. 세 탭 밑줄·내용 페이드(`ApplicationTabs`·`ApplicationListScreen`), ⋮·진행 단계 수정 팝오버 열고 닫기(`ProgressEditMenu`·`SavedHouseMenu`), 종료·삭제한 카드 빠지기(`useHousingApplications`의 `terminate` 저장 결과 콜백), 진행 막대 칸 채움

테스트
- `nextTask.test.ts`·`nextTaskScreen.test.ts`·`nextTaskGuide.test.ts`·`documentCheck/checklist.test.ts`·`schedule` 경로 테스트를 새 규칙에 맞게 고치고 더한다(안내 코드 우선 문구, 서류 제출 완료 이름, 당첨 지금 할 일 고르기, 목록 정렬, 달력 서류 제출 경로)

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `npm run test`(frontend)
- 로컬 검사 4종 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`
- 웹 목 화면 → `frontend-web-mock`(8083)에서 진행 중 카드 → 할 일 화면(서류 제출 대상·당첨·물색형), 서류 탭 체크·펼치기, 「제출했어요」 → 「서류 제출 완료」·카드 문구, 「제출 기록 취소」, 서류 상세 「마이데이터로 대체」, 일정 달력 서류 제출 줄 → 서류 탭, 옛 주소 `/applications/{id}/documents` → 서류 탭
- 동작 줄이기 → 웹은 OS 설정으로 확인할 수 있는 만큼만, 실기기는 시간이 되면

## 하지 않을 것

- 신청 상세 화면 없애기와 입구 돌리기, 종료 카드 → 공고 상세(-821, -803 뒤)
- 공고 상세 신청 기록 칩·「기록 삭제」 정리(-803, ②번 세션)
- B2 서버 쪽(-837 완료)
- 물색형 할 일 서버 저장, 사람별 서류 체크 펼치기(명세상 안 함)
- 신청 기록 등록의 「잘 모르겠어요」(상태 모름) 선택지 정리

## 열린 질문

없음. 처음 두 질문은 11/16 「구현 시작」 때 추천안으로 진행했다.

- 신청 상세(-821에서 없앨 예정)의 서류 체크 입구도 서류 탭으로 보낸다
- 홈 「내 공고」 카드는 같은 부품이라 「서류 제출 완료」·카드 문구가 같이 바뀐다
