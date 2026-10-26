# S15P31A303-131 — EAS 프로젝트 연결 및 eas.json 빌드 프로필 구성

## 1. 머리말

- 티켓: [S15P31A303-131](https://ssafy.atlassian.net/browse/S15P31A303-131)
- 브랜치: `chore/S15P31A303-131-eas-setup`
- 계획서: [S15P31A303-131-eas-setup.md](../../plan/frontend/S15P31A303-131-eas-setup.md)
- 한 줄 요약: Expo 팀 조직 `a303` 아래 EAS 프로젝트 `eodisalka`를 만들어 연결하고, `eas.json` 빌드 프로필 3종을 작성했다. preview APK 빌드 1회 성공.

## 2. 구조

- `frontend/app.json`: `owner: "a303"`, `extra.eas.projectId`(`REDACTED`) 추가. `extra.router: {}`는 `eas init`이 함께 넣은 값이다.
- `frontend/eas.json`(새 파일): `cli`(eas-cli 25.3.0 이상, `appVersionSource: remote`), `development`·`preview`·`production` 프로필.
- `frontend/README.md`: "앱 빌드(EAS)" 절 추가.
- Expo 쪽: 프로젝트 [a303/eodisalka](https://expo.dev/accounts/a303/projects/eodisalka), EAS가 보관하는 Android 서명 키.

## 3. 코드

- **소유 계정**: 팀원이 함께 빌드·로그를 보고 -133에서 조직 단위 토큰을 쓰도록 팀 조직 `a303`으로 정했다(사용자 결정). `eas init` 전에 `app.json`에 `owner`를 넣어 조직 아래에 프로젝트가 생기게 했다.
- **preview**: 팀원·유저 테스트용. `distribution: internal`, `android.buildType: apk`.
- **production**: 스토어 제출용. 버전 코드는 EAS가 관리하고(`appVersionSource: remote`) 빌드마다 올린다(`autoIncrement`). Android 기본 형식(AAB) 유지.
- **development**: `developmentClient: true`만 정의했다. `expo-dev-client`를 설치하면 `npx expo start` 기본 동작이 바뀌어 지금의 Expo Go 확인 흐름이 깨지므로 설치하지 않았다(사용자 확인). README에 "설치 후 사용"으로 적었다.
- **서버 주소**: `.env`는 루트 `.gitignore`에 걸려 빌드 서버로 올라가지 않는다. 그래서 `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`를 preview·production `env`에 직접 적었다. Nginx가 `/api/`만 백엔드로 넘기고 나머지는 404를 주므로 `/api`까지 기본 주소에 포함한다(`.env.example`과 같은 값). 공개 주소라 비밀값이 아니다.
- **eas-cli**: 프로젝트 의존성에 넣지 않고 `npx eas-cli@latest`로 실행한다. `package.json`·`package-lock.json`은 바뀌지 않았다.
- **서명 키**: 첫 빌드 때 EAS가 만들고 보관하도록 했다. 키 파일은 저장소에 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx eas-cli@latest whoami` | `lee_gaeun1212` 로그인, 계정 목록에 조직 `a303`(Owner) 확인 |
| `npx eas-cli@latest init --non-interactive --force` | `@a303/eodisalka` 생성, projectId `55265527-…` 연결 |
| `npx eas-cli@latest config --platform android --profile preview` | `owner: a303`, projectId, `buildType: apk`, `EXPO_PUBLIC_API_URL` 반영 확인 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과(`eas.json`·`README.md`·`app.json`은 Prettier로 정리) |
| `npm run typecheck` | 통과 |
| `npx expo export --platform android` (CI `fe-build`와 같은 명령, 출력은 임시 폴더) | 성공 |
| `npx eas-cli@latest build -p android --profile preview` (사용자 실행) | 빌드 `2c7bff41-aa7c-4135-a60d-9deb883d764b`, 상태 `FINISHED`(16:01 → 16:18 KST), [APK](https://expo.dev/artifacts/eas/3JWdC-9IVKx3gdAaqJFajb8AEUVlBYW14SL6uta2mjw.apk) 생성 |
| `git diff --check` | 문제 없음 |

- 생략·실행 불가 항목과 이유: 실기기 설치·API 호출 확인은 -132 범위라 하지 않았다. FE 테스트 스크립트는 저장소에 없다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `git fetch origin` 후 `origin/develop`(77fed30)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - EAS 무료 플랜 빌드 횟수 1회를 썼다. 남은 횟수는 -133 트리거 조건을 정할 때 Expo 페이지에서 확인한다.
  - `expo-updates`(-134)를 넣으면 이번 APK는 OTA를 받지 못한다. 유저 테스트 배포용 APK는 -134 이후에 다시 빌드한다.
  - 팀원이 빌드하려면 Expo 조직 `a303`에 초대받아야 한다.
- 전달 상태: 사용자 승인 후 커밋함(EAS 설정 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). push·MR은 별도 승인 후 진행하고, 머지는 사람이 한다. 머지 확인 후 Jira 완료 처리.
- 참고: 사용자가 preview APK를 실기기에 설치해 첫 화면이 뜨는 것을 확인했다. API 호출 확인과 링크 공유는 -132에서 한다.
