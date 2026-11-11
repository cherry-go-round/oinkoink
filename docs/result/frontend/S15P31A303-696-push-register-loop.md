# S15P31A303-696 — 안드로이드 푸시 기기 등록 반복 호출

## 1. 머리말

- 티켓: [S15P31A303-696](https://ssafy.atlassian.net/browse/S15P31A303-696)
- 브랜치: `fix/S15P31A303-696-push-register-loop`
- 계획서: [S15P31A303-696-push-register-loop.md](../../plan/frontend/S15P31A303-696-push-register-loop.md)
- 한 줄 요약: 토큰 바뀜 리스너가 같은 기기 토큰 이벤트에는 등록을 다시 부르지 않게 해, 등록 → 토큰 이벤트 → 등록 반복을 끊었다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/notification/pushNotificationEvents.ts` | `addPushTokenChangeListener`가 마지막으로 본 기기 토큰과 같으면 리스너를 부르지 않는다 |
| `frontend/src/features/notification/pushNotificationEvents.test.ts` | 새 테스트 4개 |

## 3. 코드

- 안드로이드 expo-notifications는 `getDevicePushTokenAsync`가 성공할 때마다 토큰이 같아도 `onDevicePushToken` 이벤트를 낸다(`PushTokenModule.kt`: `promise.resolve(token)` 뒤 `onNewToken(token)`). `registerPushDevice`의 `getExpoPushTokenAsync`도 안에서 이걸 부르므로, 리스너가 등록을 부르면 끝없이 돈다. 서버 거절(429)과 상관없이 토큰을 받는 순간 이벤트가 나가 멈추지 않았다.
- 비교는 리스너 쪽에 두었다. 등록은 앱 시작·동의 시트·알림 설정 세 곳에서 불리고, 모두 같은 이벤트를 만들기 때문이다.
- 마지막 토큰은 모듈 안에 둔다. 로그아웃 뒤 다시 로그인해 리스너를 다시 붙여도 같은 토큰으로는 부르지 않는다. 다시 로그인했을 때의 등록은 `usePushRegistration`이 리스너와 따로 바로 부른다.
- 앱 시작 때는 첫 등록이 낸 이벤트를 처음 보므로 한 번 더 등록하고 멈춘다(시작 때 2번).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 새 테스트를 고치기 전 코드로 실행 | 4개 중 2개 실패(같은 토큰 반복, 다시 붙인 뒤 같은 토큰). 재현 확인 |
| `npx jest`(frontend) | 71 suites, 869 passed |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |

- 생략·실행 불가 항목: 실기기 확인. 로컬에 안드로이드 기기·개발 빌드가 없다
- 최신 기준 브랜치: `origin/develop` `37f47b3d`에서 땄고, 검사 시점에도 같다
- 원인 확인: 11/11 서버 nginx 로그에서 `PUT /api/me/push-devices/53d3b6aa…`가 16:17부터 초당 약 20번(qx15, ANDROID, okhttp) 불렸고, 최근 3시간 429 3.7만 건이 모두 같은 IP였다

## 5. 남은 것·위험

- 미충족 기준: 배포·앱 갱신 뒤 서버 로그에서 반복 호출이 없는지 확인
- 이미 깔린 앱은 OTA 갱신이나 새 빌드가 들어가기 전까지 계속 부른다. 그 전에는 그 기기에서 앱을 종료하거나 로그아웃해야 한다
- iOS도 같은 비교를 거친다. iOS가 같은 토큰으로 이벤트를 내지 않으면 동작은 그대로다
