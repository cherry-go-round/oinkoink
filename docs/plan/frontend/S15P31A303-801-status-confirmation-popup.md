# S15P31A303-801 — 지난 일정 결과 확인을 가운데 팝업으로 바꾸고 문구 다듬기

## 티켓·완료 기준

- 티켓: [S15P31A303-801](https://ssafy.atlassian.net/browse/S15P31A303-801)
- 브랜치: `feat/S15P31A303-801-status-confirmation-popup` (`origin/develop` `e305c9ea`에서 분리, worktree `.claude/worktrees/S15P31A303-801`)
- 디자인: Figma 08 신청 관리 「PRE-04·APP 07-5 지난 일정 결과 확인 · 확정 (11/14 새 버전 · 가운데 팝업)」 화면 ①~⑧, 모션 주석 ①~⑧
- 완료 기준:
  - [ ] 홈 주요 콘텐츠가 그려진 뒤 150~250ms 안에 가운데 팝업이 뜬다(B18 응답이 더 늦으면 응답 직후). 딤 0→45% 140ms, 팝업 opacity 0→1·scale 0.97→1 200ms ease-out
  - [ ] 팝업 틀은 기존 가운데 팝업과 같다(너비 311, 모서리 20, 여백 28/24/20/24, 제목 Title/18 Bold). ×·머리 줄·설명 문장 없음
  - [ ] 순서: (여러 건이면 n/N) → 질문 → 공고명·지난 일정 두 줄 → 답 버튼(Button light, 높이 52) → 「오늘은 그만 보기 | 이 일정은 다시 묻지 않기」
  - [ ] 질문·답 문구 5종(서류제출 대상자 발표 / 당첨자 발표 일반·물색형 / 서류 제출 마감 / 계약 예정일)
  - [ ] B18의 저장하지 않는 답(NONE)은 그리지 않는다
  - [ ] 배경을 눌러도 닫히지 않고, 안드로이드 뒤로 가기는 저장 없이 남은 건까지 닫는다
  - [ ] 답을 누르면 그 답만 남색(Button dark), 나머지는 비활성. 「처리 중…」·로딩 화면 없음. 실패하면 되돌리고 토스트
  - [ ] 여러 건은 같은 팝업 안에서 내용만 바꾼다(±14, 180ms, 높이도 같이 변경)
  - [ ] 마지막 건까지 끝나 닫힐 때 하나라도 저장했으면 「신청 상태를 업데이트했어요」 토스트 한 번(상태 고르기로 넘어갈 때는 제외)
  - [ ] 「동작 줄이기」가 켜져 있으면 이동·크기 변화 없이 페이드만
  - [ ] questions.test.ts 수정, frontend 검사 통과, 웹 목 화면 확인

## 왜 필요한가

지금 07-5는 홈 진입과 함께 바텀시트로 올라와 홈의 일부처럼 보이고 습관적으로 쓸어 닫히기 쉽다. 답에 따라 신청 상태가 바뀌는 질문이라 홈을 먼저 보여 준 뒤 가운데 팝업으로 분명하게 묻는다. 「아직 몰라요」·설명 문장이 답을 고르는 데 도움이 안 되고 팝업만 길게 해서 뺀다(11/14 확정).

## 할 일 — 파일 단위

- `frontend/src/features/statusConfirmation/questions.ts`
  - `QUESTIONS`에서 `description`을 없애고 질문을 새 문구로 바꾼다. 당첨자 발표는 `item.statusFlow === 'HOUSING_SEARCH'`이면 「선정 결과가 어떻게 나왔나요?」, 아니면 「당첨 결과가 어떻게 나왔나요?」.
  - 답 문구: `DOCUMENT_TARGET` 선정됐어요, 서류제출 대상자 발표의 `NOT_SELECTED` 선정되지 않았어요(지금 「대상이 아니에요」), `RESERVE` 예비입주자로 선정됐어요, `NOT_SUBMITTED` 제출하지 않았어요, `CHANGE_STATUS` 계약하지 않았어요. 나머지는 그대로.
  - `laterAnswer`(NONE)를 없애고 NONE 답은 버린다. `NOT_YET`·「아직이에요」 문구도 지운다. 저장하는 답이 하나도 없으면 지금처럼 그 건은 묻지 않는다.
- `frontend/src/features/statusConfirmation/questions.test.ts`: 위 문구·물색형 분기·NONE 제외·`description`/`laterAnswer` 제거에 맞춰 고친다.
- `frontend/src/features/statusConfirmation/components/StatusConfirmationSheet.tsx` → `StatusConfirmationPopup.tsx`로 바꾼다(시트 삭제, 새 파일).
  - `Modal transparent animationType="none"` + 직접 만든 딤·팝업 애니메이션. 딤 `Pressable`은 두지 않는다(눌러도 안 닫힘). `onRequestClose`(뒤로 가기) = 저장 없이 전부 닫기.
  - 틀은 `ContractCompletePopup`과 같은 `sizes.popupSideInset`(32)·모서리 20·여백 28/24/20/24. 진행 표시(`n/N`, 2건 이상일 때만) → 질문(Title/18 Bold) → 공고명(Body/14 Bold)·지난 일정(Body/14 Regular 회색) → 답 `Button size="medium"` light 세로 목록(간격 8) → 숨김 줄.
  - 답을 누르면 그 답만 `variant="dark"`, 나머지 `isDisabled`. 저장이 끝나면 다음 건 또는 닫기. 실패하면 원래대로 + 팝업 안 `Toast` 「저장하지 못했어요. 다시 눌러 주세요」.
  - 질문 전환: 지금 내용 x 0→−14·opacity 1→0(90ms) 뒤 다음 내용 x +14→0·opacity 0→1(90ms), 합 180ms. 높이는 같은 180ms 동안 `Animated` 높이(측정한 내용 높이)로 바꾼다.
  - 등장·닫힘: 딤 0→0.45 140ms, 팝업 opacity·scale 0.97→1 200ms ease-out / 닫힘 140ms ease-in 뒤 `onClose`.
  - `useReduceMotion()`이 켜져 있으면 scale·x 이동 없이 opacity만.
- `frontend/src/features/statusConfirmation/components/StatusConfirmationPrompt.tsx`
  - `isHomeReady` prop을 받는다. 홈이 준비되고 B18 질문이 있을 때 200ms 뒤 팝업을 연다(B18이 더 늦게 오면 오는 즉시).
  - 팝업이 닫힐 때 저장한 건이 하나라도 있으면 홈에 `Toast` 「신청 상태를 업데이트했어요」(2초). `STATUS_SHEET` 답으로 신청 상세로 갈 때는 토스트 없이 지금처럼 이동.
- `frontend/src/features/home/screens/HomeScreen.tsx`: `<StatusConfirmationPrompt isHomeReady={…} />`. 접수 현황(`countsQuery`)·공고 일정(`schedulesQuery`)이 둘 다 성공 또는 실패로 끝났을 때를 준비로 본다.
- `frontend/src/features/statusConfirmation/mocks.ts`: 목에 물색형 신청이 있으면 `HOUSING_SEARCH` 당첨자 발표 규칙(`HOUSING_SELECTED`·`NOT_SELECTED`·`NOT_YET`)을 더해 웹 목에서 물색형 질문을 볼 수 있게 한다. 없으면 손대지 않고 테스트로만 확인한다.

## 검증 — 단계 → 확인 방법

- 문구·분기 → `npm test -- questions` 통과(일반·물색형 당첨자 발표, NONE 제외, 저장 답 없는 건 제외)
- 전체 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` 통과
- 화면(웹 목 375×812) → 홈이 먼저 그려진 뒤 팝업이 뜨는지, 1건·여러 건(n/N) 모양, 딤을 눌러도 안 닫히는지, 답 누르면 남색 + 나머지 비활성, 다음 건 전환, 마지막에 토스트, 「계약하지 않았어요」로 신청 상세 이동
- 작은 화면(375×667) → 답 3개 건이 잘리지 않는지
- 뒤로 가기·동작 줄이기 → 웹에서 확인할 수 없어 코드로만 확인하고 결과 문서에 적는다(안드로이드 기기 확인은 하지 않음)

## 하지 않을 것

- B18·B19 API, 저장 방식(B4·B5·STATUS_SHEET) 변경
- 「계약하지 않았어요」·「제출하지 않았어요」 뒤 신청 상세에서 07-1 시트를 자동으로 여는 것(지금처럼 신청 상세로 이동만)
- 07-5 정정 건 합치기(-606), 홈 알림(종) 목록
- `Button`·`Toast`·`SheetModal` 공용 컴포넌트 변경

## 열린 질문

없음. 아래 두 가지는 11/14 확인받았다.

- 질문 전환은 두 내용을 겹치지 않고 **나갔다가 들어오기(90ms + 90ms, 합 180ms)**로 한다.
- 「계약하지 않았어요」·「제출하지 않았어요」는 지금처럼 신청 상세로 이동만 하고, 07-1 상태 고르기 시트를 바로 열지는 않는다.
