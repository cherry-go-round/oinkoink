# S15P31A303-131 — EAS 프로젝트 연결 및 eas.json 빌드 프로필 구성

## 티켓·완료 기준

- 티켓: [S15P31A303-131](https://ssafy.atlassian.net/browse/S15P31A303-131)
- 브랜치: `chore/S15P31A303-131-eas-setup`
- 완료 기준:
  - [ ] `eas init`으로 EAS 프로젝트 연결 (`app.json`에 projectId)
  - [ ] `eas.json`에 `development` / `preview`(Android APK) / `production` 프로필 작성
  - [ ] `preview` 프로필에 `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api` 지정 (`frontend/.env.example`과 같은 값)
  - [ ] 로컬에서 `eas build -p android --profile preview` 1회 성공

크기: 보통. 설정 파일 두 개를 바꾸지만 Expo 계정·서명 키 같은 외부 자원이 생긴다.

## 왜 필요한가

지금은 Expo Go로만 앱을 볼 수 있어서 유저 테스트(11/05 v1)용으로 설치할 APK가 없다. EAS에 프로젝트를 연결하고 빌드 프로필을 정해 두어야 실기기 검증(-132), CI 자동 빌드(-133), OTA(-134), 매일 17:30 빌드(-181)를 이어서 할 수 있다.

## 할 일 — 파일 단위

사람이 해야 하는 단계와 AI가 하는 단계를 나눈다. 로그인·비밀번호 입력은 AI가 하지 않는다.

1. (사용자) Expo 계정 로그인: `npx eas-cli@latest login`. eas-cli는 프로젝트 의존성에 넣지 않고 `npx`로 실행한다(Expo 권장, `package.json` 변경 없음).
2. (사용자 또는 AI, 로그인 후) `frontend/`에서 `npx eas-cli@latest init`으로 EAS 프로젝트를 만든다. 소유 계정은 열린 질문 1에서 정한다.
   - `frontend/app.json`: `eas init`이 `expo.extra.eas.projectId`와 `expo.owner`를 추가한다. 다른 값은 바꾸지 않는다.
3. `frontend/eas.json`(새 파일): 아래 세 프로필과 `cli` 설정을 둔다.
   - `cli`: `version`(현재 eas-cli 기준 하한), `appVersionSource: "remote"`. 버전 코드를 EAS가 관리해 사람이 `versionCode`를 올리지 않아도 된다.
   - `development`: `developmentClient: true`, `distribution: "internal"`. 쓰는 시점은 열린 질문 2.
   - `preview`: `distribution: "internal"`, `android.buildType: "apk"`, `env.EXPO_PUBLIC_API_URL: "https://oinkoink.kr/api"`.
   - `production`: `autoIncrement: true`, `env.EXPO_PUBLIC_API_URL`은 preview와 같은 값(운영 서버가 따로 없음). Android 기본 형식(AAB)은 그대로 둔다.
   - 이유: `.env`는 루트 `.gitignore`에 걸려 EAS 빌드 서버로 올라가지 않는다. 앱 주소를 `eas.json`에 적어야 빌드한 APK가 개발 서버를 부른다. 이 값은 공개 주소라 비밀값이 아니다.
4. (사용자, 확인 후) 로컬에서 `npx eas-cli@latest build -p android --profile preview` 1회.
   - 처음 빌드할 때 Android 서명 키(keystore) 생성 여부를 묻는다. EAS가 만들고 보관하는 방식으로 고른다. 키 파일을 저장소에 두지 않는다(`*.jks`는 이미 `.gitignore`에 있음).
   - EAS 무료 플랜 빌드 횟수 1회를 쓴다.
5. `frontend/README.md`: "앱 빌드(EAS)" 절을 추가한다. 로그인, 프로필 3종의 용도, preview APK 빌드 명령, 서명 키는 EAS가 보관한다는 점을 적는다.
6. `docs/result/frontend/S15P31A303-131-eas-setup.md`: 결과 문서. 빌드 ID와 결과 링크를 남긴다.

## 검증 — 단계 → 확인 방법

- 프로젝트 연결 → `app.json`에 `extra.eas.projectId`가 있고 `npx eas-cli@latest project:info`가 같은 ID를 보여 줌.
- 설정 형식 → `npx eas-cli@latest config --platform android --profile preview`로 preview 프로필을 읽었을 때 `buildType: apk`와 `EXPO_PUBLIC_API_URL`이 보임.
- 기존 CI가 깨지지 않음 → `frontend/`에서 `npm run lint`, `npm run format:check`(새 `eas.json` 포함), `npm run typecheck`, `npx expo export --platform android`. MR 파이프라인의 `fe-lint`·`fe-build`와 같은 명령이다.
- 빌드 → EAS 빌드 상태가 `finished`이고 APK 다운로드 링크가 생김. 실기기 설치·API 호출 확인은 -132 범위라 여기서는 하지 않는다.
- 형식 → `git diff --check`, 새 파일 UTF-8·LF.

## 하지 않을 것

- 실기기 설치·API 호출 확인, 설치 링크 공유(-132).
- GitLab CI EAS job, `EXPO_TOKEN` 등록(-133).
- `expo-updates` 설치·채널 연결(-134). 이 패키지가 들어가면 그 전 APK는 OTA를 못 받는다는 점만 README에 적는다.
- `expo-dev-client` 설치(열린 질문 2에서 다르게 정하지 않는 한).
- Play 스토어 등록·제출(`eas submit`), iOS 빌드.
- 커밋·push·MR은 각각 허락 후 수행한다. 머지는 사람이 한다.

## 열린 질문

1. ~~EAS 프로젝트를 어느 Expo 계정 아래 둘까요?~~ → **팀 조직 계정으로 결정**(사용자 확인). 사용자가 expo.dev에서 조직을 만들고 팀원을 초대한 뒤, `eas init` 때 그 조직을 소유자로 고른다.
2. `development` 프로필에 쓸 `expo-dev-client`를 지금 설치할까요?
   - 지금은 설치하지 않기(권장): 프로필만 정의한다. 설치하면 `npx expo start`가 기본으로 development build 모드가 되어, 지금 쓰는 Expo Go 흐름이 바뀐다(`--go` 옵션 필요). 푸시 알림처럼 네이티브 모듈이 들어갈 때 설치한다(README의 기존 방침).
   - 지금 설치하기: development 프로필로 바로 빌드할 수 있지만 팀의 로컬 실행 방법이 달라진다.
