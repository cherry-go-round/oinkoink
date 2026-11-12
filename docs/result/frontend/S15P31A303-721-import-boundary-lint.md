# S15P31A303-721 — [FE] import 경계 lint 규칙 추가와 순환 import 제거

## 1. 머리말

- 티켓: [S15P31A303-721](https://ssafy.atlassian.net/browse/S15P31A303-721)
- 브랜치: `refactor/S15P31A303-721-import-boundary-lint`
- 계획서: [S15P31A303-721-import-boundary-lint.md](../../plan/frontend/S15P31A303-721-import-boundary-lint.md)
- 한 줄 요약: 폴더 사이 import 경계 세 가지와 런타임 순환 import를 ESLint가 `error`로 잡게 했고, 하나 있던 순환 import를 없앴다.

## 2. 구조

- `frontend/eslint.config.js`: `src/**/*.ts(x)`에 `import/no-restricted-paths`(경계 세 가지)와 `import/no-cycle`을 추가했다. 새 의존성은 없다.
- `frontend/src/features/documentCheck/mocks.ts`: `ApiError`를 `@/api/client` 대신 `@/api/apiError`에서 가져온다(한 줄).
- `frontend/README.md` 「코드 규칙」: lint가 검사하는 경계와 캐시 주의를 한 항목으로 적었다.

## 3. 코드

- **규칙 선택:** `eslint-config-expo`에 이미 들어 있는 `eslint-plugin-import` 2.32.0의 `import/no-restricted-paths`를 썼다. import 경로를 실제 파일로 풀어서 보기 때문에 `@/` 별칭, 상대 경로, `import type`을 모두 잡는다. ESLint 기본 `no-restricted-imports`는 적힌 문자열만 봐서 상대 경로를 정확히 가리지 못한다.
- **경계 세 가지:**
  - `src/components`·`src/hooks`·`src/utils`·`src/theme` → `src/features` 금지.
  - `src/features` → `src/app` 금지.
  - 다른 기능의 `screens/` 금지. 설정 파일이 `src/features` 아래 폴더 이름을 읽어 기능마다 구역을 하나씩 만든다(「기능 A의 `screens/`를 A가 아닌 기능이 가져오면 오류」). 기능 폴더가 늘어도 설정을 고치지 않는다. 같은 기능 안의 `screens/`와 `src/app` 라우트의 import는 걸리지 않는다.
- **`src/api` 예외:** `api`에는 경계를 걸지 않고 이유를 주석으로 남겼다. `api/mocks/index.ts`가 기능의 mock·타입을, `api/client.ts`가 `features/auth/types`의 타입을 가져온다. mock 구조 정리는 S15P31A303-728에서 한다.
- **순환 import:** `api/client.ts` → `api/mocks/index.ts` → `features/documentCheck/mocks.ts` → `api/client.ts`였다. mock 파일 중 `documentCheck/mocks.ts`만 `ApiError`를 `client`에서 가져왔고, 다른 mock 파일과 같이 `apiError`로 바꿔 끊었다.
- **`import/no-cycle` 상시 적용(티켓 밖, 11/12 사용자 결정):** mock 파일이 `@/api/client`에서 값을 하나만 가져와도 같은 순환이 다시 생기므로 lint에서 막는다. `import type`은 런타임에 사라져 세지 않는다. `src/api`도 포함해 `src` 전체에 건다.
- **캐시 주의:** `expo lint`는 바뀐 파일만 다시 검사한다(`.expo/cache/eslint`). 순환 검사는 여러 파일을 같이 보는 규칙이라, 순환을 고쳐도 바뀌지 않은 쪽 파일의 옛 오류가 남아 보였다. `npm run lint -- --no-cache`로 돌리면 사라진다. CI는 `.npm/`만 캐시해 매번 전체를 검사하므로 영향이 없다. `package.json`의 `lint` 스크립트는 고치지 않고 README와 설정 주석에 방법을 적었다.

## 4. 검증 결과

`frontend/`에서 `origin/develop` 7eeeb1e2 기준으로 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| 규칙만 넣고 `npm run lint`(mock 수정 전) | 실패. `import/no-cycle` 오류 3건이 모두 위 순환 1개(`api/client.ts`, `api/mocks/index.ts`, `documentCheck/mocks.ts`). 경계 위반은 0건 |
| `npm run lint -- --no-cache`(mock 수정 후) | 성공(오류·경고 0). 런타임 순환 import 0개 |
| 임시 파일로 위반 시험 + `npm run lint -- --no-cache` | 실패(오류 15건, 모두 임시 파일). 아래 표 참고. 임시 파일은 지웠고 `git status`에 남지 않았다 |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npm test -- --ci` | 74개 스위트, 893개 테스트 통과 |

임시 파일에 넣은 import와 결과:

| 넣은 곳 | import | 결과 |
| --- | --- | --- |
| `components`·`hooks`·`utils`·`theme` | `@/features/auth/types`, `../features/auth/types`(`theme`은 `import type`) | 네 폴더 모두 두 줄 다 오류 |
| `features/home` | `@/app/_layout`, `../../app/_layout` | 둘 다 오류 |
| `features/home`, `features/home/screens` | `@/features/schedule/screens/ScheduleScreen`, `../schedule/screens/ScheduleScreen`, `../../schedule/screens/ScheduleScreen` | 셋 다 오류 |
| `features/home`, `features/home/screens` | `./screens/HomeScreen`, `./HomeScreen`(같은 기능) | 오류 없음 |
| `utils` 두 파일이 서로 import | `./cycleProbeB` ↔ `./cycleProbeA` | 두 파일 모두 `import/no-cycle` 오류 |

- 생략·실행 불가 항목과 이유: CI의 `npx expo export --platform android`는 돌리지 않았다. 앱 코드 변경은 같은 클래스를 다른 파일에서 가져오는 한 줄이고 타입 검사·테스트로 확인했다. 앱 화면은 띄워 보지 않았다.
- 최신 기준 브랜치 반영 여부: 구현 전에 `origin/develop` 7eeeb1e2로 rebase했고, 검증 뒤 다시 fetch했을 때도 7eeeb1e2였다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 로컬에서 순환을 고친 뒤 옛 오류가 남아 보일 수 있다(위 캐시 주의). `lint` 스크립트를 `expo lint --no-cache`로 바꾸면 없어지지만 로컬 lint가 매번 전체 검사(이 PC에서 약 30초)가 된다. 이번에는 바꾸지 않았다.
  - `src/api` → `src/features` 경계와 `src/stores`는 검사하지 않는다(S15P31A303-728 뒤).
  - 같은 묶음의 -718이 `frontend/README.md`의 다른 절을 고친다. 절이 달라 충돌은 없을 것으로 보지만 나중에 머지하는 쪽이 확인한다.
- 전달 상태: 커밋 전. `eslint.config.js`는 FE 공용 설정이다. push·MR·머지는 하지 않았다.
