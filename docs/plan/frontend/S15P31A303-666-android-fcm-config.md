# S15P31A303-666 — 안드로이드 푸시 토큰 발급용 FCM 설정 연결

## 티켓·완료 기준

- 티켓: [S15P31A303-666](https://ssafy.atlassian.net/browse/S15P31A303-666) (blocks S15P31A303-558)
- 브랜치: `fix/S15P31A303-666-android-fcm-config`
- 완료 기준 (티켓 원문은 EAS 변수 연결 기준이었다. 아래 결정에 따라 파일 커밋으로 바꿨다):
  - [ ] `frontend/app.json`의 `android.googleServicesFile`이 저장소의 `frontend/google-services.json`을 가리킨다
  - [ ] `npx expo config`로 `googleServicesFile`이 들어간 설정이 나온다
  - [ ] 재빌드한 preview APK에서 qx15로 허용하면 `push_device` 행이 생기고, 테스트 푸시가 기기에 도착한다

## 왜 필요한가

558 실기기 QA에서 qx15로 알림을 허용해도 `housing.push_device`에 행이 생기지 않았다. 안드로이드의 `getExpoPushTokenAsync`는 FCM(Firebase) 초기화가 필요한데, `app.json`에 `android.googleServicesFile`이 없어 APK에 Firebase 설정이 들어가지 않는다. 토큰 발급이 실패해도 `registerPushDeviceQuietly`가 오류를 삼켜 화면에는 보이지 않는다.

인프라 쪽 준비는 끝났다: Firebase 프로젝트·안드로이드 앱(`kr.oinkoink.app`) 등록, Expo Credentials에 FCM V1 서비스 계정 키.

## 결정: `google-services.json`을 커밋한다 (A안)

- `runtimeVersion`이 `fingerprint` 정책이고, `@expo/fingerprint`는 `googleServicesFile`의 **파일 내용**을 해시에 넣는다(`sourcer/Expo.js`). EAS secret 변수로만 두면 GitLab `fe-ota-update`가 파일 없이 fingerprint를 계산해 새 APK와 달라지고, OTA가 새 APK에 가지 않는다.
- 이 파일은 APK에 그대로 들어가는 클라이언트 설정이라 비밀로 두어 얻는 것이 적다. 빌드·CI·로컬이 같은 파일을 보게 한다.
- 대신 Google Cloud 콘솔에서 이 파일의 API 키에 Android 앱 제한(`kr.oinkoink.app`)과 API 제한을 건다(인프라, 저장소 밖).
- 먼저 등록한 EAS 변수 `GOOGLE_SERVICES_JSON`은 쓰지 않는다. 머지 뒤 지운다.

## 할 일 — 파일 단위

- `frontend/google-services.json` (새): Firebase 콘솔에서 받은 파일을 그대로 커밋한다.
- `.gitignore`: Frontend 절의 `google-services.json` 항목을 뺀다(-41에서 넣은 것). 서명 키 등 다른 항목은 그대로 둔다.
- `frontend/app.json`: `android`에 `"googleServicesFile": "./google-services.json"`을 더한다.
- `frontend/.prettierignore`: `google-services.json`을 더한다. Firebase에서 받은 원본을 그대로 두어 다시 받아 덮어써도 diff가 생기지 않게 한다(구현 중 `format:check`가 이 파일을 지적해 추가).
- `infra/deploy/README.md` 「FE 앱 빌드(APK)」: 푸시 준비물(Firebase 앱·`google-services.json`·Expo FCM V1 키)과, 파일이 바뀌면 새 APK가 필요하다는 점을 짧게 적는다.

## 검증 — 단계 → 확인 방법

- 설정 반영 → `npx expo config --json`에서 `android.googleServicesFile`이 `./google-services.json`인지
- 파일 내용 → `package_name`이 `kr.oinkoink.app`인지, 서비스 계정 키(`private_key`)가 아닌지
- FE 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`
- CI 영향 → `npx expo export --platform android`(CI `fe-build`와 같은 명령) 성공
- 실기기(머지 뒤) → develop에서 `fe-apk-build` → 새 APK에 qx15 로그인·허용 → nginx 로그에 `PUT /api/me/push-devices` 200/204, `push_device` 행 생성 → 테스트 푸시(558 QA 「B」) 도착. 머지 전에는 확인할 수 없다.

## 하지 않을 것

- 푸시 등록 코드(`registerPushDevice.ts`·`usePushRegistration.ts`) 변경. 오류를 삼키는 동작은 558의 설계다. 진단 로그가 필요하면 별도 티켓으로 한다.
- iOS APNs 설정(확인할 기기 없음).
- 서버(BE) 변경. 발송 쪽은 FCM 키가 Expo에 있으면 그대로 동작한다.
- `app.config.js` 도입과 `eas.json` 변경. 파일을 커밋하므로 필요 없다.

## 열린 질문

- 없음 (A안 결정, 11/11)
