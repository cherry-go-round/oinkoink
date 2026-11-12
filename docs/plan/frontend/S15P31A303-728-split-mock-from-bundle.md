# S15P31A303-728 — mock 응답을 배포 번들에서 분리

## 티켓·완료 기준

- 티켓: [S15P31A303-728](https://ssafy.atlassian.net/browse/S15P31A303-728)
- 브랜치: `refactor/S15P31A303-728-split-mock-from-bundle` (`origin/develop` 764231d9 기준)
- 완료 기준(티켓 본문):
  - [ ] 먼저 배포 번들에 mock 코드와 PDF가 실제로 들어가는지 확인한다.
  - [ ] 들어간다면, mock 모드가 아닐 때 mock 모듈을 불러오지 않게 한다.
  - [ ] `api`가 `features`를 import하는 곳을 없애거나 mock 전용 진입점 한 곳으로 줄인다.
  - [ ] mock 모드(`EXPO_PUBLIC_USE_MOCK=true`)에서 기존 mock 화면이 그대로 동작한다.
  - [ ] 실 API 모드에서 로그인·공고 목록·공고 상세·신청 기록이 그대로 동작한다.

## 왜 필요한가 — 1단계 확인 결과(코드 변경 전)

배포와 같은 값(`EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`, `EXPO_PUBLIC_USE_MOCK=false`)으로 `npx expo export`를 돌려 결과를 열어 봤다. CI의 웹 배포(`expo export --platform web`)와 OTA(`eas update`, Android)가 같은 Metro 번들을 쓴다. Android는 문자열을 찾으려고 `--no-bytecode`로 내보냈다(바이트코드 여부는 들어가는 모듈에 영향이 없다).

확인 방법: mock 파일마다 「그 파일에만 있는 한글 문자열」을 최대 5개 골라 번들 JS에서 찾았다(번들은 한글을 `\uXXXX`로 적어 두 형태를 모두 찾음).

| 항목                         | 웹                                                               | Android                                        |
| ---------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| 진입 번들(`entry-*.js`) 크기 | 3,692,644 B                                                      | 4,359,750 B                                    |
| mock PDF(914,253 B)          | `assets/assets/mock/jeju-youth-purchase-notice.*.pdf`로 내보내짐 | `metadata.json` 자산 목록에 있음(OTA로 내려감) |
| 문자열이 발견된 mock 파일    | 16개 중 14개(나머지는 고유 문자열이 없어 판정 불가)              | 웹과 같음                                      |

→ **mock 코드와 PDF 모두 배포 번들에 들어간다.**

### 작은 시험 — `client.ts`만 바꿨을 때

`client.ts`의 `import { findMockResponse } from './mocks'`를 지우고, mock 응답을 찾는 곳에서 `process.env.EXPO_PUBLIC_USE_MOCK !== 'false' ? require('./mocks') : …`로 불렀다. `babel-preset-expo`가 빌드 때 `EXPO_PUBLIC_` 값을 글자로 바꾸고, Metro가 production 번들에서 `'false' !== 'false'` 같은 상수 분기를 지운 뒤 의존성을 모으기 때문에 `require`가 사라진다. 시험 뒤 코드는 되돌렸다.

| 항목           | 웹                                                                                                                               | Android               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 진입 번들 크기 | 3,634,085 B (−58,559)                                                                                                            | 4,301,241 B (−58,509) |
| mock PDF       | 없음                                                                                                                             | 없음                  |
| 빠진 mock 파일 | `api/mocks/index.ts`, evidence, commute, documentCheck, houseLike, applicationRecord, statusConfirmation, multipleApplication 등 | 같음                  |
| 남은 mock 파일 | additionalQuestions(+`mockCatalog.json`), announcementDetail, announcements, application, auth, home, profile                    | 같음                  |

남는 이유는 `client.ts`가 아니라 기능 코드가 `mocks.ts`를 직접 import하기 때문이다. 원본 크기 합계 약 200KB(가장 큰 것은 `announcementDetail/mocks.ts` 68KB, `additionalQuestions/mockCatalog.json` 62KB).

| 남은 mock                      | 불러오는 곳(mock 모드가 아니어도 불러옴)                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `announcements/mocks.ts`       | `AnnouncementListScreen`의 `initialFilters`(실제 화면이 쓰는 기본 필터값이 mock 파일에 있음)                          |
| `home/mocks.ts`                | `HomeScreen`(`MOCK_TODAY`·시나리오), `ScheduleScreen`(`MOCK_TODAY`), `home/MockScenarioSwitcher`                      |
| `announcementDetail/mocks.ts`  | `announcementDetail/api.ts`, `MockScenarioSwitcher`                                                                   |
| `additionalQuestions/mocks.ts` | `additionalQuestions/api.ts`, `MockQuestionGroupSwitcher`, `announcementDetail/mocks.ts`                              |
| `application/mocks.ts`         | `ApplicationListScreen`의 시나리오 목록(-724가 머지되어 스위처는 `src/components/MockScenarioSwitcher.tsx` 하나가 됨) |
| `auth/mocks.ts`                | `StartScreen`·`SignupScreen`의 기본 시나리오, `auth/MockScenarioSwitcher`                                             |
| `profile/mocks.ts`             | `profile/api.ts`                                                                                                      |

이것까지 빼려면 기능 파일 12개 이상(화면·`api.ts`·시나리오 목록)을 고쳐야 하고, -720(진행 중, `features/application/api.ts`·`documentCheck/api.ts`·`announcements` 훅 등)·-727(공고 상세 화면 나누기)과 같은 파일이 겹친다.

## 선택지와 추천

**추천: A — `src/api`만 고친다(오늘 넣어도 되는 범위).**

- A. **`src/api`만 고치기(추천)**: `client.ts`가 mock 모드 빌드에서만 `./mocks`를 불러오게 한다. 효과는 PDF 914KB와 mock 약 58KB(웹·Android 각각)를 배포 번들에서 빼는 것이다. `api` → `features` import는 `api/mocks/index.ts`(mock 전용 진입점) 한 곳만 남기고 lint 경계에 넣는다. 고치는 파일은 `client.ts`·`eslint.config.js`·`api/README.md`와 문서뿐이고 다른 티켓과 겹치지 않는다. 기능 코드가 직접 부르는 mock(약 200KB 원본)은 남는다(뺄 이유가 적어 그대로 둔다).
- B. 기능 mock까지 모두 빼기: 완료 기준 2를 끝까지 채우지만 기능 파일 12개 이상, -720·-727과 충돌, 화면별 mock 모드 확인이 많다. 오늘 master 반영 전에는 넣지 않는 것을 권한다. 하려면 -720·-727 머지 뒤 새 티켓으로.
- C. 오늘은 미루기: 코드는 바꾸지 않고 1단계 결과만 티켓에 남긴다. master에 PDF가 그대로 실린다.

### 오늘 master 반영 전에 넣어도 되는가(A 기준)

넣어도 된다고 본다. 이유:

- 실 API 모드에서 실행되는 코드(`fetchEnvelopeWithRefresh`·토큰 재발급·오류 변환·`buildUrl`)는 한 글자도 바뀌지 않는다. 바뀌는 곳은 mock 모드에서만 타는 `getMockEnvelope` 안이다.
- 바뀌기 전·후 배포 번들을 같은 방법으로 비교해 보인다. JS만 바뀌므로 `runtimeVersion`(fingerprint)은 그대로다.
- 위험: `process.env.EXPO_PUBLIC_USE_MOCK !== 'false'`를 `config.ts`(`isMockApi`)와 `client.ts` 두 곳에 같은 식으로 적어야 한다(상수 분기 제거는 파일 안에서만 되므로 `isMockApi`를 import해서는 빠지지 않는다). 둘이 어긋나면 mock 모드인데 응답이 없거나(`MOCK_NOT_FOUND`), 배포에 mock이 다시 들어간다. 주석으로 묶고, 번들 확인 방법을 `api/README.md`에 남긴다.

## 할 일 — 파일 단위(A)

- `frontend/src/api/client.ts`
  - `import { findMockResponse } from './mocks'` 삭제. `getMockEnvelope`에서 `process.env.EXPO_PUBLIC_USE_MOCK !== 'false'`일 때만 `require('./mocks')`로 `findMockResponse`를 불러온다. 아니면 `MOCK_NOT_FOUND`와 같은 경로로 떨어진다(실제로는 실 API 모드에서 이 함수가 불리지 않는다). 이유와 「`config.ts`와 같은 식이어야 한다」는 주석을 단다.
  - `import type { TokenResponse } from '@/features/auth/types'`를 없애고, 재발급 응답에서 쓰는 두 필드(`accessToken`, `refreshToken`)만 이 파일에 타입으로 둔다(백엔드 `TokenResponse`와 같은 모양이라는 주석). `features/auth/types`는 그대로 둔다.
- `frontend/src/api/config.ts`: `isMockApi` 주석에 「`client.ts`의 mock 불러오기 조건과 같은 식」 한 줄.
- `frontend/eslint.config.js`: `src/api` 예외 주석을 지우고 zone을 더한다. 대상은 `src/api` 중 `src/api/mocks/**`를 뺀 파일(이 플러그인은 target에 glob을 받는다), from은 `./src/features`. 메시지: 「api는 features를 import하지 않는다. mock 응답 표(api/mocks)만 예외다.」
- `frontend/src/api/README.md`: `client.ts`·`mocks/` 줄과 「실 API로 바꾸기」를 실제에 맞게 고친다(mock은 mock 모드 빌드에만 들어간다, 조건을 바꿀 때 두 곳을 같이 고친다, 번들 확인 방법). 기능 코드가 직접 부르는 mock은 아직 배포 번들에 남는다는 것도 적는다.
- `docs/result/frontend/S15P31A303-728-split-mock-from-bundle.md`: 결과 문서(바꾸기 전·후 번들 표 포함).

## 검증 — 단계 → 확인 방법

- 번들에서 빠짐 → 바꾼 뒤 같은 명령으로 웹·Android를 다시 내보내 1단계 표와 같은 방법으로 비교한다. PDF 없음, `api/mocks`·evidence 등 문자열 없음, 크기.
- mock 모드 빌드에는 남음 → `EXPO_PUBLIC_USE_MOCK` 없이 웹을 내보내 PDF와 `api/mocks` 문자열이 있는지 본다.
- 자동 검사 → `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`. `client.test.ts`는 `./config`를 mock해 실 API 경로를 그대로 탄다.
- 경계 규칙 → 임시로 `src/api`의 파일에서 `features`를 import해 lint가 실패하는지, `api/mocks/index.ts`는 통과하는지 본다(임시 변경은 되돌리고 `git status`로 확인).
- mock 모드 로컬 웹(`EXPO_PUBLIC_USE_MOCK=true npx expo start --web`) → 홈·공고 목록·공고 상세(근거 PDF 뷰어 포함)·신청 기록·로그인 시나리오 전환이 그대로 뜨는지.
- 실 API 모드 → 로컬 웹은 서버 CORS로 실 API를 못 부른다. 실 API 모드 웹 번들을 띄워 요청 주소·헤더가 바꾸기 전과 같은지(네트워크 탭)까지 보고, 로그인·목록·상세·신청 기록의 실제 응답 확인은 가능하면 에뮬레이터 Expo Go로 한다. 못 하면 결과 문서에 「확인하지 못함」으로 따로 적는다.

## 하지 않을 것

- 기능 코드가 직접 부르는 mock(`initialFilters`·`MOCK_TODAY` 옮기기, 화면·`api.ts`·스위처의 mock import 정리). 후속 티켓도 만들지 않는다.
- `features/evidence/mocks.ts`와 `assets/mock` PDF 삭제(TODO는 실 API 확인 뒤 결정).
- 실 API 모드 동작 변경, 새 의존성, `app.json`·`metro.config`·`babel.config` 추가·변경, Metro 실험 기능(tree shaking) 켜기.
- -720·-727이 맡은 파일(화면, 기능 `api.ts`, `utils`). A가 고치는 `src/api/client.ts`·`config.ts`·`README.md`, `eslint.config.js`는 -720·-724·-727 어디에서도 바뀌지 않아, -720이 먼저 머지되어도 rebase 충돌은 없을 것으로 본다.

## 열린 질문

11/12 사용자 결정: A로 구현한다. 기능 코드가 직접 부르는 mock은 뺄 이유가 적다고 보아 B 후속 티켓은 만들지 않는다.
