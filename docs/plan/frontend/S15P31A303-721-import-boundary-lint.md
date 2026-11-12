# S15P31A303-721 — import 경계 lint 규칙 추가와 순환 import 제거

## 티켓·완료 기준

- 티켓: [S15P31A303-721](https://ssafy.atlassian.net/browse/S15P31A303-721)
- 브랜치: `refactor/S15P31A303-721-import-boundary-lint` (`origin/develop` 7eeeb1e2 기준)
- 완료 기준:
  - [ ] 아래 세 규칙이 `eslint.config.js`에 있고 `npm run lint`가 통과한다.
  - [ ] 규칙을 어기는 import를 일부러 넣으면 lint가 실패하는 것을 규칙마다 확인한다(시험 코드는 커밋하지 않는다).
  - [ ] `api`가 `features`를 import하는 곳은 예외로 두고 이유를 주석으로 남긴다.
  - [ ] 런타임 순환 import가 0개다. 다시 생기면 lint에서 걸리게 `import/no-cycle`을 켠다(티켓 밖, 11/12 사용자 결정).
  - [ ] `frontend/README.md` 「코드 규칙」에 lint로 검사하는 경계를 적는다.

## 왜 필요한가

폴더별 README에 적은 의존 규칙을 지금은 사람이 지킨다. 패키지 구조를 외부에 보여 줄 예정(S15P31A303-588)이라, 규칙이 깨지면 CI의 `fe-check`(`npm run lint`)에서 걸리게 한다. 7eeeb1e2 기준으로 세 규칙의 위반은 0건, 런타임 순환 import는 1개다.

## 할 일 — 파일 단위

- `frontend/eslint.config.js`: `import/no-restricted-paths` 규칙을 `src/**/*.ts(x)`에 `error`로 추가한다. `eslint-config-expo`에 이미 들어 있는 `eslint-plugin-import` 2.32.0의 규칙이라 새 의존성은 없다. import 경로를 실제 파일로 풀어서 검사하므로 `@/` 별칭과 상대 경로, `import type`을 모두 잡는다.
  - `src/components`·`src/hooks`·`src/utils`·`src/theme` → `src/features` 금지.
  - `src/features` → `src/app` 금지.
  - 다른 기능의 `screens/` 금지. `src/features` 아래 폴더 이름을 설정 파일에서 읽어 기능마다 구역을 만든다(기능 폴더가 늘어도 설정을 고치지 않는다). 같은 기능 안의 `screens/`와 `src/app` 라우트의 import는 허용한다.
  - `src/api`에는 경계 규칙을 걸지 않는다. `api/mocks/index.ts`가 기능의 mock·타입을, `api/client.ts`가 `features/auth/types`의 타입을 가져오고, mock 구조 정리는 S15P31A303-728에서 한다는 이유를 주석으로 남긴다.
  - 같은 블록에 `import/no-cycle`을 `error`로 켠다. 같은 플러그인의 규칙이고 `import type`은 세지 않는다. `src/api`도 포함해 `src` 전체에 건다.
- `frontend/src/features/documentCheck/mocks.ts`: `ApiError`를 `@/api/client` 대신 다른 mock 파일처럼 `@/api/apiError`에서 가져온다(한 줄).
- `frontend/README.md` 「코드 규칙」 절: lint가 검사하는 경계 세 가지와 `api` 예외, 순환 import 검사를 한 항목으로 적는다. `expo lint`는 바뀐 파일만 다시 검사해 순환 오류가 캐시에 남을 수 있으므로 `--no-cache`로 다시 돌리는 방법도 같이 적는다. 다른 절은 고치지 않는다(-718 담당).
- `docs/result/frontend/S15P31A303-721-import-boundary-lint.md`: 결과 문서. 순환 import 확인 방법을 적는다.

## 검증 — 단계 → 확인 방법

- 규칙 적용 뒤 기존 코드 → `frontend`에서 `npm run lint` 통과.
- 규칙마다 실패 확인 → 임시 파일에 위반 import를 넣고 `npm run lint`가 실패하는지 본다. 별칭·상대 경로를 둘 다 넣고, 같은 기능의 `screens/` import는 걸리지 않는지도 본다. 임시 파일은 지우고 `git status`로 확인한다.
- 런타임 순환 import 0개 → `import/no-cycle`을 켠 상태에서 `npm run lint -- --no-cache`가 통과하는지 본다(`import type`은 런타임 순환이 아니라 이 규칙이 세지 않는다). `documentCheck/mocks.ts`를 고치기 전에는 같은 명령이 이 순환 1개를 보고하는지도 본다.
- 나머지 검사 → `npm run typecheck`, `npm run format:check`, `npm test`.

## 하지 않을 것

- `src/api` → `src/features` import 정리와 mock 구조 변경(S15P31A303-728).
- `src/stores`, 「다른 기능의 `components/` import 금지」 같은 더 엄격한 규칙.
- `frontend/README.md`의 다른 절, `frontend/src/*/README.md`, 새 의존성 추가.

## 열린 질문

- 없음. `import/no-cycle` 상시 적용과 브랜치 type `refactor/`는 11/12 사용자가 정했다.
