# S15P31A303-735 — 추가 질문·통근 장소 시트 입력칸이 키보드에 가려지는 문제 수정

## 1. 머리말

- 티켓: [S15P31A303-735](https://ssafy.atlassian.net/browse/S15P31A303-735)
- 브랜치: `fix/S15P31A303-735-sheet-keyboard-overlap`
- 계획서: [S15P31A303-735-sheet-keyboard-overlap.md](../../plan/frontend/S15P31A303-735-sheet-keyboard-overlap.md)
- 한 줄 요약: `react-native-keyboard-controller`를 도입했다. `SheetModal`에 `avoidsKeyboard` 옵션을 추가하고, 추가 질문 시트와 자녀 추가 시트에서 켜서 시트가 키보드 위로 올라오게 했다. 통근 장소 추가 시트는 develop(-746)의 `useKeyboardHeight` 방식을 그대로 쓴다.

## 2. 구조

| 파일                                                                               | 변경                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/package.json`, `frontend/package-lock.json`                              | `react-native-keyboard-controller` `1.21.9` 추가(`npx expo install`, Expo 57 번들 버전)                                                                                                                                                                                                      |
| `frontend/src/app/_layout.tsx`                                                     | 앱 루트를 `KeyboardProvider`로 감쌈. 앱 시작부터 켜 둠                                                                                                                                                                                                                                       |
| `frontend/src/components/SheetModal.tsx`                                           | `avoidsKeyboard` prop 추가. 켜면 시트가 붙는 영역을 키보드 위까지로 줄임                                                                                                                                                                                                                     |
| `frontend/src/features/additionalQuestions/components/AdditionalQuestionSheet.tsx` | 동작하지 않던 RN `KeyboardAvoidingView`를 지우고 `avoidsKeyboard` 켬                                                                                                                                                                                                                         |
| `frontend/src/features/commute/components/PlaceAddSheet.tsx`                       | 변경 없음. 처음에는 `avoidsKeyboard`를 켰으나, develop(-746)이 `useKeyboardHeight`로 먼저 고쳐 rebase 충돌이 났다. 두 방식이 겹치지 않게 develop 코드를 그대로 두었다(사용자 결정)                                                                                                           |
| `frontend/package.json`의 `jest.moduleNameMapper`                                  | Jest에서 `react-native-keyboard-controller`를 라이브러리가 주는 mock(`react-native-keyboard-controller/jest`)으로 바꿈. 처음에는 `ApplicationListScreen.test.tsx`에만 mock을 넣었으나, develop에 `SheetModal`을 불러오는 테스트(`HouseLikeButton.test.tsx`)가 새로 생겨 전역 설정으로 옮겼다 |
| `frontend/src/components/README.md`                                                | `SheetModal` 설명에 `avoidsKeyboard` 추가                                                                                                                                                                                                                                                    |
| `frontend/src/components/BottomSheet.tsx`                                          | (추가) `avoidsKeyboard`를 `SheetModal`로 넘기는 선택 prop                                                                                                                                                                                                                                    |
| `frontend/src/features/onboarding/components/ChildAddSheet.tsx`                    | (추가) `avoidsKeyboard` 켬. 추가 질문 위 자녀 추가와 온보딩 자녀 추가에 함께 적용                                                                                                                                                                                                            |

## 3. 코드

**원인.** 두 시트는 `SheetModal`(RN `Modal`) 안에서 화면 바닥에 붙어 있다. RN 0.86은 edge-to-edge라서 Modal의 Dialog 창이 키보드가 떠도 줄어들지 않는다. 추가 질문 시트의 RN `KeyboardAvoidingView`는 Android에서 꺼져 있었다(`behavior` 없음). iOS에서도 부모 기준 좌표로 계산해서 시트 안에서는 0이 되기 쉬웠다.

**라이브러리는 앱 시작부터 켜 둔다.** 라이브러리는 Modal이 뜨는 이벤트(`topShow`)를 받아 그 Modal 창의 키보드를 따라간다(`ModalAttachedWatcher`).

- 처음 구현은 전체 화면에 영향을 주지 않으려고 `KeyboardProvider enabled={false}`로 시작했다. 그리고 `avoidsKeyboard` 시트가 열려 있는 동안만 `setEnabled(true)`로 켜고, 열린 시트 수를 세고, 켜진 뒤에 Modal을 띄웠다.
- 실기기(Galaxy S20+)에서는 이 방식으로 시트가 전혀 올라오지 않았다. 임시 로그를 보면 `enabled`는 `true`였지만 `useKeyboardState`가 키보드를 끝내 보지 못했다. 시트를 열 때 켜면 라이브러리가 Modal이 뜨는 순간을 놓친다.
- 그래서 앱 시작부터 켜 두고, 켜고 끄는 코드(시트 수 세기, Modal 표시 미루기)를 모두 지웠다. `statusBarTranslucent`·`navigationBarTranslucent`도 지웠다. edge-to-edge 앱에서는 무시된다는 경고가 떴기 때문이다.
- 전체 화면 영향은 실기기에서 비교했다. 내 정보 수정 → 기본 정보의 전입일 칸은 라이브러리가 없을 때, 꺼 둘 때, 켜 둘 때 모두 똑같이 키보드에 가려졌다. 켜 두어도 나빠지지 않는다. 전체 화면이 가려지는 문제는 이 티켓 전부터 있던 것이다.

**시트 영역을 줄이는 방식.** 시트를 전체 화면 크기의 라이브러리 `KeyboardAvoidingView`(`behavior="height"`) 안에 넣었다. 키보드가 뜨면 이 영역의 높이가 키보드 위까지로 줄어든다. 그러면 시트의 `bottom: 0`은 키보드 바로 위가 되고, `maxHeight`(85%·90%)도 키보드 위 공간을 기준으로 잡힌다. 그래서 본문 `ScrollView`만 줄어들고 머리말과 저장 버튼은 계속 보인다. 처음에는 Reanimated로 바닥 위치를 직접 움직였지만, 앱 코드에 Reanimated를 쓰는 곳이 없고 Jest에서도 바로 쓸 수 없어서 라이브러리 컴포넌트로 바꿨다.

## 4. 검증 결과

| 명령·확인 방법                   | 결과                                                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx expo install --check`       | 이번에 추가한 `react-native-keyboard-controller`는 맞는 버전이다. 기존 패키지 7개(`expo` 등)의 패치 버전 불일치는 원래부터 있던 것이라 이번 범위 밖이다                                 |
| `npm run lint`                   | 통과(경고 0)                                                                                                                                                                            |
| `npm run typecheck`              | 통과. 처음에는 develop에 새로 생긴 `/notifications` 라우트가 로컬 typed routes(`.expo/types`)에 없어서 1건 실패했다. 웹 dev 서버를 띄워 자동 생성 파일이 갱신된 뒤 다시 실행해 통과했다 |
| `npm test`                       | 84개 파일, 934개 테스트 통과                                                                                                                                                            |
| 웹 미리보기(`frontend-web-mock`) | 앱이 콘솔 오류 없이 떴다. 공고 상세 → 신청 유형 시트(키보드 없는 시트)가 열리고 닫혔다. 추가 질문 시트가 바닥에 열리고, 입력·닫기·다시 열기가 동작했다                                  |

- Android 실기기(2026-11-13, Galaxy S20+ `SM-G986N`, `npx expo run:android` 로컬 debug 빌드, 목 데이터 모드):
  - 처음 구현(시트를 열 때만 켬): 추가 질문 시트가 키보드에 가려졌다(사용자 제보와 같음).
  - 고친 뒤(앱 시작부터 켬):
    - 추가 질문 시트의 날짜 칸을 누르면 시트가 키보드 위로 올라와 입력칸, 저장하기, '잘 모르겠어요'가 모두 보였다. 키보드를 내리면 원래 자리로 돌아왔다.
    - 자녀 질문(Q19)에서 '+ 자녀 추가' 시트를 열어 생년월일 칸을 누르면 시트가 키보드 위로 올라왔다.
    - 그 시트를 닫고 다음 질문(입양일 날짜)으로 넘어가도 시트가 키보드 위로 올라왔다.
  - 내 정보 수정(전체 화면)은 위 코드 설명대로 세 경우 모두 가려졌다(원래 있던 문제).
- 생략·실행 불가 항목과 이유:
  - iOS 실기기 확인은 하지 못했다(기기 없음).
  - 통근 장소 추가 시트(두 번째 rebase 뒤, develop -746의 `useKeyboardHeight` 방식): 위치 검색 칸을 누르면 시트가 올라와 입력칸이 보였다. 다만 저장 버튼 아래쪽이 키보드에 조금 걸렸다. -746 코드라 이 티켓에서는 고치지 않는다.
- 자녀 추가 시트 추가 후(웹 미리보기, 개발용 질문 묶음 Q19): 추가 질문 시트 위에 자녀 추가 시트가 열렸다. 바깥을 눌러 자녀 추가 시트만 닫히고 추가 질문 시트는 남았으며, 다시 열기도 동작했다. lint·typecheck·test(84개 파일, 933개)도 다시 통과했다.
- 최신 기준 브랜치 반영 여부: 커밋한 뒤 `git rebase --autostash origin/develop`(`121f6b66` 기준)으로 반영했다. 충돌은 없었다. develop이 바꾼 `src/app/_layout.tsx`, `ApplicationListScreen.test.tsx`도 이번 변경과 함께 그대로 남았다. rebase 뒤 `npm run lint`, `npm run typecheck`, `npm test`(84개 파일, 933개 테스트)를 다시 실행해 모두 통과했다. 두 번째 rebase(`ee014335` 기준)도 충돌은 없었다. 다만 develop의 새 테스트가 mock 없이 `SheetModal`을 불러와 실패해서 Jest mock을 전역 설정으로 옮겼고, 이후 `npm run lint`, `npm run typecheck`, `npm test`(85개 파일, 935개 테스트)가 통과했다. 세 번째 rebase(`e8f62e7c` 기준)에서는 `PlaceAddSheet.tsx`가 충돌해 develop 쪽을 그대로 두었고, 이후 lint·typecheck·test(91개 파일, 996개 테스트)가 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 없음(통근 장소 시트는 develop -746 방식으로 바뀌어 이 티켓 범위에서 빠졌다)
- 남은 작업·위험:
  - 네이티브 모듈이라 앱을 다시 빌드해야 한다. 기존 APK·dev client로는 라이브러리를 찾지 못한다.
  - 시트의 아래 여백(`insets.bottom`)은 키보드가 떠 있을 때도 남는다. 그래서 '잘 모르겠어요'와 키보드 사이에 내비게이션 바 높이만큼 틈이 보인다(실기기에서 확인).
  - 내용이 긴 질문 시트는 키보드가 뜨면 시트 위쪽이 상태바까지 올라간다(입양일 질문에서 확인). 동작에는 지장이 없다.
  - 전체 화면(내 정보 수정 등)의 입력칸이 키보드에 가려지는 문제는 이 티켓 전부터 있던 것이라 따로 다룬다. 라이브러리를 앱 전체에 켜 두었으므로, 해당 화면의 RN `KeyboardAvoidingView`를 라이브러리 것으로 바꾸면 고칠 수 있다.
- 전달 상태: Draft MR !527. 두 번째 rebase 뒤 force-with-lease push로 올린다. 머지는 사람이 한다.
