# S15P31A303-729 — 로그인하지 않아도 열리는 화면 3개를 로그인 가드에 등록

## 1. 머리말

- 티켓: [S15P31A303-729](https://ssafy.atlassian.net/browse/S15P31A303-729)
- 브랜치: `fix/S15P31A303-729-login-guard-missing-routes`
- 계획서: [S15P31A303-729-login-guard-missing-routes.md](../../plan/frontend/S15P31A303-729-login-guard-missing-routes.md)
- 한 줄 요약: 로그인 가드 목록에서 빠져 있던 화면 3개를 등록해, 로그아웃 상태로 주소를 직접 열면 시작 화면으로 가게 했다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/src/app/_layout.tsx` | `Stack.Protected guard={isSignedIn}` 안에 `Stack.Screen` 3줄 추가 |

추가한 화면 이름은 아래와 같다.

- `applications/[applicationId]`
- `applications/[applicationId]/documents/[requirementId]`
- `my-info/notifications`

## 3. 코드

- expo-router는 레이아웃에 `Stack.Screen`으로 적지 않은 라우트도 자동으로 등록한다. 가드는 `Protected` 안에 적은 화면에만 건다(`expo-router/build/layouts/withLayoutContext.js`가 `Protected`의 자식 이름만 `protectedScreens`에 넣는다). 그래서 목록에 없던 세 화면은 로그인과 상관없이 열렸다.
- 가드 구조는 그대로 두고 빠진 이름만 같은 묶음(`applications/…`, `my-info/…`) 옆에 더했다.
- `frontend/src/app` 아래 라우트 파일 전체를 가드 목록과 대조했다. 빠진 것은 위 셋뿐이다.

| 라우트 | 어디서 가드하는가 |
| --- | --- |
| `(auth)/…` 5개 | `guard={!isSignedIn}`의 `(auth)` |
| `onboarding/index` | `guard={isSignedIn && isOnboardingPending}` |
| `(tabs)/…` 5개 | `guard={isSignedIn}`의 `(tabs)` |
| `announcements/search`, `announcements/[id]`, `announcements/[id]/houses/[unitId]`, `announcements/[id]/world-cup` | `guard={isSignedIn}` |
| `documents/[documentId]` | `guard={isSignedIn}` |
| `applications/new`, `applications/[applicationId]/documents` | `guard={isSignedIn}` |
| `applications/[applicationId]`, `applications/[applicationId]/documents/[requirementId]` | `guard={isSignedIn}`(이번에 추가) |
| `my-info/index`, `my-info/search`, `my-info/edit/[step]`, `my-info/terms/[termId]` | `guard={isSignedIn}` |
| `my-info/notifications` | `guard={isSignedIn}`(이번에 추가) |
| `auth/kakao/callback` | 가드 밖(로그인과 상관없이 연다) |

## 4. 검증 결과

로컬 웹(`npm run start -- --web`)에서 주소를 직접 열어 확인했다. mock 모드(`.env` 없음)와 실서버 모드(`EXPO_PUBLIC_USE_MOCK=false`, `EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`)를 따로 띄웠다. Android는 에뮬레이터의 Expo Go에 실서버 모드 번들을 올려 `exp://10.0.2.2:8729/--/<경로>` 딥링크로 열었다.

mock 모드 로컬 웹

| 명령·확인 방법 | 결과 |
| --- | --- |
| 고치기 전, 로그아웃 상태로 `/my-info/notifications` | 알림 설정 화면이 열림(재현) |
| 고치기 전, 로그아웃 상태로 `/applications/1`, `/applications/1/documents/1` | 신청 상세·서류 상세가 열리고 「잠시 문제가 생겼어요」(재현) |
| 고친 뒤, 로그아웃 상태로 위 세 주소 | 모두 `/start`로 이동 |
| 고친 뒤, 로그아웃 상태로 `/my-info` | `/start`로 이동(전과 같음) |
| 고친 뒤, 로그아웃 상태로 `/auth/kakao/callback` | 콜백 페이지가 그대로 열림 |
| 고친 뒤, mock 「기존 회원」으로 로그인하고 `/my-info/notifications` | 알림 설정 화면이 열림 |
| 고친 뒤, 로그인 상태로 `/applications/mock-record-1` | 신청 상세가 mock 데이터로 열림 |
| 고친 뒤, 로그인 상태로 `/applications/mock-record-1/documents/DR-MOCK-LEASE` | 서류 상세가 mock 데이터로 열림 |

실서버 모드(고친 뒤)

| 명령·확인 방법 | 결과 |
| --- | --- |
| 로컬 웹, 로그아웃 상태로 `/my-info/notifications`, `/applications/1`, `/applications/1/documents/1` | 모두 `/start`로 이동 |
| 로컬 웹, 로그아웃 상태로 `/auth/kakao/callback` | 콜백 페이지가 그대로 열림 |
| Android Expo Go(실서버에 로그인된 상태), 딥링크 `my-info/notifications`, `applications/1`, `applications/1/documents/1` | 알림 설정·신청 상세·서류 상세 화면이 열림(시작 화면으로 가지 않음). 데이터는 「인터넷에 연결되지 않았어요」로 불러오지 못함 |

정적 검사·테스트

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm run format:check` | 통과 |
| `npm test` | 74 suites, 893 passed |

- 생략·실행 불가 항목과 이유
  - 로그인 상태에서 세 화면이 실서버 데이터로 채워지는 것은 확인하지 못했다. 로컬 웹은 서버에 CORS 설정이 없어 `localhost`에서 실 API를 부를 수 없다(preflight 응답에 `Access-Control-Allow-Origin`이 없다). 에뮬레이터는 확인 시점에 DNS가 되지 않았다(`ping google.com`이 unknown host, IP로는 응답). 화면 코드는 바꾸지 않았다.
  - Android에서 로그아웃 상태의 딥링크는 확인하지 않았다. 에뮬레이터에 로그인돼 있던 계정을 로그아웃시키지 않았다. 가드는 플랫폼과 무관한 같은 코드다.
  - 설치된 앱의 `eodisalka://…` 딥링크는 확인하지 않았다. 설치된 앱에는 이 변경이 들어 있지 않다.
  - 배포된 웹에서는 확인하지 않았다. 머지·배포 뒤 `https://oinkoink.kr`에서 로그아웃 상태로 다시 열어 봐야 한다.
  - 온보딩 미완료 상태(mock 「온보딩 미완료」)에서의 동작은 확인하지 않았다. 이번 변경으로 달라지는 조건이 아니다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `d469cc17`에서 땄고, 그 사이 `7eeeb1e2`로 나아가(-704·-707·-709) 커밋 뒤 rebase했다. 충돌은 없었고 그 사이 `frontend/src/app` 아래는 바뀌지 않았다. rebase 뒤 `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`(74 suites, 893 passed)를 다시 돌려 통과했다. 화면 확인은 rebase 전에 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(로컬 웹 mock 기준). 배포된 웹에서의 확인은 머지·배포 뒤에 남는다.
- 남은 작업·위험
  - 라우트 파일을 새로 만들 때 가드 목록에 적지 않으면 같은 문제가 다시 생긴다. 자동으로 잡는 테스트나 규칙은 이 티켓에서 만들지 않았다.
  - `RootNavigator` 위 주석의 「로그인: 탭과 공고 상세·원문 뷰어」는 지금 목록보다 좁게 적혀 있다. 이 티켓에서는 고치지 않았다.
- 전달 상태: 커밋·push 완료. MR 생성과 머지는 사람이 한다. 머지 확인 뒤 Jira를 완료로 바꾼다.
