# S15P31A303-854 — 키보드 입력 뒤 추가 질문 시트가 줄어든 채로 남아 예/아니요 카드가 스크롤되는 문제

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-854
- 브랜치: `fix/S15P31A303-854-sheet-keyboard-height` (`origin/develop` 22c0af97에서 땄다)
- 계획서: [S15P31A303-854-sheet-keyboard-height.md](../../plan/frontend/S15P31A303-854-sheet-keyboard-height.md)
- 한 줄 요약: `SheetModal`의 키보드 처리를 `behavior="height"`에서 `"position"`으로 바꿔, 키보드가 닫힌 뒤 시트 영역 높이가 줄어든 채로 남지 않게 했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/components/SheetModal.tsx` | `KeyboardAvoidingView`를 `behavior="position"`으로, 바깥·안쪽 영역을 모두 화면 전체로. 뒤 막을 누르는 `Pressable`을 안쪽 영역 맨 아래로 옮기고, 어두운 막은 `pointerEvents="none"`으로 그리기만 한다 |

## 3. 코드

- **원인.** `react-native-keyboard-controller`(1.21.9)의 `behavior="height"`는 키보드가 뜨면 `{ height, flex: 0 }`을 주고, 닫히면 빈 스타일만 돌려준다. Reanimated(4.5.1)는 빠진 값을 되돌리지 않아 줄어든 `height`가 남고, 시트 `maxHeight: '85%'`가 그 기준이라 다음 질문 내용이 스크롤로 들어갔다.
- **position.** 안쪽 영역에 `bottom`을 키보드 높이만큼 주고, 닫히면 매번 `bottom: 0`을 다시 준다. 시트는 안쪽 영역 기준 `bottom: 0`·`maxHeight: '85%'`라 키보드 위 공간 기준은 지금과 같다.
- **뒤 막 누르기(계획 변경).** 처음 안은 안쪽 영역 스타일에 `pointerEvents: 'box-none'`이었다. 웹 목에서 확인해 보니 Reanimated가 이 스타일을 적용하지 않아 안쪽 영역이 막 누르기를 가로챘다. 그래서 누르기를 받는 `Pressable`을 안쪽 영역 안에 두었다. 어두운 막은 키보드 뒤까지 화면 전체를 그대로 덮는다.
- 영향 범위: `avoidsKeyboard`를 켠 시트(추가 질문, 자녀 추가)는 키보드 동작이 바뀌고, 모든 `SheetModal`은 막 누르기를 받는 자리만 바뀐다(동작은 같음).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 113개 묶음 1272개 통과 |
| 웹 목(8087) 추가 질문 시트에서 막 자리(100,100) 짚기 | 「추가 질문 닫기」가 잡힘(처음 안은 안쪽 영역이 잡혔음) |
| 실기기(SM-G986N, 실서버 APK versionCode 2026111704) 평택송화 「국민임대주택을 계약한 적이 있나요?」 | 예/아니요 카드가 스크롤 없이 다 보임(스크롤 영역 1483~1944px) |
| 실기기 시트 바깥 어두운 곳 누르기 | 시트가 닫힘 |

- 생략·실행 불가 항목과 이유
  - 키보드 질문 → 키보드 닫기 → 높이 복귀, 키보드 위로 올라오는지: 확인한 공고에 키보드 질문이 없어 실기기로 보지 못했다. 사용자 결정으로 확인 없이 커밋했다
  - 웹 목은 키보드가 없고, 창이 숨겨져 있어 열림·닫힘 애니메이션도 돌지 않았다
- 최신 기준 브랜치 반영 여부: `origin/develop` 22c0af97 위에서 작업했다

## 5. 남은 것·위험

- 미충족 완료 기준: 「키보드 질문 다음 예/아니요 질문」 실기기 재현 확인, 「키보드가 뜨면 시트가 키보드 위로 올라온다」 실기기 확인
- 남은 작업·위험: 키보드 질문이 있는 공고에서 키보드를 열고 닫아 시트 높이가 돌아오는지, 입력칸이 가려지지 않는지 확인해야 한다
- 전달 상태: 커밋 후 push·MR 전
