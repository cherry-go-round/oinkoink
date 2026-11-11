# S15P31A303-666 — 안드로이드 푸시 토큰 발급용 FCM 설정 연결

## 1. 머리말

- 티켓: [S15P31A303-666](https://ssafy.atlassian.net/browse/S15P31A303-666) (blocks S15P31A303-558)
- 브랜치: `fix/S15P31A303-666-android-fcm-config`
- 계획서: [S15P31A303-666-android-fcm-config](../../plan/frontend/S15P31A303-666-android-fcm-config.md)
- 한 줄 요약: Firebase 앱 설정 `google-services.json`을 커밋하고 `app.json`이 가리키게 해, 다음 preview APK부터 안드로이드가 Expo 푸시 토큰을 받을 수 있게 했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/google-services.json` (새) | Firebase 프로젝트 `REDACTED`, 앱 `kr.oinkoink.app`의 클라이언트 설정. 콘솔에서 받은 원본 그대로 |
| `frontend/app.json` | `android.googleServicesFile: "./google-services.json"` |
| `.gitignore` | `google-services.json` 무시 항목을 빼고 커밋하는 이유를 주석으로 남김 |
| `frontend/.prettierignore` | `google-services.json` 추가 |
| `infra/deploy/README.md` | 「FE 앱 빌드(APK)」에 「푸시 알림 준비물」 추가 |
| `docs/plan/frontend/…`, `docs/result/frontend/…` | 계획서·결과 문서 |

## 3. 코드

- **원인**: 558 실기기 QA에서 qx15로 알림을 허용해도 `housing.push_device` 행이 생기지 않았다. 안드로이드 `getExpoPushTokenAsync`는 FCM 초기화가 필요한데 APK에 Firebase 설정이 없었다. 실패는 `registerPushDeviceQuietly`가 삼켜 화면에 보이지 않았다.
- **EAS secret 대신 커밋한 이유**: `runtimeVersion`이 `fingerprint` 정책이고, `@expo/fingerprint`가 `googleServicesFile`의 파일 내용을 해시에 넣는다(`node_modules/@expo/fingerprint/build/sourcer/Expo.js` 71·76행). secret으로만 두면 GitLab `fe-ota-update`가 파일 없이 fingerprint를 계산해 EAS 빌드와 달라지고 OTA가 새 APK에 가지 않는다. 이 파일은 APK에 그대로 들어가는 클라이언트 설정이라 비밀로 두어 얻는 것이 적어 커밋했다(사용자 결정, A안).
- **파일 확인**: 최상위 키가 `project_info`·`client`·`configuration_version`이고 패키지가 `kr.oinkoink.app`이며 `private_key`가 없다. 서비스 계정 키(비밀)가 아니다. 서비스 계정 키는 Expo Credentials에만 있고 `.gitignore`의 `*firebase-adminsdk*.json`이 계속 막는다.
- **`.prettierignore`**: `format:check`가 이 파일의 들여쓰기를 지적했다. 원본을 고치면 다시 받아 덮어쓸 때마다 diff가 생겨 검사 대상에서 뺐다.
- `app.config.js`·`eas.json` 변경은 파일을 커밋하므로 필요 없어 하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx expo config --json` | `android.googleServicesFile` = `./google-services.json`, `package` = `kr.oinkoink.app` |
| `npm run lint` | 성공 (exit 0) |
| `npm run typecheck` | 성공 (exit 0) |
| `npm run format:check` | 처음 `google-services.json` 지적 → `.prettierignore` 추가 후 성공 |
| `npm test` | 64 suites, 797 tests 통과 |
| `npx expo export --platform android` (CI `fe-build`와 같은 명령) | 성공 |

- 생략·실행 불가 항목과 이유: 실기기 확인(새 APK에서 `push_device` 행 생성·테스트 푸시 도착)은 develop 머지 뒤 `fe-apk-build`로 새 APK를 만들어야 해서 아직 하지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 `origin/develop`(47418dfe)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「재빌드한 preview APK에서 qx15로 허용하면 `push_device` 행이 생기고 테스트 푸시가 도착한다」는 머지·재빌드 뒤 확인한다.
- 남은 작업·위험:
  - Google Cloud 콘솔에서 이 파일의 API 키에 Android 앱 제한(`kr.oinkoink.app`)과 API 제한을 건다(인프라, 저장소 밖).
  - 먼저 등록한 EAS 변수 `GOOGLE_SERVICES_JSON`(preview, secret)은 쓰지 않는다. 머지 뒤 `eas env:delete`로 지운다.
  - Jira 티켓 완료 기준은 EAS 변수 연결 기준으로 적혀 있다. A안에 맞게 고쳐야 한다.
  - 새 APK가 나오기 전까지 기존 APK는 계속 토큰을 받지 못한다. fingerprint가 바뀌어 기존 APK는 이후 OTA도 받지 못한다.
- 전달 상태: 로컬 커밋 2개(설정 `fix`, 문서 `docs`). 미push·MR 없음. push·MR은 별도 승인이 필요하다.
