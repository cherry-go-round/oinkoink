# S15P31A303-735 — 추가 질문·통근 장소 시트 입력칸이 키보드에 가려지는 문제 수정

## 티켓·완료 기준

- 티켓: [S15P31A303-735](https://ssafy.atlassian.net/browse/S15P31A303-735)
- 브랜치: `fix/S15P31A303-735-sheet-keyboard-overlap`
- 완료 기준:
  - [ ] 추가 질문 시트에서 입력할 때 입력칸과 저장 버튼이 키보드 위에 보인다(Android 실기기에서 확인).
  - [ ] 통근 장소 추가 시트에서 입력할 때 입력칸이 키보드 위에 보인다(Android 실기기에서 확인).
  - [ ] 키보드를 내리면 시트가 원래 위치로 돌아간다.
  - [ ] 키보드를 쓰지 않는 다른 시트와 화면의 동작이 그대로다.
  - [ ] lint·typecheck·test가 통과한다.

## 왜 필요한가

두 시트는 `SheetModal`(RN `Modal`) 안에서 화면 바닥에 붙어 있다. RN 0.86(Expo 57)은 edge-to-edge가 켜져 있어서 Modal의 Dialog 창이 키보드가 떠도 줄어들지 않는다. 그래서 바닥에 붙은 시트의 입력칸과 저장 버튼이 키보드 밑으로 가려진다.

- 추가 질문 시트의 `KeyboardAvoidingView`는 Android에서 `behavior`가 `undefined`라 꺼져 있다.
- iOS에서도 RN `KeyboardAvoidingView`는 부모 기준 좌표(`onLayout`)와 키보드의 화면 기준 좌표를 비교한다. 그래서 시트 안에서는 계산값이 0이 되기 쉽다.
- 통근 장소 추가 시트에는 키보드 처리가 없다.

Expo 57이 지원하는 `react-native-keyboard-controller`는 edge-to-edge 환경과 Modal 안에서 키보드 높이를 프레임 단위로 받는다. 이 값으로 시트를 키보드 위로 올린다.

## 할 일 — 파일 단위

- `frontend/package.json`, `frontend/package-lock.json`: `npx expo install react-native-keyboard-controller`로 SDK에 맞는 버전(현재 번들 기준 `1.21.9`)을 추가한다.
- `frontend/src/app/_layout.tsx`: 앱 루트를 `KeyboardProvider`로 감싼다. 앱 시작부터 켜 둔다(아래 열린 질문의 결정 참고).
- `frontend/src/components/SheetModal.tsx`: 키보드를 피하는 선택 prop(`avoidsKeyboard`)을 추가한다.
  - 시트 위에 시트가 겹쳐도(추가 질문 위 자녀 추가) 따로 처리하지 않는다. 라이브러리가 Modal 창마다 키보드를 따라간다.
  - 라이브러리 `KeyboardAvoidingView`(`behavior="height"`)로 시트가 붙는 영역을 키보드 위까지로 줄인다. 그러면 시트 최대 높이도 키보드 위 공간 안으로 줄어서 본문 `ScrollView`는 줄어들고 머리말과 버튼은 그대로 보인다.
  - prop을 끈 기존 시트는 지금처럼 동작한다.
- 추가(MR 리뷰 중 발견): 추가 질문의 자녀 질문에서 뜨는 자녀 추가 시트(`ChildAddSheet`)도 생년월일 칸이 있어서 키보드에 가려진다. 이 시트는 추가 질문 시트 위에 겹쳐 뜬다.
  - `frontend/src/components/SheetModal.tsx`: 변경 없음(`avoidsKeyboard`를 그대로 쓴다).
  - `frontend/src/components/BottomSheet.tsx`: `avoidsKeyboard`를 `SheetModal`로 넘기는 선택 prop을 추가한다.
  - `frontend/src/features/onboarding/components/ChildAddSheet.tsx`: `avoidsKeyboard`를 켠다. 온보딩의 자녀 추가에도 같이 적용된다.
- `frontend/src/features/application/screens/ApplicationListScreen.test.tsx`: `SheetModal`을 불러오는 테스트라서 라이브러리의 Jest mock을 연결한다.
- `frontend/src/features/additionalQuestions/components/AdditionalQuestionSheet.tsx`: RN `KeyboardAvoidingView`를 지우고 `SheetModal`의 새 prop을 켠다.
- `frontend/src/features/commute/components/PlaceAddSheet.tsx`: `SheetModal`의 새 prop을 켠다. → 두 번째 rebase에서 develop(-746)이 같은 시트를 `useKeyboardHeight`로 먼저 고쳐 충돌했다. 사용자 결정으로 develop 방식을 그대로 두고 이 prop은 빼었다.
- `frontend/src/components/README.md`: `SheetModal` 설명에 새 prop을 적는다(설명이 있는 경우에만).

## 검증 — 단계 → 확인 방법

- 의존성 추가 → `npx expo install --check`가 버전 불일치 없이 끝난다.
- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm test`가 통과한다.
- 웹 미리보기 → `KeyboardProvider`를 넣은 뒤에도 웹에서 앱이 뜬다. 카카오 로그인 콜백 웹 페이지도 포함해 확인한다(콘솔 오류 없음).
- dev client 재빌드 → 네이티브 모듈이라 사용자가 dev client를 다시 빌드해 Android 폰에 설치한다. 빌드 방법은 사용자가 정한다.
- Android 실기기 → 아래 항목을 사용자가 확인한다.
  - 추가 질문: 숫자·금액·날짜 입력 질문에서 키보드가 뜨면 입력칸과 저장 버튼이 보이고, 키보드를 내리면 원래 위치로 돌아간다.
  - 통근 장소: '직접 입력' 이름 칸과 위치 검색 칸에서 같은 동작을 확인한다.
  - 자녀 추가: 추가 질문 위에 뜬 자녀 추가 시트와 온보딩의 자녀 추가 시트에서 생년월일 칸이 보인다. 자녀 추가 시트를 닫은 뒤 아래 추가 질문 시트에서 다시 입력해도 키보드를 피한다.
  - 회귀: 키보드를 쓰는 전체 화면(내 정보 수정, 온보딩, 아이디 가입, 비밀번호 로그인, 신청 기록)에서 입력칸이 지금처럼 보인다. 끌어 내려 닫는 시트(`isDraggable`)도 지금처럼 동작한다.
- iOS → 기기가 없으면 확인하지 못했다고 결과 문서에 적는다.

## 하지 않을 것

- 전체 화면들의 RN `KeyboardAvoidingView`를 라이브러리 것으로 바꾸지 않는다. 회귀 확인에서 문제가 나오면 계획서를 고쳐 다시 확인받는다.
- 키보드 입력이 없는 시트는 바꾸지 않는다.
- `SheetModal`의 열고 닫기·끌어 닫기 애니메이션은 바꾸지 않는다.

## 열린 질문

- 없음. 실기기 확인(2026-11-13, Galaxy S20+)으로 정했다: 처음에는 라이브러리를 평소에 꺼 두고 시트가 열려 있을 때만 켰는데, 이러면 라이브러리가 Modal이 뜨는 순간을 놓쳐 시트가 올라오지 않았다. 앱 시작부터 켜 두니 시트가 키보드 위로 올라왔다. 전체 화면(내 정보 수정)은 라이브러리가 없을 때·꺼 둘 때·켜 둘 때 모두 똑같이 키보드에 가려져서, 켜 두어도 나빠지지 않는다. 전체 화면이 가려지는 문제는 이 티켓 전부터 있던 것이라 따로 다룬다.
