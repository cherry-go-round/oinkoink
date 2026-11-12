# S15P31A303-735 — 추가 질문·통근 장소 시트 입력칸이 키보드에 가려지는 문제 수정

## 1. 머리말

- 티켓: [S15P31A303-735](https://ssafy.atlassian.net/browse/S15P31A303-735)
- 브랜치: `fix/S15P31A303-735-sheet-keyboard-overlap`
- 계획서: [S15P31A303-735-sheet-keyboard-overlap.md](../../plan/frontend/S15P31A303-735-sheet-keyboard-overlap.md)
- 한 줄 요약: `react-native-keyboard-controller`를 도입했다. `SheetModal`에 `avoidsKeyboard` 옵션을 추가하고, 추가 질문 시트와 통근 장소 추가 시트에서 켜서 시트가 키보드 위로 올라오게 했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/package.json`, `frontend/package-lock.json` | `react-native-keyboard-controller` `1.21.9` 추가(`npx expo install`, Expo 57 번들 버전) |
| `frontend/src/app/_layout.tsx` | 앱 루트를 `KeyboardProvider`로 감쌈. 꺼 둔 상태로 시작 |
| `frontend/src/components/SheetModal.tsx` | `avoidsKeyboard` prop 추가. 켜면 시트가 열려 있는 동안만 라이브러리를 켜고, 시트가 붙는 영역을 키보드 위까지로 줄임 |
| `frontend/src/features/additionalQuestions/components/AdditionalQuestionSheet.tsx` | 동작하지 않던 RN `KeyboardAvoidingView`를 지우고 `avoidsKeyboard` 켬 |
| `frontend/src/features/commute/components/PlaceAddSheet.tsx` | `avoidsKeyboard` 켬 |
| `frontend/package.json`의 `jest.moduleNameMapper` | Jest에서 `react-native-keyboard-controller`를 라이브러리가 주는 mock(`react-native-keyboard-controller/jest`)으로 바꿈. 처음에는 `ApplicationListScreen.test.tsx`에만 mock을 넣었으나, develop에 `SheetModal`을 불러오는 테스트(`HouseLikeButton.test.tsx`)가 새로 생겨 전역 설정으로 옮겼다 |
| `frontend/src/components/README.md` | `SheetModal` 설명에 `avoidsKeyboard` 추가 |
| `frontend/src/components/BottomSheet.tsx` | (추가) `avoidsKeyboard`를 `SheetModal`로 넘기는 선택 prop |
| `frontend/src/features/onboarding/components/ChildAddSheet.tsx` | (추가) `avoidsKeyboard` 켬. 추가 질문 위 자녀 추가와 온보딩 자녀 추가에 함께 적용 |

## 3. 코드

**원인.** 두 시트는 `SheetModal`(RN `Modal`) 안에서 화면 바닥에 붙어 있다. RN 0.86은 edge-to-edge라서 Modal의 Dialog 창이 키보드가 떠도 줄어들지 않는다. 추가 질문 시트의 RN `KeyboardAvoidingView`는 Android에서 꺼져 있었다(`behavior` 없음). iOS에서도 부모 기준 좌표로 계산해서 시트 안에서는 0이 되기 쉬웠다.

**라이브러리를 평소에는 꺼 둔다.** `KeyboardProvider`가 켜져 있으면 Android 앱 창에 키보드 inset 패딩을 넣지 않는다. 그러면 지금 창이 줄어드는 것에 기대는 전체 화면(내 정보 수정, 온보딩, 가입·로그인, 신청 기록)의 입력칸이 가려진다(라이브러리 `EdgeToEdgeReactViewGroup`의 `shouldApplyBottomPadding = !active && ...`). 그래서 다음처럼 동작하게 했다.

- `KeyboardProvider enabled={false}`로 시작한다.
- `avoidsKeyboard` 시트가 마운트될 때 `setEnabled(true)`를 부르고, 언마운트될 때 `setEnabled(false)`를 부른다.
- 추가 질문 시트 위에 자녀 추가 시트가 겹쳐 뜨면, 위 시트를 닫을 때 라이브러리가 꺼져서 아래 시트가 키보드를 못 피하게 된다. 그래서 열린 `avoidsKeyboard` 시트 수를 모듈 변수로 세고, 0이 될 때만 끈다.
- 앱이 상태바·내비게이션 바 아래까지 그리므로 `statusBarTranslucent`, `navigationBarTranslucent`를 켜서 꺼진 상태의 여백 처리가 지금과 같게 한다.

**Modal은 라이브러리가 켜진 뒤에 띄운다.** 라이브러리는 Modal이 뜨는 이벤트(`topShow`)를 받아 Modal 창의 키보드를 따라간다(`ModalAttachedWatcher`). 켜지기 전에 Modal이 뜨면 이 이벤트를 놓친다. 그래서 `Modal visible={!avoidsKeyboard || enabled}`로 했고, 여는 애니메이션도 보이게 된 뒤에 시작한다.

**시트 영역을 줄이는 방식.** 시트를 전체 화면 크기의 라이브러리 `KeyboardAvoidingView`(`behavior="height"`) 안에 넣었다. 키보드가 뜨면 이 영역의 높이가 키보드 위까지로 줄어든다. 그러면 시트의 `bottom: 0`은 키보드 바로 위가 되고, `maxHeight`(85%·90%)도 키보드 위 공간을 기준으로 잡힌다. 그래서 본문 `ScrollView`만 줄어들고 머리말과 저장 버튼은 계속 보인다. 처음에는 Reanimated로 바닥 위치를 직접 움직였지만, 앱 코드에 Reanimated를 쓰는 곳이 없고 Jest에서도 바로 쓸 수 없어서 라이브러리 컴포넌트로 바꿨다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx expo install --check` | 이번에 추가한 `react-native-keyboard-controller`는 맞는 버전이다. 기존 패키지 7개(`expo` 등)의 패치 버전 불일치는 원래부터 있던 것이라 이번 범위 밖이다 |
| `npm run lint` | 통과(경고 0) |
| `npm run typecheck` | 통과. 처음에는 develop에 새로 생긴 `/notifications` 라우트가 로컬 typed routes(`.expo/types`)에 없어서 1건 실패했다. 웹 dev 서버를 띄워 자동 생성 파일이 갱신된 뒤 다시 실행해 통과했다 |
| `npm test` | 84개 파일, 934개 테스트 통과 |
| 웹 미리보기(`frontend-web-mock`) | 앱이 콘솔 오류 없이 떴다. 공고 상세 → 신청 유형 시트(키보드 없는 시트)가 열리고 닫혔다. 추가 질문 시트가 바닥에 열리고, 입력·닫기·다시 열기가 동작했다 |

- 생략·실행 불가 항목과 이유:
  - Android·iOS 실기기 확인은 아직 하지 않았다. 네이티브 모듈이라 dev client를 다시 빌드해야 하고, 사용자가 폰에서 확인해야 한다. 웹에서는 소프트 키보드가 뜨지 않아 키보드를 피하는 동작 자체는 확인할 수 없다.
  - 통근 장소 추가 시트는 웹에서 열어 보지 않았다(코드 변경은 prop 하나).
- 자녀 추가 시트 추가 후(웹 미리보기, 개발용 질문 묶음 Q19): 추가 질문 시트 위에 자녀 추가 시트가 열렸다. 바깥을 눌러 자녀 추가 시트만 닫히고 추가 질문 시트는 남았으며, 다시 열기도 동작했다. lint·typecheck·test(84개 파일, 933개)도 다시 통과했다.
- 최신 기준 브랜치 반영 여부: 커밋한 뒤 `git rebase --autostash origin/develop`(`121f6b66` 기준)으로 반영했다. 충돌은 없었다. develop이 바꾼 `src/app/_layout.tsx`, `ApplicationListScreen.test.tsx`도 이번 변경과 함께 그대로 남았다. rebase 뒤 `npm run lint`, `npm run typecheck`, `npm test`(84개 파일, 933개 테스트)를 다시 실행해 모두 통과했다. 두 번째 rebase(`ee014335` 기준)도 충돌은 없었다. 다만 develop의 새 테스트가 mock 없이 `SheetModal`을 불러와 실패해서 Jest mock을 전역 설정으로 옮겼고, 이후 `npm run lint`, `npm run typecheck`, `npm test`(85개 파일, 935개 테스트)가 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 추가 질문·통근 장소 시트가 Android 실기기에서 키보드 위에 보이는지(사용자 확인 필요)
  - 키보드를 내리면 원래 위치로 돌아가는지(사용자 확인 필요)
  - 키보드를 쓰는 다른 전체 화면이 그대로인지(실기기 회귀 확인 필요)
  - 자녀 추가 시트(추가 질문 위, 온보딩)에서 생년월일 칸이 키보드 위에 보이는지, 닫은 뒤 아래 추가 질문 시트가 계속 키보드를 피하는지(사용자 확인 필요)
- 남은 작업·위험:
  - dev client 재빌드가 필요하다. 기존 dev client로는 앱이 라이브러리를 찾지 못한다.
  - 시트의 아래 여백(`insets.bottom`)은 키보드가 떠 있을 때도 남는다. 그래서 저장 버튼과 키보드 사이에 내비게이션 바 높이만큼 틈이 생길 수 있다. 실기기에서 거슬리면 따로 조정한다.
  - `useWindowDimensions` 높이가 기기마다 내비게이션 바 포함 여부가 달라서, 일부 Android 기기에서 시트가 키보드와 몇 px 겹치거나 떨어질 수 있다. 실기기에서 확인한다.
  - 시트 위에 시트가 겹칠 때 라이브러리가 각 Modal 창의 키보드를 따로 따라가는지는 실기기에서만 확인할 수 있다.
- 전달 상태: Draft MR !527. 두 번째 rebase 뒤 force-with-lease push로 올린다. 머지는 사람이 한다.
