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

## 로컬 실행

저장소를 클론한 뒤 Node.js 24와 npm을 준비하세요. 샘플 모드에서는 백엔드, Docker, 카카오 계정 없이 앱을 열 수 있습니다.

### 브라우저에서 샘플 실행

아래 명령은 저장소 루트에서 실행합니다. 마지막 명령을 실행하면 로컬 웹 주소가 터미널에 표시됩니다.

```bash
cd frontend
npm ci
cp .env.example .env
npm start -- --web
```

이미 `.env`가 있다면 복사 단계는 건너뛰고 `EXPO_PUBLIC_USE_MOCK=true`인지 확인하세요. Windows PowerShell에서 처음 복사할 때는 `Copy-Item .env.example .env`를 실행합니다.

로그인 화면에서 **카카오 로그인**을 누르면 샘플 모드가 가상 사용자로 홈 화면을 엽니다.

### Android 기기에서 실행

위와 같이 의존성을 설치하고 `.env`를 준비한 뒤 `npm start`로 QR 코드를 띄웁니다. 프로젝트의 Expo SDK와 호환되는 **Expo Go**에서 QR 코드를 스캔합니다. Android 에뮬레이터가 준비되어 있다면 터미널에서 `a`를 누릅니다.

### 실제 백엔드에 연결

[로컬 개발 환경](../README.md#-로컬-개발-환경)에서 백엔드를 띄우고, 기기나 브라우저에서 접근 가능한 API 주소를 `EXPO_PUBLIC_API_URL`에 넣습니다. `EXPO_PUBLIC_USE_MOCK=false`로 바꾼 뒤 Metro를 다시 시작합니다.

### Expo Go와 development build

| 방법              | 쓸 수 있을 때                                              | 명령                                  |
| ----------------- | ---------------------------------------------------------- | ------------------------------------- |
| Expo Go | 샘플 데이터로 앱 화면과 흐름을 볼 때 | `npm start` |
| development build | 카카오톡 앱 로그인·푸시 알림(FCM) 등 네이티브 모듈을 볼 때 | `npx expo run:android` 또는 EAS Build |

Android Expo Go는 SDK 53부터 원격 푸시 알림을 지원하지 않는다. 알림 기능부터는 development build를 쓴다.

## 외부 서비스 연결

네이티브 기능을 재현할 때는 본인 계정의 설정을 로컬 환경 변수 또는 해당 Expo 빌드 환경에 넣는다. 설정 예시는 [.env.example](.env.example)에 있다.

| 기능 | 설정 |
| --- | --- |
| 카카오 로그인 | 백엔드의 카카오 앱 환경 변수와 콘솔에 등록한 콜백 주소를 맞춘다. 네이티브 로그인을 재현하려면 `KAKAO_NATIVE_APP_KEY`와 APK 서명 키 해시도 등록한다. |
| 카카오 지도·공유 | 본인 배포 웹 주소를 `EXPO_PUBLIC_WEB_BASE_URL`에 지정한다. 카카오 지도는 등록한 도메인과 `EXPO_PUBLIC_KAKAO_MAP_JS_KEY`가 필요하다. 지도 키가 비어 있으면 OpenStreetMap을 사용한다. |
| EAS 빌드·OTA | 본인 계정에 프로젝트를 만들고 `EXPO_OWNER`, `EXPO_PROJECT_ID`를 설정한다. 어느 환경으로 빌드하든 실 API를 쓰려면 해당 EAS 환경에 API 주소와 목 모드 설정을 지정한다. |
| Android 원격 푸시 | `EXPO_PROJECT_ID`와 Firebase 앱에 맞는 설정 파일을 준비한다. `GOOGLE_SERVICES_JSON`에는 파일 경로를 넣고, FCM 서비스 계정은 Expo의 자격 증명 설정에서 연결한다. |

```bash
npx eas-cli@latest build -p android --profile preview
```

`preview`는 APK, `production`은 AAB를 빌드한다. 네이티브 플러그인이나 서명 설정을 바꾸면 새 APK가 필요하다. 포트폴리오에서 기본으로 연결된 Expo 프로젝트는 없으며, 프로젝트 ID를 설정하기 전에는 OTA가 꺼져 있다.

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
