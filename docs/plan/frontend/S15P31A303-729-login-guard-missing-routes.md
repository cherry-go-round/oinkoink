# S15P31A303-729 — 로그인하지 않아도 열리는 화면 3개를 로그인 가드에 등록

## 티켓·완료 기준

- 티켓: [S15P31A303-729](https://ssafy.atlassian.net/browse/S15P31A303-729)
- 브랜치: `fix/S15P31A303-729-login-guard-missing-routes`
- 완료 기준
  - [ ] 아래 3개 화면을 로그인 가드 목록에 등록한다
  - [ ] 로그아웃 상태로 세 주소를 열면 시작 화면으로 간다
  - [ ] `src/app` 아래 라우트 중 가드 목록에서 빠진 것이 더 없는지 확인한다
  - [ ] 로그인 상태에서는 세 화면이 그대로 열린다

## 왜 필요한가

- 로그아웃 상태에서 주소를 직접 열면 `/my-info/notifications`, `/applications/1`이 그대로 열리고 「잠시 문제가 생겼어요」가 뜬다(11/12 배포 웹). 서버가 요청을 거절해 남의 정보는 보이지 않지만, 시작 화면으로 가야 할 사람이 오류 화면을 본다.
- `frontend/src/app/_layout.tsx`의 `RootNavigator`는 `Stack.Protected guard={isSignedIn}` 안에 `Stack.Screen`으로 적은 화면만 가드한다. expo-router는 레이아웃에 적지 않은 라우트도 등록하지만 가드는 걸지 않는다(`expo-router/build/layouts/withLayoutContext.js`가 `Protected`의 자식만 `protectedScreens`에 넣는다).
- 최신 `origin/develop`(d469cc17)의 라우트 파일 전체를 가드 목록과 대조했다. 빠진 것은 아래 셋뿐이다.
  - `applications/[applicationId]`
  - `applications/[applicationId]/documents/[requirementId]`
  - `my-info/notifications`

## 할 일 — 파일 단위

- `frontend/src/app/_layout.tsx`: `Stack.Protected guard={isSignedIn}` 안에 위 3개의 `Stack.Screen`을 더한다. 같은 묶음(`applications/…`, `my-info/…`) 옆에 둔다. 다른 줄은 바꾸지 않는다.

## 검증 — 단계 → 확인 방법

- 고치기 전 재현 → 로컬 웹(mock 모드 `EXPO_PUBLIC_USE_MOCK=true`)에서 로그아웃 상태로 세 주소를 열어 화면이 그대로 열리는지 본다
- 고친 뒤 로그아웃 → 같은 세 주소가 시작 화면(`/start`)으로 가는지 본다. `/my-info`도 그대로 시작 화면으로 가는지 본다
- 고친 뒤 로그인(mock 「기존 회원」) → 세 화면이 그대로 열리는지 본다
- 가드 밖 화면 → `/auth/kakao/callback`이 로그아웃 상태에서도 열리는지 본다
- 실서버 모드(`EXPO_PUBLIC_USE_MOCK=false`) → 로컬 웹에서 로그아웃 상태로 세 주소를 다시 연다. 로그인 상태는 에뮬레이터 Expo Go의 딥링크로 세 화면이 열리는지 본다(로컬 웹은 CORS로 실 API를 부를 수 없다)
- 정적 검사·테스트 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`(frontend)

## 하지 않을 것

- `_layout.tsx` 밖의 파일 수정. 라우트 파일 정리는 -725, README는 -718, ESLint는 -721이 맡는다
- 가드 구조 변경(라우트 그룹으로 묶기 등)과, 목록에서 빠진 라우트를 자동으로 잡는 테스트·lint 규칙 추가
- 설치된 Android 앱(`eodisalka://…`)과 배포된 웹에서의 확인. 머지·배포 뒤에 남기고 결과 문서에 확인하지 못한 것으로 적는다

## 열린 질문

- 없음
