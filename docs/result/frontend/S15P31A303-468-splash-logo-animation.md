# S15P31A303-468 — 스플래시 화면 교체와 로고 등장 애니메이션

## 1. 머리말

- 티켓: [S15P31A303-468](https://ssafy.atlassian.net/browse/S15P31A303-468)
- 브랜치: `feat/S15P31A303-468-splash-logo-animation`
- 계획서: [S15P31A303-468-splash-logo-animation.md](../../plan/frontend/S15P31A303-468-splash-logo-animation.md)
- 한 줄 요약: OS 스플래시를 파란 바탕에서 흰 화면으로 바꿨다. 그 위에 앱 안 스플래시를 띄워, 로고가 커지며 나타나고 한 줄 소개가 뒤따른 뒤 첫 화면으로 넘어가게 했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/app.json` | `expo-splash-screen`의 `backgroundColor`를 `#208AEF` → `#FFFFFF` |
| `frontend/assets/images/splash-icon.png` | 투명 그림(288×288)으로 교체. OS 스플래시를 흰 화면으로 둔다 |
| `frontend/assets/images/brand/logo-wordmark.png` | 새 파일. Figma 02 Components의 로고 `image 1`(887×296, 투명 배경) |
| `frontend/src/components/LaunchSplash.tsx` | 새 파일. 앱 안 스플래시 화면 |
| `frontend/src/app/_layout.tsx` | 준비가 끝나면 화면 묶음을 그리고, 그 위에 `LaunchSplash`를 겹친다 |

## 3. 코드

**OS 스플래시는 비운다.** 계획서 열린 질문 1에서 "비운다"로 정했다.

- Android 12 이상은 스플래시 그림이 없으면 앱 아이콘을 대신 띄운다. 그래서 파일은 남기고 내용만 투명하게 바꿨다.
- OS 스플래시와 앱 안 스플래시가 둘 다 흰 바탕이라 넘어가는 이음매가 보이지 않는다.

**`LaunchSplash`의 흐름.**

1. 처음 그려지면 `onLayout`으로 OS 스플래시를 내린다.
2. 로고는 0~450ms에 0.6배·투명에서 1.08배·불투명으로, 450~700ms에 1.0배로 움직인다.
3. 한 줄 소개 「**내 조건**대로 찾는 공공임대」는 로고 450ms 지점부터 400ms 동안 흐리게 나타난다.
4. 로고와 한 줄 소개가 다 나타나고 첫 화면 준비도 끝나면, 300ms 멈춘 뒤 250ms 동안 흐리게 걷어 낸다.
5. 걷어 낸 뒤에는 `onFinish`로 화면에서 빠진다.

**글꼴이 늦으면 기다린다.** 처음에는 한 줄 소개를 고정된 시간표로 띄웠다. 그런데 웹 개발 서버에서는 글꼴을 1초 넘게 불러와서, 한 줄 소개가 나타나기 전에 스플래시가 걷혔다. 그래서 다음처럼 바꿨다.

- 한 줄 소개는 글꼴이 준비된 뒤에 나타난다. 로고 450ms 지점보다 빠르면 그때까지 기다린다.
- 걷어 내기는 한 줄 소개가 다 나타난 뒤에 한다.
- 글꼴을 불러오기 전에도 한 줄 소개 자리(높이 28)를 비워 두어, 나중에 나타날 때 로고가 밀리지 않는다.

**「동작 줄이기」.** 기기에서 켜져 있으면 움직이지 않고 최종 모습을 바로 보여 준다.

- 이때 "다 나타났다"는 상태는 setState로 바꾸지 않고 `isReduceMotion`에서 계산한다. lint `react-hooks/set-state-in-effect` 규칙 때문이다.

**`_layout.tsx`.**

- 지금까지는 준비가 끝날 때까지 `return null`이었다가 OS 스플래시를 내렸다.
- 이제는 준비가 끝나면 Stack을 그리고, 그 위에 스플래시를 겹친다. 그래서 첫 화면이 이미 그려진 채로 스플래시가 걷힌다.
- 첫 화면(H0·Home·온보딩)을 정하는 `Stack.Protected` 규칙은 그대로다.
- 애니메이션은 기존 `SheetModal`처럼 React Native `Animated`를 썼다. 새 의존성은 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 성공. 처음에는 `react-hooks/set-state-in-effect` 오류 2개가 나서 위처럼 고쳤다 |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공. 처음에는 두 가지가 걸렸다. ① `StyleSheet.absoluteFillObject`가 RN 0.86에 없어 `absoluteFill`로 고쳤다. ② `applications/new` 경로 타입 오류는 생성 파일 `.expo/types/router.d.ts`(git 제외)가 오래돼서 난 것으로, 개발 서버를 띄워 다시 만들어지자 사라졌다 |
| `npm test -- --ci` | 성공. 29개 묶음, 416개 테스트 통과 |
| 웹 미리보기(`frontend-web`, 실 API 모드) | 흰 화면에서 로고가 커지며 진해지는 것을 연속 스크린샷으로 확인했다. 한 줄 소개가 뒤따라 나타난 뒤 걷혔다. 로그인 정보가 없으면 시작 화면(`/start`), 저장된 로그인 정보가 있으면 Home으로 넘어갔다. 스플래시 관련 콘솔 경고는 없었다 |

- 생략·실행 불가 항목과 이유
  - **Android에서 확인하지 못했다.** 다른 세션이 에뮬레이터와 Metro 8082 포트(`qa-325-metro-8082`)를 쓰고 있어서다. 완료 기준 「Android와 웹에서 확인」 중 Android가 남았다.
  - **Android OS 스플래시는 preview APK에서만 보인다.** Expo Go는 자기 스플래시를 쓰기 때문이다. `fe-apk-build`(수동 job)는 돌리지 않았다.
  - **웹 개발 서버에서는 전체가 약 3~5초 걸렸다.** 글꼴 불러오기가 느려서다. 배포 웹(`expo export`)에서의 시간은 재지 않았다.
- 최신 기준 브랜치 반영 여부: develop `cda1231` 기준이다. 작업 끝에 `git fetch`로 새 커밋이 없는 것을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: **「Android와 웹에서 확인」 중 Android 확인.**
  - 앱 안 애니메이션은 에뮬레이터 Expo Go에서 확인해야 한다.
  - OS 스플래시는 preview APK에서 확인해야 한다.
- 남은 작업·위험
  - **흰 화면이 길어질 수 있다.** 글꼴이나 저장된 로그인 정보를 늦게 불러오면, 로고가 다 나타난 상태로 스플래시가 그만큼 오래 머문다(의도한 동작).
  - **앱 아이콘은 그대로다.** 아이콘은 아직 Expo 기본 그림이다(범위 밖).
- 전달 상태: 미커밋. push·MR 없음. 머지는 사람이 한다.
