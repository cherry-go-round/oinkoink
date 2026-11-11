# S15P31A303-696 — 안드로이드 푸시 기기 등록 반복 호출

## 티켓·완료 기준

- 티켓: [S15P31A303-696](https://ssafy.atlassian.net/browse/S15P31A303-696)
- 브랜치: `fix/S15P31A303-696-push-register-loop`
- 완료 기준
  - [ ] 토큰이 그대로인 토큰 이벤트로는 등록을 다시 부르지 않는다
  - [ ] 토큰이 실제로 바뀌면 한 번 다시 등록한다
  - [ ] 배포 뒤 서버 로그에서 push-devices 반복 호출이 없다

## 왜 필요한가

- 11/11 16:17부터 qx15 안드로이드 기기가 `PUT /api/me/push-devices/{id}`를 초당 약 20번 부른다. nginx는 IP당 초당 10번까지만 받아서(`api_per_ip`), 같은 IP의 다른 요청도 429가 되고 앱에 「다시 시도」가 뜬다.
- 안드로이드 expo-notifications는 `getDevicePushTokenAsync`가 성공할 때마다 토큰이 같아도 `onDevicePushToken` 이벤트를 낸다(`PushTokenModule.kt`의 `promise.resolve(token)` 뒤 `onNewToken(token)`). `getExpoPushTokenAsync`도 안에서 이걸 부른다.
- `usePushRegistration`이 붙인 토큰 바뀜 리스너가 등록을 부르고, 등록이 토큰을 다시 받아 이벤트가 또 나가므로 끝없이 돈다. 666(FCM 설정)으로 안드로이드에서 토큰 받기가 성공하면서 드러났다.

## 할 일 — 파일 단위

- `frontend/src/features/notification/pushNotificationEvents.ts`: `addPushTokenChangeListener`가 이벤트의 기기 토큰(`token.data`)을 마지막으로 본 값과 비교해, 같으면 리스너를 부르지 않는다. 마지막 값은 모듈 안에 둔다(다시 붙여도 이어진다).
  - 앱 시작 때 첫 등록이 낸 이벤트는 처음 보는 값이라 한 번 더 등록한다. 그 뒤는 같은 값이라 멈춘다(시작 때 등록 2번).
- 테스트: `frontend/src/features/notification/pushNotificationEvents.test.ts`(새 파일)
  - 같은 토큰 이벤트가 이어져도 리스너는 한 번만 불린다
  - 다른 토큰이 오면 다시 불린다
  - Android Expo Go에서는 붙이지 않는다(기존 동작 유지)

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `npm test`(frontend). 새 테스트는 고치기 전 코드로 실패를 확인한다
- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`
- 서버(머지·배포·앱 갱신 뒤) → nginx 로그에서 `push-devices` 호출 수가 기기당 앱 시작마다 몇 번 안에 그치는지 본다

## 하지 않을 것

- nginx 호출 제한 값 변경. 제한은 맞게 동작했다
- 등록 실패 시 재시도 정책 변경, iOS 동작 별도 확인(같은 비교가 iOS에도 적용된다)

## 열린 질문

- 없음. 이미 깔린 qx15 앱은 새 빌드(또는 OTA 갱신)가 들어가기 전까지 계속 부르므로, 그 전에는 그 기기에서 앱을 종료하거나 로그아웃해야 한다
