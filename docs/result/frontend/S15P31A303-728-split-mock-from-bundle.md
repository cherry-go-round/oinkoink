# S15P31A303-728 — mock 응답을 배포 번들에서 분리

## 1. 머리말

- 티켓: [S15P31A303-728](https://ssafy.atlassian.net/browse/S15P31A303-728)
- 브랜치: `refactor/S15P31A303-728-split-mock-from-bundle` (`origin/develop` 764231d9 기준)
- 계획서: [S15P31A303-728-split-mock-from-bundle.md](../../plan/frontend/S15P31A303-728-split-mock-from-bundle.md)
- 한 줄 요약: `src/api/client.ts`가 mock 응답 표를 mock 모드 빌드에서만 불러오게 해, 배포 번들(웹·Android)에서 mock PDF 914KB와 mock 코드 약 58KB를 뺐다. `src/api` → `features` import는 `api/mocks/index.ts` 한 곳만 남기고 lint 경계에 넣었다.

## 2. 구조

| 파일                              | 바뀐 것                                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/api/client.ts`      | `./mocks` 정적 import 삭제 → `getMockEnvelope` 안에서 조건부 `require`. `features/auth/types`의 `TokenResponse` import 삭제 → 같은 모양의 타입을 파일 안에 둠 |
| `frontend/src/api/config.ts`      | `isMockApi` 주석에 「`client.ts`와 같은 식, 같이 고친다」                                                                                                     |
| `frontend/src/api/mocks/index.ts` | 맨 위에 `import/no-restricted-paths` 끄기와 이유(이 파일만 예외)                                                                                              |
| `frontend/eslint.config.js`       | `src/api` 예외 주석 삭제, zone 추가(`./src/api`는 `./src/features`를 import하지 않음)                                                                         |
| `frontend/src/api/README.md`      | 「mock과 배포 번들」 절 추가, `mocks/` 줄과 「실 API로 바꾸기」 보충                                                                                          |
| `frontend/README.md`              | 「코드 규칙」의 import 경계 문장에서 「`api`는 아직 검사하지 않는다」를 바꿈                                                                                  |

## 3. 코드

- **왜 `require`이고 왜 `process.env`를 직접 비교하나.** 정적 `import`는 쓰이는 분기와 상관없이 번들에 들어간다. `babel-preset-expo`는 production 번들에서 `process.env.EXPO_PUBLIC_*`를 글자로 바꾸고, Metro는 dev가 아닐 때(`metro-transform-worker`의 `if (!options.dev)`) 상수 분기를 접은 뒤 의존성을 모은다. 그래서 `'false' !== 'false' ? require('./mocks') : undefined`는 `undefined`가 되고 `require`가 사라진다. `config.ts`에서 import한 `isMockApi`는 다른 모듈의 값이라 접히지 않는다(계획서의 작은 시험에서 확인). 이 때문에 `config.ts`와 `client.ts`에 같은 식이 두 번 있고, 양쪽 주석과 `api/README.md`에 「같이 고친다」를 적었다.
- **실 API 경로는 그대로.** 바뀐 곳은 mock 모드에서만 불리는 `getMockEnvelope` 안이다. 배포 번들에서 `client.ts` 모듈을 잘라 비교하면, 바뀌기 전·후 차이는 압축기가 붙인 지역 이름과 mock 부분(`require` 삭제, 의존성 4개 → 3개)뿐이다.
- **mock 모드 빌드·개발 서버.** `EXPO_PUBLIC_USE_MOCK`이 없거나 `true`면 조건이 참이라 `./mocks`를 불러온다. 개발 서버는 상수 분기를 접지 않으므로 값과 상관없이 `mocks/`가 번들에 들어간다(실 API 모드면 쓰이지 않음).
- **`TokenResponse`.** 재발급 응답에서 쓰는 두 필드만 `client.ts`에 같은 이름으로 둔다. `features/auth/types`의 타입은 그대로다(가입 응답 등에서 씀).
- **lint 예외를 glob이 아니라 파일 주석으로 둔 이유.** `eslint-plugin-import`의 target glob은 `path.resolve`한 Windows 경로(`\`)와 맞지 않아 로컬에서 조용히 검사가 빠진다. `./src/api` 전체를 막고, 예외는 `api/mocks/index.ts` 맨 위 한 줄로 드러냈다.

## 4. 검증 결과

### 배포 번들 비교(바꾸기 전·후)

`frontend`에서 `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api EXPO_PUBLIC_USE_MOCK=false`로 `npx expo export --platform web` / `--platform android --no-bytecode`. mock 포함 여부는 mock 파일마다 그 파일에만 있는 한글 문자열 최대 5개를 번들에서 찾아 판정했다(번들은 한글을 `\uXXXX`로 적음).

| 항목                      | 웹 전       | 웹 후                 | Android 전                 | Android 후            |
| ------------------------- | ----------- | --------------------- | -------------------------- | --------------------- |
| 진입 번들 `entry-*.js`    | 3,692,644 B | 3,634,067 B (−58,577) | 4,359,750 B                | 4,301,223 B (−58,527) |
| mock PDF(914,253 B)       | 있음        | 없음                  | 있음(`metadata.json` 자산) | 없음                  |
| 문자열이 발견된 mock 파일 | 14          | 7                     | 14                         | 7                     |

빠진 mock: `api/mocks/index.ts`, `evidence`·`commute`·`documentCheck`·`houseLike`·`applicationRecord`·`statusConfirmation`·`multipleApplication`의 `mocks.ts`.
남은 mock(화면·기능 `api.ts`가 직접 import): `additionalQuestions`(+`mockCatalog.json`), `announcementDetail`, `announcements`, `application`, `auth`, `home`, `profile`. 11/12 결정으로 그대로 둔다.

### 그 밖의 확인

| 명령·확인 방법                                                                                | 결과                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint -- --no-cache`                                                                  | 통과(오류·경고 0)                                                                                                                                                                     |
| `npm run typecheck`                                                                           | 통과                                                                                                                                                                                  |
| `npm run format:check`                                                                        | 통과                                                                                                                                                                                  |
| `npm test`                                                                                    | 81 스위트, 910 테스트 통과. `client.test.ts`는 그대로 `./config`를 mock해 실 API 경로(재발급·오류 변환)를 탄다                                                                        |
| 경계 규칙: 임시 `src/api/boundaryProbe.ts`에서 `@/features/auth/types` import 후 `npx eslint` | `import/no-restricted-paths` 오류. 같은 실행에서 `api/mocks/index.ts`는 통과. 임시 파일은 지우고 `git status`로 확인                                                                  |
| mock 모드 빌드: `EXPO_PUBLIC_USE_MOCK` 없이 `npx expo export --clear --platform web`          | 진입 번들 3,692,643 B, mock PDF·`evidence` 등 문자열 있음(바꾸기 전과 같음)                                                                                                           |
| mock 모드 빌드를 로컬 정적 서버로 띄워 내장 브라우저로 확인                                   | 카카오 로그인(mock) → 홈, 상태 확인 시트 숨기기, 공고 목록, 공고 상세(제주 청년 매입임대)·유형 선택, 공고 원문 PDF 뷰어(mock PDF 200 OK, 1/29쪽), 신청 관리 목록이 mock 데이터로 뜬다 |
| mock 모드 개발 서버(`EXPO_PUBLIC_USE_MOCK=true npx expo start --web --port 8093`)             | 시작 화면에 개발용 시나리오 전환이 보이고, 「신규 회원」을 고른 뒤 카카오 로그인 → 회원가입 약관 화면으로 간다                                                                        |
| 실 API 모드 빌드를 로컬 정적 서버로 띄워 카카오 로그인 누르기                                 | `https://oinkoink.kr/api/auth/kakao/authorize-url`로 요청이 나가고 CORS로 막힌다(로컬 웹에서 예상한 결과). mock 자산 요청 없음                                                        |
| 배포 번들의 `client.ts` 모듈 비교(전·후, 숫자 지움)                                           | 실 API 경로는 지역 이름만 다르고 같다. mock 부분만 `require` 삭제                                                                                                                     |

- 생략·실행 불가 항목과 이유:
  - 실 API 모드에서 로그인·공고 목록·공고 상세·신청 기록의 **실제 응답 확인은 하지 못했다.** 로컬 웹은 서버 CORS로 실 API를 못 부르고, 에뮬레이터 Expo Go 확인은 하지 않았다(포트 8081을 다른 세션이 쓰고 있었고, 로그인에 사용자 계정이 필요함). 대신 위의 요청 주소 확인과 번들 모듈 비교, `client.test.ts`로 실 API 경로가 바뀌지 않았음을 확인했다.
- 알게 된 것: Metro 변환 캐시는 `EXPO_PUBLIC_` 값이 바뀌어도 그대로 쓰인다. 같은 폴더에서 `USE_MOCK=false`로 내보낸 직후 값 없이 다시 내보내면 mock이 빠진 번들이 나왔고, `--clear`를 붙이면 정상이었다. `config.ts`의 `isMockApi`도 같은 방식이라 이번 변경 전부터 있던 성질이다. CI(`.gitlab-ci.yml`)는 `.npm/`만 캐시하므로 영향이 없다. `api/README.md`의 확인 명령에 `--clear`를 넣었다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop` c92fbd21(-724·-678·-675 머지 포함)로 충돌 없이 rebase했다. rebase 뒤 `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`(81 스위트·910 테스트)를 다시 통과했다. 배포 설정 웹 번들도 `--clear`로 다시 내보내 진입 번들 3,631,414 B, mock PDF 없음, `api/mocks`·`evidence`·`commute` 문자열 없음을 확인했다(Android는 rebase 뒤 다시 내보내지 않음).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「mock 모드가 아닐 때 mock 모듈을 불러오지 않게 한다」는 `src/api/mocks`와 그것만 쓰는 기능 mock 7개, mock PDF까지만 채웠다. 화면·기능 `api.ts`가 직접 import하는 기능 mock 7개는 배포 번들에 남는다(11/12 사용자 결정으로 범위 밖, 후속 티켓 없음).
  - 「실 API 모드에서 로그인·공고 목록·공고 상세·신청 기록이 그대로 동작」은 실제 서버 응답으로 확인하지 못했다(위 생략 항목).
- 남은 작업·위험: `config.ts`와 `client.ts`의 조건식이 어긋나면 mock 모드에서 `MOCK_NOT_FOUND`가 나거나 배포에 mock이 다시 들어간다. 양쪽 주석과 README로만 묶여 있다.
- 전달 상태: 커밋·push 완료, MR 생성·머지는 사용자가 한다. Jira -728은 「진행 중」(머지 확인 뒤 완료).
