# S15P31A303-41 — 프론트엔드 프로젝트 생성 및 폴더 구조 정리

## 1. 머리말

- 티켓: [S15P31A303-41](https://ssafy.atlassian.net/browse/S15P31A303-41)
- 브랜치: `chore/S15P31A303-41-frontend-setup`
- 계획서: [작업 계획](../../plan/frontend/S15P31A303-41-frontend-setup.md)
- 한 줄 요약: Expo SDK 57 프로젝트를 `frontend/`에 만들고, clone 후 `npm install` → `npx expo start`로 빈 홈 화면이 뜨는 상태까지 세팅했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | Expo SDK 57 템플릿 의존성, `engines.node`, `packageManager`, 스크립트 |
| `frontend/.nvmrc` | `24` |
| `frontend/app.json` | 앱 이름 어디살까, slug `eodisalka`, Android 패키지 `kr.oinkoink.app`, Expo Router·스플래시 플러그인 |
| `frontend/tsconfig.json` | 템플릿 기본 + `@/*` → `src/*` 별칭 |
| `frontend/eslint.config.js`, `.prettierrc`, `.prettierignore` | ESLint(Expo 설정 + 케이스 네이밍 규칙) · Prettier |
| `frontend/.env.example` | `EXPO_PUBLIC_API_URL` |
| `frontend/.gitignore` | 템플릿 제공 |
| `frontend/src/app/` | `_layout.tsx`(Stack), `index.tsx`(빈 홈 화면) |
| `frontend/src/{app,components,features,api,stores,hooks,theme,utils}/README.md` | 폴더별 "둘 것 · 두지 말 것" |
| `frontend/assets/images/` | 템플릿 아이콘·스플래시 6개 |
| `frontend/README.md` | 요구 버전, 로컬 실행, Expo Go/development build, 스크립트, 폴더 구조, 코드 규칙 |
| `.gitignore`(루트) | Frontend 절을 Vite → Expo 기준으로 교체, `google-services.json`·서명 키 추가 |
| `docs/plan/frontend/`, `docs/result/frontend/` | 이 티켓의 계획·결과 |

`frontend/.gitkeep`은 삭제했다. `frontend/AGENTS.md`, `frontend/CLAUDE.md`는 그대로다.

## 3. 코드

템플릿은 `npx create-expo-app@5 --template default@sdk-57`로 scratchpad에 생성한 뒤 필요한 파일만 `frontend/`로 옮겼다. 템플릿의 예제 화면(탭·explore)과 Themed 컴포넌트, 템플릿용 `AGENTS.md`·`README.md`·`scripts/reset-project.js`·iOS 아이콘 번들은 가져오지 않았다.

의존성은 템플릿 목록을 그대로 두었다. `react-native-web`·`react-dom`·`@expo/ui` 등 지금 쓰지 않는 패키지도 있지만, `expo-router`의 peer 의존성이라 빼면 설치 경고가 생긴다. 추가 라이브러리는 사용하는 티켓에서 `npx expo install`로 넣는다.

`app.json`의 `newArchEnabled`는 처음에 명시했다가 뺐다. SDK 57은 New Architecture만 지원해 스키마에서 해당 키를 거부한다(`expo-doctor` 실패). `experiments.typedRoutes`·`reactCompiler`는 템플릿 기본값을 유지했다.

ESLint는 `eslint-config-expo/flat` + `eslint-config-prettier` 위에 `@typescript-eslint/naming-convention`으로 케이스 규칙만 추가했다. 변수·함수는 camelCase(컴포넌트는 PascalCase, 상수는 UPPER_CASE), 타입은 PascalCase, 객체 리터럴·타입 속성은 API 응답 필드 보존을 위해 검사하지 않는다. 함수 네이밍 문서의 동사·대상 어휘는 린트로 강제할 수 없어 README에서 문서를 연결했다.

ESLint는 9.39.5다. 10으로 올리면 `eslint-config-expo` 57이 쓰는 `eslint-plugin-react` 7이 `context.getFilename` 제거로 깨진다(`react/display-name` 로딩 오류 확인). npm이 9.39.5를 deprecated로 경고하지만 Expo 설정이 10을 지원할 때까지 9를 유지한다.

Prettier는 템플릿 코드 스타일(작은따옴표, 100칸)을 따랐다. 들여쓰기·LF는 `.editorconfig`와 같다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm install` (frontend) | 성공. 843개 패키지, `package-lock.json` 생성. `unrs-resolver` postinstall 미승인 경고는 린트 동작에 영향 없음 |
| `npx expo-doctor` | 21/21 통과 (`newArchEnabled` 제거 후) |
| `npm run typecheck` (`tsc --noEmit`) | 통과, 출력 없음 |
| `npm run lint` (`expo lint`) | 통과. `eslint --print-config`로 `naming-convention` 규칙 적용 확인 |
| `npm run format:check` | 통과 (README·tsconfig에 `prettier --write` 적용 후) |
| `npx expo export --platform android` | 성공. Android Hermes 번들 2.7MB 생성 |
| `CI=1 npx expo start` 후 `curl` | 매니페스트 200, `expo-router/entry.bundle?platform=android` 200(1384 모듈, 5.2초 번들). 확인 후 Metro 종료 |
| `git diff --check` | 성공, 출력 없음 |

- 생략·실행 불가 항목과 이유: 실제 기기·에뮬레이터에서 빈 화면을 눈으로 확인하지 않았다. 이 PC는 `ANDROID_HOME`이 비어 있고 Expo Go 기기가 연결되어 있지 않다. Metro가 Android 번들을 정상 제공하는 것까지 확인했으므로, 화면 확인은 MR 전에 사용자가 Expo Go로 한 번 열어 본다.
- 최신 기준 브랜치 반영 여부: 브랜치를 `origin/develop`(`4d45dcd`)에서 분리했고 그 뒤 원격 변경은 확인하지 않았다. 커밋 후 MR 전에 `git fetch origin` · `git rebase origin/develop`을 수행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다섯 항목(프로젝트 생성, Node·npm 고정, 폴더 README, 린터·포매터·네이밍, README 실행 방법)을 모두 반영했다.
- 남은 작업·위험:
  - 실기기 화면 확인은 사용자가 한다.
  - 루트 `.gitignore`는 공용 파일이라 머지 시 담당자 승인 대상일 수 있다.
  - ESLint 9 deprecated 경고는 `eslint-config-expo`가 ESLint 10을 지원하면 올린다.
  - 스타일링 라이브러리·react-query·zustand·카카오맵 WebView는 각 기능 티켓에서 추가한다.
- 전달 상태: 미커밋·미push·MR 없음. 커밋·push·MR은 각각 허락 후 진행한다.
