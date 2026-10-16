# S15P31A303-41 — 프론트엔드 프로젝트 생성 및 폴더 구조 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-41](https://ssafy.atlassian.net/browse/S15P31A303-41)
- 브랜치: `chore/S15P31A303-41-frontend-setup`
- 완료 기준:
  - [ ] 프레임워크 프로젝트 생성
  - [ ] `.nvmrc`·`engines`로 Node 버전, `packageManager`로 패키지 매니저 버전 고정
  - [ ] 폴더 구조 생성, 폴더마다 README에 "여기에 무엇을 두는가" 작성
  - [ ] 린터·포매터 설정, 네이밍 룰 반영
  - [ ] README에 로컬 실행 방법 정리

크기: 보통. 설정 파일이 여럿 생기지만 설계 결정은 S15P31A303-38에서 끝났고 앱 기능 코드는 없다.

## 왜 필요한가

S15P31A303-38에서 확정한 스택(Expo SDK 57, RN 0.86, TypeScript, Node 24, npm)으로 `frontend/`를 clone 직후 `npm install` → `npx expo start` 한 번에 빈 화면이 뜨는 상태로 만든다. 이후 화면·Dockerfile·e2e 티켓이 이 구조 위에서 진행된다.

## 할 일 — 파일 단위

생성 방식: `npx create-expo-app@5 --template default@sdk-57`로 scratchpad에 생성한 뒤 `frontend/`로 옮긴다. 기존 `frontend/AGENTS.md`, `frontend/CLAUDE.md`는 유지하고 `frontend/.gitkeep`은 삭제한다. 템플릿의 예제 화면(탭·explore)은 제거하고 빈 홈 화면 하나만 둔다. 템플릿이 설치한 의존성은 `expo-router`의 peer 관계 때문에 그대로 두고, 추가 라이브러리(react-query·zustand·webview 등)는 사용하는 티켓에서 `npx expo install`로 넣는다.

- `frontend/package.json`: `name`, `engines.node` `>=24.3 <25`, `packageManager` `npm@11.16.0`, scripts `start`·`android`·`lint`·`format`·`typecheck`.
- `frontend/.nvmrc`: `24`.
- `frontend/app.json`: 앱 이름·slug·`android.package`·`newArchEnabled`·`scheme`. 값은 열린 질문 참고.
- `frontend/tsconfig.json`: 템플릿 기본 + `@/*` → `src/*` 경로 별칭.
- `frontend/eslint.config.js`: `eslint-config-expo/flat` + `eslint-config-prettier`. 케이스 규칙만 `@typescript-eslint/naming-convention`으로 반영(변수·함수 camelCase, 타입·컴포넌트 PascalCase). 동사 어휘 규칙은 린트로 강제할 수 없어 README에서 네이밍 문서를 연결한다.
- `frontend/.prettierrc`: `.editorconfig`와 일치(2칸, LF). 나머지는 Prettier 기본값.
- `frontend/src/app/_layout.tsx`, `frontend/src/app/index.tsx`: 루트 레이아웃과 빈 홈 화면.
- `frontend/src/{app,components,features,api,stores,hooks,theme,utils}/README.md`: 각 폴더의 역할과 두지 말아야 할 것.
  - `app`: Expo Router 라우트·레이아웃만. 화면 로직은 `features`로.
  - `components`: 도메인과 무관한 공통 UI.
  - `features/<도메인>`: 화면 컴포넌트·API 훅·도메인 타입. 도메인 폴더는 해당 티켓에서 만든다.
  - `api`: HTTP 클라이언트, OpenAPI에서 생성한 타입.
  - `stores`: zustand 스토어. `hooks`: 도메인 무관 공통 훅. `theme`: 색·글꼴·간격 상수. `utils`: 순수 함수.
- `frontend/assets/`: 템플릿 아이콘·스플래시 유지.
- `frontend/README.md`: 요구 버전, 설치·실행 명령, Expo Go와 development build 구분, 폴더 구조 표, 네이밍·린트 문서 링크.
- `frontend/.env.example`: `EXPO_PUBLIC_API_URL`만 둔다. 실제 `.env`는 커밋하지 않는다.
- `.gitignore`(루트): Frontend 절을 Expo 기준으로 교체(`.expo/`, `expo-env.d.ts`, `android/`, `ios/`, `*.apk`, `*.aab`, `google-services.json`). Vite 항목은 제거한다.
- `docs/result/frontend/S15P31A303-41-frontend-setup.md`: 결과 문서.
- `docs/README.md`: 계획·결과 문서 색인에 추가.

## 검증 — 단계 → 확인 방법

- 설치 → `frontend/`에서 `npm ci` 성공, `package-lock.json` 생성.
- 호환성 → `npx expo-doctor` 경고 0건.
- 타입·린트 → `npm run typecheck`(`tsc --noEmit`), `npm run lint` 통과.
- 번들 → `npx expo export --platform android` 성공(네이티브 빌드 없이 JS 번들 생성 확인).
- 실행 → `npx expo start`로 Metro 기동 확인. 빈 화면은 Expo Go(Android 실기기) 또는 에뮬레이터에서 확인하며, 이 PC는 `ANDROID_HOME`이 비어 있어 에뮬레이터 실행 전 설정이 필요하다. 확인한 방법과 결과를 결과 문서에 실제대로 적는다.
- 형식 → `git diff --check`, 생성 파일의 LF·UTF-8 확인.

## 하지 않을 것

- Dockerfile·CI·e2e 설정(S15P31A303-48, 56 별도 티켓).
- react-query·zustand·webview·카카오맵 등 기능 라이브러리 설치.
- 스타일링 라이브러리(NativeWind) 결정·설치. 이 티켓은 `StyleSheet`만 쓴다.
- EAS 프로젝트 생성·`eas.json`·빌드 자격 증명.
- 커밋·push·MR은 각각 허락 후 수행. 머지는 사람이 한다.

## 열린 질문

- `app.json` 값 제안: `name` "어디살까", `slug` `eodisalka`, `android.package` `kr.oinkoink.app`, `scheme` `eodisalka`. 패키지명은 Play Console 첫 업로드 뒤에는 바꿀 수 없으므로 지금 확정이 필요하다.
- 루트 `.gitignore` 수정은 공용 파일 변경이라 머지 시 담당자 승인 대상일 수 있다. 이 티켓에 포함할지, 별도로 뺄지.
