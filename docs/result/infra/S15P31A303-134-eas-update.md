# S15P31A303-134 — EAS Update(OTA) 연결 및 CI job 추가

## 1. 머리말

- 티켓: [S15P31A303-134](https://ssafy.atlassian.net/browse/S15P31A303-134)
- 브랜치: `chore/S15P31A303-134-eas-update`
- 계획서: [S15P31A303-134-eas-update.md](../../plan/infra/S15P31A303-134-eas-update.md)
- 한 줄 요약: `expo-updates`와 EAS Update를 연결하고(runtimeVersion `fingerprint`, `preview` 채널), master 머지 때 OTA를 올리는 CI job을 추가했다. 이 브랜치로 만든 APK에서 OTA 적용·되돌리기를 실기기로 확인했다.

## 2. 구조

- `frontend/package.json`, `package-lock.json`: `expo-updates ~57.0.26`.
- `frontend/app.json`: `runtimeVersion: { policy: "fingerprint" }`, `updates.url`(`https://u.expo.dev/<projectId>`).
- `frontend/eas.json`: 프로필별 `channel`(`development`·`preview`·`production`).
- `.gitlab-ci.yml`: `fe-ota-update`(deploy 단계, 검사용 Runner, master push + FE·CI 변경).
- `frontend/README.md`: "앱 업데이트(OTA)" 절(반영 방법·OTA/재빌드 기준표·수동 명령).
- `infra/deploy/README.md`: FE 웹 배포 절에 OTA job 한 줄.
- Expo 쪽: `preview` 채널·브랜치 생성, GitLab CI/CD 변수 `EXPO_TOKEN`(사용자 등록).

## 3. 코드

- **runtimeVersion `fingerprint`**: OTA는 JS만 바꾸므로, 네이티브 쪽이 다른 APK에 업데이트가 가면 앱이 꺼질 수 있다. `fingerprint`는 네이티브 의존성·설정이 바뀌면 값이 자동으로 바뀌어 맞지 않는 APK에는 업데이트가 가지 않는다. `update:configure`가 넣은 `appVersion`(Android 전용 위치)을 최상위 `fingerprint`로 바꾸고, 함께 생긴 빈 `ios: {}`는 지웠다.
- **master 머지 때만 OTA**: 구현 중 사용자 요청으로 develop → master로 바꿨다. 테스터의 휴대폰 앱은 릴리스 버전만 받고, develop 변경은 웹(-136)으로 먼저 확인한다. Jira 완료 기준·계획서도 같이 고쳤다.
- **검사용 Runner에서 실행**: 서버를 바꾸지 않고 Expo에 올리기만 하므로 배포 Runner(`deploy` 태그)를 쓰지 않는다. `.fe` 틀로 `npm ci` 후 실행한다.
- **`EXPO_PUBLIC_API_URL`을 job 변수로**: `eas update`는 `eas.json` 빌드 프로필의 `env`를 쓰지 않는다. CI에는 `.env`도 없어 여기서 넣지 않으면 업데이트된 앱이 서버 주소를 잃는다.
- **`--environment preview`**: `--non-interactive`에서는 필수였다(실제 실행 중 오류로 확인). EAS 서버의 `preview` 환경 변수 묶음 이름이며 지금은 비어 있다.
- **`EXPO_TOKEN` 없으면 바로 실패**: 로그인 대기로 멈추지 않고 이유를 출력한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx expo install expo-updates` → `npm ci` | 설치 성공. `npx expo install --check`의 경고는 기존 `expo-router` 57.0.28 → 57.0.29 하나뿐(이 티켓 범위 밖) |
| `npm run lint` / `format:check` / `typecheck` | 통과 |
| `npx expo export --platform android` / `--platform web` | 성공 (CI `fe-build`·`fe-web-export`와 같은 명령) |
| `npx eas-cli config --platform android --profile preview` | `runtimeVersion.policy: fingerprint`, `updates.url`, `channel: preview`, `buildType: apk` 확인 |
| `npx js-yaml .gitlab-ci.yml` + `fe-ota-update` 정의 출력 | 파싱 성공, master push 조건·변수·명령 확인 |
| 이 브랜치로 preview APK 빌드 (`59025eac…`) | FINISHED. 사용자가 실기기에 설치, "어디살까" 확인 |
| 첫 화면 문구를 임시로 바꿔 `eas update --channel preview --environment preview` (변경은 커밋하지 않고 바로 되돌림) | 업데이트 `1059fcc8…`, runtime `6efa671c…`. 앱을 두 번 열어 "어디살까 (OTA 테스트)" 표시 확인(사용자) |
| 원래 코드로 다시 `eas update` | 업데이트 `de4c9429…`. 앱을 두 번 열어 "어디살까"로 돌아옴 확인(사용자) |
| `git diff --check` | 문제 없음. `src/app/index.tsx`는 변경 없음 |

- 생략·실행 불가 항목과 이유
  - CI의 `fe-ota-update` 실제 실행은 master 머지(develop → master 릴리스) 때만 확인할 수 있다. `EXPO_TOKEN` 등록도 GitLab 화면이라 AI가 확인하지 못했다(사용자 등록 완료 보고).
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `origin/develop`(6df0687)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: "master 머지 시 `eas update --channel preview` 실행"은 job을 만들었지만 실제 master 파이프라인에서 돈 것은 아직 확인하지 못했다. 첫 develop → master 릴리스 MR 때 `fe-ota-update` 로그(업데이트 ID)를 확인한다.
- 남은 작업·위험
  - -131 때 만든 APK는 OTA를 받지 못한다. 팀·테스터에게는 이번 빌드(`59025eac…`) 이후 APK를 배포한다.
  - master에 머지되기 전까지 휴대폰 앱은 바뀌지 않는다(의도). 화면 확인은 웹으로 한다.
  - `expo-updates` 추가로 FE 의존성이 바뀌었다. MR에 FE 담당을 리뷰어로 지정한다.
  - 무료 빌드 1회를 썼다(OTA 확인용 APK).
- 전달 상태: 사용자 승인 후 커밋함(OTA·CI 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). push·MR은 별도 승인 후 진행하고, 머지는 사람이 한다. develop 머지만으로는 OTA job이 돌지 않으므로, Jira 완료는 첫 master 머지에서 `fe-ota-update` 성공을 확인한 뒤 한다.
