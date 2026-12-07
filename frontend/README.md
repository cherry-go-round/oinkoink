# 어디살까 — Frontend

Expo(React Native) 기반 Android 앱이다. AWS 개발 서버 운영을 종료해 기존 웹 데모와 앱 API는 이용할 수 없다. 화면을 살펴보려면 로컬에서 목 데이터를 사용한다.

## 요구 버전

| 항목                 | 버전                                  | 확인                       |
| -------------------- | ------------------------------------- | -------------------------- |
| Node                 | 24 LTS (`.nvmrc`, `engines`)          | `node --version` → `v24.x` |
| npm                  | 11 (Node 24에 포함, `packageManager`) | `npm --version`            |
| Expo SDK             | 57                                    | `package.json`의 `expo`    |
| React Native / React | 0.86 / 19.2                           | 템플릿 고정값              |
| TypeScript           | 6.0                                   | 템플릿 고정값              |

스택 선정 이유는 Notion의 "[FE] 프론트엔드 기술 스택·버전 결정 (S15P31A303-38)" 문서에 있다.

## 로컬 실행

```bash
cd frontend
npm install
cp .env.example .env      # Windows: copy .env.example .env
# 복사한 .env에서 EXPO_PUBLIC_USE_MOCK=true로 설정한 뒤 실행
npx expo start
```

Metro가 뜨면 QR 코드를 Android 기기의 **Expo Go** 앱으로 찍는다. 같은 Wi-Fi가 아니면 `npx expo start --tunnel`을 쓴다.

에뮬레이터로 보려면 Android Studio에서 AVD를 하나 만들고 `ANDROID_HOME`을 설정한 뒤 Metro 화면에서 `a`를 누른다.

`.env.example`은 이전 서버 주소를 담고 있다. 목 모드에서는 백엔드 연결 없이 샘플 데이터로 화면을 볼 수 있다. 실제 API를 확인하려면 [로컬 개발 환경](../README.md#-로컬-개발-환경)에서 백엔드를 띄우고, 기기에서 접근 가능한 API 주소를 `EXPO_PUBLIC_API_URL`에 지정한 뒤 `EXPO_PUBLIC_USE_MOCK=false`로 바꾼다. 카카오 로그인을 연동할 때는 새 환경의 `KAKAO_REDIRECT_URI`를 설정하고 카카오 콘솔에도 등록한다. 기존 앱의 카카오톡 공유에서 웹으로 열리는 링크는 종료된 데모 주소를 사용한다.

### Expo Go와 development build

| 방법              | 쓸 수 있을 때                                              | 명령                                  |
| ----------------- | ---------------------------------------------------------- | ------------------------------------- |
| Expo Go           | 카카오톡 앱 로그인을 빼고 화면·로직을 볼 때                | `npx expo start`                      |
| development build | 카카오톡 앱 로그인·푸시 알림(FCM) 등 네이티브 모듈을 볼 때 | `npx expo run:android` 또는 EAS Build |

Android Expo Go는 SDK 53부터 원격 푸시 알림을 지원하지 않는다. 알림 기능부터는 development build를 쓴다.

### 카카오 로그인(-609)

- APK·development build는 카카오 SDK(`@react-native-kakao/*`)로 로그인한다. 카카오톡이 있으면 카카오톡, 없으면 카카오계정 화면이 열리고, 받은 액세스 토큰을 `/auth/kakao/token-login`으로 보낸다.
- Expo Go와 웹에는 SDK 네이티브 모듈이 없어 지금처럼 브라우저로 카카오계정 로그인(인가 코드)을 한다.
- SDK는 `app.json`의 `extra.kakaoNativeAppKey`(카카오 콘솔의 **네이티브 앱 키**, APK에 들어가는 공개 값)를 쓴다. 같은 값이 `@react-native-kakao/core` 플러그인의 `nativeAppKey`에도 있어야 한다.
- 카카오 콘솔 → 플랫폼 → Android에 패키지명 `kr.oinkoink.app`과 APK 서명 키의 **키 해시**가 등록돼 있어야 SDK 로그인이 된다. 지금은 EAS `preview` 서명 키만 등록했다. 다른 키로 서명한 APK(스토어 앱 서명 등)는 그 키 해시를 따로 등록한다.

## 앱 빌드(EAS)

> 아래는 프로젝트 당시의 EAS 구성이다. 기존 서버 주소를 사용하는 APK는 종료된 API에 연결할 수 없다. 새 환경에 연결할 때는 EAS 프로필의 API 주소를 바꾼다.

휴대폰에 설치할 APK는 Expo의 빌드 서비스(EAS)에서 만든다. 프로젝트는 Expo 팀 조직 `a303` 아래 [`eodisalka`](https://expo.dev/accounts/a303/projects/eodisalka)로 연결돼 있다. 빌드하려면 이 조직에 초대받은 Expo 계정이 필요하다. APK를 설치만 하는 사람은 계정이 없어도 된다.

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

| 프로필        | 용도                                              | 결과물 |
| ------------- | ------------------------------------------------- | ------ |
| `preview`     | 팀원·유저 테스트용 설치 파일                      | APK    |
| `production`  | 스토어 제출용 (버전 코드 자동 증가)               | AAB    |
| `development` | development build. `expo-dev-client` 설치 후 사용 | APK    |

- `.env`는 빌드 서버로 올라가지 않는다. 빌드한 앱이 부를 서버 주소(`EXPO_PUBLIC_API_URL`)는 `eas.json`의 각 프로필 `env`에 적는다.
- 앱 서명 키는 EAS가 만들고 보관한다. 키 파일을 저장소에 두지 않는다.
- 버전 코드는 EAS가 관리한다(`appVersionSource: remote`). `app.json`에 `versionCode`를 직접 쓰지 않는다.

## 앱 업데이트(OTA)

프로젝트 기간에는 GitLab의 `fe-ota-update` 작업이 master 머지 후 EAS Update의 `preview` 채널에 업데이트를 올렸다. 테스터는 릴리스된 앱을 받았고, develop 변경은 당시 웹 데모에서 먼저 확인했다.

- 휴대폰에서는 **앱을 완전히 껐다가 두 번 열면** 반영된다. 첫 실행에 내려받고, 다음 실행에 적용한다.
- 업데이트는 같은 `runtimeVersion`을 가진 APK에만 간다. 정책은 `fingerprint`라 네이티브 쪽이 바뀌면 값이 자동으로 바뀌고, 맞지 않는 옛 APK는 업데이트를 받지 않는다(앱이 꺼지는 것을 막음).

| 바뀐 것                                                                                                                                   | 반영 방법                |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| 화면·로직(TS/TSX), 스타일, 이미지                                                                                                         | master 머지 → 자동 OTA   |
| 네이티브 패키지 추가·업그레이드(`npx expo install`로 넣는 네이티브 모듈), `app.json`의 권한·플러그인·아이콘·스플래시, Expo SDK 업그레이드 | 새 APK 빌드 후 다시 설치 |

- `expo-updates`가 들어가기 전에 만든 APK는 OTA를 받지 못한다. 이후 만든 preview APK부터 받는다.
- 수동으로 올릴 때(이 폴더에서, Expo 로그인 필요): `npx eas-cli@latest update --channel preview --environment preview --platform android --message "<설명>"`. `.env`가 아니라 셸의 `EXPO_PUBLIC_API_URL`을 쓰므로 PowerShell은 `$env:EXPO_PUBLIC_API_URL="<새 배포 환경의 API 주소>"`를 먼저 실행한다.
- CI는 GitLab CI/CD 변수 `EXPO_TOKEN`(Masked·Protected, Expo 조직 `a303`의 액세스 토큰)으로 로그인한다.
- 올라간 업데이트 목록: [Expo 프로젝트 → Updates](https://expo.dev/accounts/a303/projects/eodisalka/updates)

## 스크립트

| 명령                                      | 역할                                         |
| ----------------------------------------- | -------------------------------------------- |
| `npm start`                               | Metro 개발 서버                              |
| `npm run android`                         | Metro 실행 후 Android 기기·에뮬레이터에 열기 |
| `npm run lint`                            | ESLint (`expo lint`)                         |
| `npm run format` / `npm run format:check` | Prettier 적용 / 검사                         |
| `npm run typecheck`                       | `tsc --noEmit`                               |
| `npm test`                                | Jest 단위 테스트 (`jest-expo` 프리셋)        |

커밋 전에 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`를 한 번 돌린다.

## 테스트

MR마다 CI의 `fe-check` job이 lint·build 다음에 `npm test`를 실행하고(job 로그의 test 구역), 실패하면 머지할 수 없다. 지금은 화면을 그리지 않는 순수 함수(문구·계산·API 응답 처리)만 테스트한다.

- 파일은 대상 파일 옆에 `<이름>.test.ts`로 둔다. 예: `features/notice/receipt.ts` → `receipt.test.ts`
- `src/app/` 아래에는 두지 않는다. Expo Router가 이 폴더의 파일을 화면(라우트)으로 읽는다.
- 공개하지 않은 함수는 테스트하려고 export하지 않는다. 그 함수를 쓰는 공개 함수의 결과로 확인한다.
- 날짜는 기기 시계를 쓰지 말고 `today` 같은 인자로 넘겨 고정한다.
- API를 부르는 코드는 `fetch`를 `jest.fn()`으로 바꾸고, `./config`를 `jest.mock`해서 mock JSON 대신 실 API 경로를 태운다. 예: `src/api/client.test.ts`

특정 파일만 돌릴 때는 `npm test -- receipt`처럼 파일 이름 일부를 넘긴다.

## 패키지 추가

Expo 패키지와 네이티브 모듈은 반드시 `npx expo install <패키지>`로 설치한다. SDK 57에 맞는 버전을 골라 준다. `npm install <패키지>`는 순수 JS 라이브러리에만 쓴다.

## 폴더 구조

```text
frontend/
├── app.json            # 앱 이름·패키지명·플러그인
├── src/
│   ├── app/            # Expo Router 라우트 (화면·레이아웃만)
│   ├── components/     # 도메인 무관 공통 UI
│   ├── features/       # 도메인별 화면·훅·타입
│   ├── api/            # HTTP 클라이언트·로그인 토큰·react-query 설정·mock
│   ├── hooks/          # 도메인 무관 공통 훅
│   ├── storage/        # 기기 저장(앱 SecureStore, 웹 localStorage)
│   ├── theme/          # 색·글꼴·간격 상수
│   └── utils/          # 순수 함수
├── assets/             # 글꼴·아이콘·이미지·mock 파일
├── plugins/            # Expo config plugin
├── public/             # 웹 정적 파일(카카오 공유 카드 이미지)
└── scripts/            # 지역 데이터 생성 스크립트
```

각 폴더의 README에 "여기에 무엇을 두는가"와 "두지 말 것"이 적혀 있다. `@/`는 `src/`를 가리키는 경로 별칭이다.

## 코드 규칙

- 함수·컴포넌트·훅 이름: [TypeScript/React 함수 네이밍](../docs/conventions/frontend/function-naming.md). ESLint는 케이스(camelCase·PascalCase)만 검사하고, 동사·대상 어휘는 리뷰에서 본다.
- import 경계: ESLint가 검사한다(`eslint.config.js`). `components`·`hooks`·`utils`·`theme`·`storage`는 `features`를 import하지 않는다. `features`는 `app`을 import하지 않는다. 한 기능이 다른 기능의 `screens/`를 import하지 않는다(`app` 라우트가 화면을 가져오는 것은 된다). `api`는 `features`를 import하지 않는다(mock 응답 표 `api/mocks/index.ts`만 예외, S15P31A303-728). 런타임 순환 import도 lint에서 걸린다. `expo lint`는 바뀐 파일만 다시 검사하므로, 순환을 고쳤는데도 오류가 남아 보이면 `npm run lint -- --no-cache`로 돌린다.
- 포맷: Prettier(작은따옴표, 100칸). `.editorconfig`와 같이 2칸 들여쓰기·LF.
- 환경변수: `EXPO_PUBLIC_` 접두사가 붙은 값만 앱에 들어간다. 비밀값은 앱 번들에 넣을 수 없으므로 서버에 둔다.

## 관련 문서

- [공통 작업 지침](../AGENTS.md), [프런트엔드 지침](AGENTS.md)
- [Git 컨벤션](../docs/conventions/git-convention.md), [Jira 컨벤션](../docs/conventions/jira-convention.md)
- [상태 관리 안내](../docs/conventions/frontend/state-management.md): 상태를 두는 곳, 서버 데이터(react-query) 규칙
- [Expo SDK 57 문서](https://docs.expo.dev/versions/v57.0.0/)

# 관심 지역 데이터

- `src/utils/region/regions.json`은 BE 지역 사전 마이그레이션의 2026-11-02 기준 데이터 284개를 담는다. 출처는 [행정표준코드관리시스템](https://www.code.go.kr/stdcode/regCodeL.do)이며, 원본 마이그레이션의 SHA-256도 JSON에 기록한다.
- BE 지역 사전이 변경되면 `node scripts/generate-region-data.cjs`로 JSON을 갱신하고 변경 내용을 검토한다. `npx prettier --write src/utils/region/regions.json`으로 형식을 맞춘 뒤 `node scripts/generate-region-data.cjs --check`로 원본과 대조한다. 기준일과 지역 개수가 바뀌면 생성 스크립트의 기준일 및 검증 조건도 함께 갱신한다.
- 사용자가 선택한 코드는 네이티브 SecureStore 또는 웹 localStorage의 별도 키에 저장한다. 저장값이 없으면 전국을 표시하며, 알 수 없는 코드나 손상된 값은 보존하고 재선택을 요청한다.

기능 폴더와 백엔드 업무 모듈의 대응은 [기능 폴더 안내](src/features/README.md#백엔드-업무-모듈과의-대응)를 참고한다.
