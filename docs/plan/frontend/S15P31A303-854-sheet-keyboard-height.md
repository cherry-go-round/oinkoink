# S15P31A303-854 — 키보드 입력 뒤 추가 질문 시트가 줄어든 채로 남아 예/아니요 카드가 스크롤되는 문제

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-854
- 브랜치: `fix/S15P31A303-854-sheet-keyboard-height` (`origin/develop` 22c0af97에서 땄다)
- 완료 기준:
  - [ ] 키보드 질문 다음 예/아니요 질문에서 카드가 스크롤 없이 다 보인다(실기기)
  - [ ] 키보드가 뜨면 시트가 지금처럼 키보드 위로 올라오고, 뒤 막을 눌러 닫을 수 있다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과

## 왜 필요한가

11/17 실기기(SM-G986N, Android 13)에서 추가 질문 시트로 키보드를 쓰는 질문을 연 뒤 평택송화 「국민임대주택을 계약한 적이 있나요?」가 뜨면, 시트가 작게 남아 예/아니요 카드(돼지 그림)가 다 안 보이고 스크롤된다. 키보드를 쓰지 않고 바로 열면 카드가 다 보인다(같은 화면 캡처, 스크롤 영역 1483~1944px 안에 카드가 다 들어감).

원인은 `SheetModal`의 키보드 처리다(-735).

- `react-native-keyboard-controller`(1.21.9)의 `KeyboardAvoidingView`를 `behavior="height"`로 쓴다. 키보드가 뜨면 시트가 붙는 영역에 `{ height, flex: 0 }`을 준다.
- 키보드가 닫히면 이 스타일을 빈 객체로 돌려줄 뿐 `height`를 되돌리지 않는다. Reanimated(4.5.1)는 animated style에서 빠진 값을 초기화하지 않아서 줄어든 `height`가 남는다.
- 시트의 `maxHeight: '85%'`는 이 줄어든 영역 기준이라, 다음 질문의 내용이 시트 안 스크롤로 들어간다.

## 할 일 — 파일 단위

- `frontend/src/components/SheetModal.tsx`
  - `KeyboardAvoidingView`를 `behavior="position"`으로 바꾼다. 이 방식은 안쪽 영역의 `bottom`을 키보드 높이만큼 주고, 키보드가 닫히면 매번 `bottom: 0`을 다시 준다. 그래서 남는 값이 없다.
  - 바깥(`style`)과 안쪽(`contentContainerStyle`)을 모두 화면 전체(`absoluteFill`)로 둔다. 안쪽은 `bottom`만 바뀌어 키보드 위까지로 줄어들므로, 시트의 `bottom: 0`·`maxHeight: '85%'`는 지금과 같은 기준(키보드 위 공간)을 쓴다.
  - 안쪽 영역이 화면을 덮어 뒤 막 누르기를 가로채므로, 막을 누르는 `Pressable`을 안쪽 영역 맨 아래에 두고 어두운 막(Animated.View)은 화면 전체에 `pointerEvents="none"`으로 그리기만 한다. (처음 안은 안쪽 스타일에 `pointerEvents: 'box-none'`이었으나, 웹에서 Reanimated가 이 스타일을 적용하지 않아 막 누르기가 막혔다. 구현 중 바꿈)
  - 주석을 새 방식에 맞춰 고친다.

`avoidsKeyboard`를 켠 시트(추가 질문, 자녀 추가)만 영향을 받는다. 끈 시트는 `enabled={false}`라 지금과 같다.

## 검증 — 단계 → 확인 방법

- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 실기기 → 실서버 APK를 빌드해 설치한 뒤 사용자와 확인한다
  - 키보드 질문 → 예/아니요 질문: 카드가 스크롤 없이 다 보이는지(화면 구조 덤프로 스크롤 영역 높이도 확인)
  - 키보드 질문: 시트가 키보드 위로 올라오고 입력칸이 가려지지 않는지
  - 뒤 막 누르기로 시트가 닫히는지
- 웹 목은 키보드가 없어 이 문제를 재현하지 못한다. 시트가 열리고 뒤 막으로 닫히는지만 본다

## 하지 않을 것

- 키보드 라이브러리 버전 바꾸기·패치
- 시트 최대 높이(85%)·카드 크기 바꾸기

## 열린 질문

없음
