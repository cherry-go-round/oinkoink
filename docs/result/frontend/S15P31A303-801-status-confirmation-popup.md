# S15P31A303-801 — 지난 일정 결과 확인을 가운데 팝업으로 바꾸고 문구 다듬기

## 1. 머리말

- 티켓: [S15P31A303-801](https://ssafy.atlassian.net/browse/S15P31A303-801)
- 브랜치: `feat/S15P31A303-801-status-confirmation-popup`
- 계획서: [S15P31A303-801-status-confirmation-popup.md](../../plan/frontend/S15P31A303-801-status-confirmation-popup.md)
- 한 줄 요약: 홈 진입 때 뜨던 07-5 바텀시트를 기존 가운데 팝업 규격의 팝업으로 바꾸고, 질문·답 문구를 확정안대로 고치고 「아직 몰라요」·설명 문장·×를 뺐다. 저장하면 닫힌 뒤 토스트로 알린다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/features/statusConfirmation/questions.ts` | 질문·답 문구 교체, 물색형 당첨자 발표 질문 분리, `description`·`laterAnswer`(NONE) 제거 |
| `frontend/src/features/statusConfirmation/questions.test.ts` | 새 문구·물색형 분기·NONE 제외 테스트 |
| `frontend/src/features/statusConfirmation/components/StatusConfirmationPopup.tsx` | 새 가운데 팝업(등장·전환·닫힘 모션, 저장 중 상태, 실패 토스트) |
| `frontend/src/features/statusConfirmation/components/StatusConfirmationSheet.tsx` | 삭제(팝업으로 대체) |
| `frontend/src/features/statusConfirmation/components/StatusConfirmationPrompt.tsx` | 홈이 준비된 뒤 200ms에 팝업 열기, 저장했으면 닫힌 뒤 토스트 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 접수 현황·공고 일정이 끝나면 `isHomeReady`로 넘김 |

## 3. 코드

- **문구(`questions.ts`)**: B18 답 코드는 그대로 두고 화면 문장만 바꿨다. 당첨자 발표는 `statusFlow === 'HOUSING_SEARCH'`(물색형)이면 「선정 결과가 어떻게 나왔나요?」로 묻는다. 물색형은 B18이 `HOUSING_SELECTED`를 주고 일반은 `SELECTED`·`RESERVE`를 주므로 두 답이 한 팝업에 같이 나오지 않는다. 저장 방법 목록에서 `NONE`을 빼서 「아직 몰라요」·「아직이에요」가 버튼으로 나오지 않는다. 저장하는 답이 없는 건은 지금처럼 묻지 않는다.
- **팝업 틀**: 홈 `ContractCompletePopup`과 같은 `sizes.popupSideInset`(32)·`colors.popupDim`(45%)을 쓰고, 모서리 20·여백 28/24/20/24·제목 `title18Bold`로 Figma 확정안에 맞췄다. 답은 공용 `Button size="medium"`(52) light다. 딤은 `Pressable`이 아니라서 눌러도 닫히지 않고, `Modal`의 `onRequestClose`(안드로이드 뒤로 가기)는 저장 없이 전부 닫는다.
- **누른 답**: 누른 답 코드를 상태로 두고 그 답만 `variant="dark"`, 나머지는 `isDisabled`로 그린다. 「처리 중…」·로딩 화면은 없다. 실패하면 상태를 되돌리고 팝업 안에서 `Toast`로 「저장하지 못했어요. 다시 눌러 주세요」를 띄운다(팝업은 그대로).
- **모션**: 등장은 딤 140ms + 팝업 opacity·scale(0.97→1) 200ms ease-out, 닫힘은 140ms ease-in(scale 0.98) 뒤 `onClose`. 질문 전환은 계획대로 나갔다(−14, 90ms)가 들어온다(+14→0, 90ms). 팝업 높이는 내용 높이를 재서 180ms 동안 `Animated` 높이로 맞춘다. 내용을 `position: absolute`로 두어 높이 틀이 바뀌는 동안에도 내용 높이를 그대로 잴 수 있게 했다. `useReduceMotion()`이 켜져 있으면 이동·크기 변화를 0으로 두고 페이드만 쓴다.
- **Animated 값**: React Compiler lint(`react-hooks/refs`)가 렌더 중 `ref.current` 접근을 막아서, 기존 `FadeInView`처럼 `useState(() => new Animated.Value(…))`로 만들었다.
- **여는 시점(`StatusConfirmationPrompt`)**: 홈에서 `countsQuery`·`schedulesQuery`가 둘 다 성공이나 오류로 끝나면 `isHomeReady`가 된다. 그 시각을 기억해 두고 200ms 뒤 연다. B18이 그보다 늦으면 받는 즉시 연다.
- **토스트**: 팝업이 닫힐 때 하나라도 B4·B5로 저장했으면 홈에 공용 `Toast` 「신청 상태를 업데이트했어요」를 한 번 띄운다. 「제출하지 않았어요」·「계약하지 않았어요」(STATUS_SHEET)는 지금처럼 신청 상세로 이동만 하고 토스트를 띄우지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx jest src/features/statusConfirmation` | 5개 통과 |
| `npm run lint` | 통과(처음 `useRef(...).current` 10건 오류 → `useState`로 고친 뒤 0건) |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 100개 묶음 · 1,076개 통과 |
| 웹 목(375×812, 포트 8083) | 홈이 그려진 뒤 팝업 등장, 「1/2 · 서류를 제출했나요?」 모양이 Figma와 같음, 「제출했어요」 → 「2/2 · 계약을 마쳤나요?」(계약했어요/계약하지 않았어요)로 전환, 「계약했어요」를 누른 직후 그 버튼 배경 `rgb(25, 36, 77)`(남색) 확인, 마지막 답 뒤 팝업 닫힘 |

- 생략·실행 불가 항목과 이유:
  - 저장 뒤 토스트: 확인하던 중 Browser 창이 숨겨져 애니메이션이 멈췄고, 그 사이 페이지가 한 번 눌려 화면으로는 확인하지 못했다(코드로만 확인).
  - 모션 시간: 창이 숨겨진 상태라 실제 ms는 재지 못했다.
  - 안드로이드 뒤로 가기·「동작 줄이기」: 웹에서 확인할 수 없어 코드로만 확인했다.
  - 물색형 질문: 목의 물색형 신청이 이미 「입주대상자 선정」 상태라 B18 규칙상 확인 건이 나오지 않는다. 목은 바꾸지 않고 `questions.test.ts`로만 확인했다.
- 최신 기준 브랜치 반영 여부: `git fetch` 뒤 `origin/develop`이 분리 시점(`e305c9ea`)과 같음(0커밋 뒤처짐)

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 위 「생략·실행 불가」의 토스트·뒤로 가기·동작 줄이기는 기기·웹에서 눈으로 확인하지 않았다.
- 남은 작업·위험:
  - 큰 글자 설정 등으로 팝업이 화면 80%를 넘을 때의 안쪽 스크롤은 넣지 않았다. B18 답은 한 건에 최대 3개라 보통 크기에서는 넘치지 않는다.
  - 「계약하지 않았어요」 뒤 07-1 상태 고르기 시트를 바로 열지는 않는다(계획서에서 확인받은 범위).
- 전달 상태: 미커밋 · 미push · MR 없음
