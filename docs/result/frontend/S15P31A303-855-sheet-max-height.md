# S15P31A303-855 — 키보드가 닫힌 뒤에도 추가 질문 시트가 키보드 있을 때 최대 높이를 유지하는 문제

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-855
- 브랜치: `fix/S15P31A303-855-sheet-max-height` (`origin/develop` 2930b0ea에서 땄다)
- 계획서: [S15P31A303-855-sheet-max-height.md](../../plan/frontend/S15P31A303-855-sheet-max-height.md)
- 한 줄 요약: 키보드 처리를 켠 시트는 퍼센트 최대 높이를 키보드 위 공간 기준 숫자로 바꿔 넣어, 키보드가 닫히면 시트가 다시 계산되게 했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/components/SheetModal.tsx` | `useKeyboardState`로 키보드 높이를 받고, `avoidsKeyboard` 시트의 퍼센트 `maxHeight`를 `(화면 높이 − 키보드 높이) × 퍼센트` 숫자로 덧붙인다(`getKeyboardMaxHeight`) |

## 3. 코드

- **원인.** 잘린 상태(-854 APK)의 화면 구조에서 모달·뒤 막·키보드 영역은 화면 전체였고, 시트만 키보드가 떠 있을 때 공간의 85%(약 1183px)에 묶여 있었다. 「네」를 눌러 시트가 다시 그려지자 원래 크기로 돌아왔다. 퍼센트 `maxHeight`가 부모가 다시 커져도 시트가 다시 그려지기 전까지 다시 계산되지 않는 것이다(Android).
- **숫자 최대 높이.** 키보드 높이가 바뀌면 `maxHeight` 값이 바뀌어 시트가 다시 계산된다. 퍼센트가 아니거나 `avoidsKeyboard`를 끈 시트는 그대로다.
- -854의 키보드 영역(`position` 방식)과 막 누르기 자리는 그대로 둔다. 키보드가 떠 있을 때 시트는 키보드 위로 올라가고, 최대 높이는 키보드 위 공간의 85%로 지금과 같다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 113개 묶음 1272개 통과 |
| 실기기(SM-G986N, 실서버 APK versionCode 2026111705) 키보드 질문 → 예/아니요 질문 | 카드가 잘리지 않고 다 보임(사용자 확인) |

- 생략·실행 불가 항목과 이유
  - 웹 목은 키보드가 없어 이 문제를 재현하지 못해 보지 않았다
- 최신 기준 브랜치 반영 여부: `origin/develop` 2930b0ea 위에서 작업했다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 없음
- 전달 상태: 커밋·push·MR
