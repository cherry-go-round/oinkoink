# S15P31A303-725 — 라우트 파일을 화면 연결만 하도록 정리

## 1. 머리말

- 티켓: [S15P31A303-725](https://ssafy.atlassian.net/browse/S15P31A303-725)
- 브랜치: `refactor/S15P31A303-725-route-files-render-only`
- 계획서: [S15P31A303-725-route-files-render-only.md](../../plan/frontend/S15P31A303-725-route-files-render-only.md)
- 한 줄 요약: 라우트 다섯 곳(파일 6개)에 있던 화면 코드와 값 검사를 기능 폴더로 옮겼다. 동작과 화면 모양은 그대로다.

## 2. 구조

| 경로                                                         | 변경                                                                 |
| ------------------------------------------------------------ | -------------------------------------------------------------------- |
| `frontend/src/app/auth/kakao/callback.tsx`                   | 93줄 → 4줄. `KakaoCallbackScreen`을 기본 내보내기로 넘기기만 한다    |
| `frontend/src/features/auth/screens/KakaoCallbackScreen.tsx` | 새 파일. 라우트에 있던 화면 UI·스타일·`useEffect`                    |
| `frontend/src/features/auth/kakaoCallbackTarget.ts`          | 새 파일. `getKakaoCallbackTarget(query)`, 타입 `KakaoCallbackTarget` |
| `frontend/src/app/(auth)/terms/[termId].tsx`                 | `termId`를 읽어 `TermScreen`에 넘기기만 한다                         |
| `frontend/src/app/my-info/terms/[termId].tsx`                | 위와 같다                                                            |
| `frontend/src/features/auth/screens/TermScreen.tsx`          | props를 `termId`로 바꾸고 약관 찾기·자리 화면 분기를 안으로 옮김     |
| `frontend/src/app/(tabs)/announcements/index.tsx`            | `STATUS_TABS`·`isStatusTab`을 빼고 `parseStatusTab`을 부른다         |
| `frontend/src/features/announcements/statusTab.ts`           | 새 파일. `parseStatusTab(value)`                                     |
| `frontend/src/app/my-info/edit/[step].tsx`                   | 단계 값 검사를 `parseEditStep`으로 바꿈. 화면 고르는 `if`는 남김     |
| `frontend/src/features/profile/editStep.ts`                  | 새 파일. `parseEditStep(step)`                                       |
| `frontend/src/app/announcements/[id]/houses/[unitId].tsx`    | 신청 유형 문구 변환을 `readApplicantTypeLabel`로 바꿈                |
| `frontend/src/features/announcementDetail/routeParams.ts`    | 새 파일. `readApplicantTypeLabel(applicantType)`                     |
| 위 순수 모듈 4개 옆의 `*.test.ts`                            | 새 테스트 4개 묶음, 테스트 14개                                      |

티켓 본문의 대상은 앞의 세 곳이었다. 뒤의 두 곳(`my-info/edit/[step].tsx`, `houses/[unitId].tsx`)은 계획 단계에서 찾아 사용자 요청으로 넣었고 Jira 본문에도 적었다.

## 3. 코드

- **카카오 콜백**: 대상 판단은 쿼리 문자열만 받는 순수 함수 `getKakaoCallbackTarget`으로 뺐다. `window`·`Platform`을 읽지 않아 단위 테스트로 세 경우(앱으로 돌아가기·웹 팝업 닫기·잘못된 주소)를 확인한다. 플랫폼 확인과 `window.location.search` 읽기는 화면의 `readCallbackTarget`에 두었다. 전에는 대상 종류에 `native`가 있었는데, 앱에는 넘길 곳이 없으므로 `null`로 바꿨다. 앱에서 `Redirect`로 `/`에 가는 것, 자동 이동과 「앱으로 돌아가기」 버튼, 팝업 닫기는 전과 같다.
- **약관**: `TermScreen`을 쓰는 곳이 두 라우트뿐이라, 감싸는 화면을 새로 만들지 않고 `TermScreen`이 `termId`를 받아 직접 찾게 했다. 모르는 id면 전과 같은 자리 화면(제목 「약관」)이 뜬다. `TermScreen`에는 Hook이 없어 찾기 전에 돌려보내도 Hook 순서 문제가 없다.
- **공고 목록 상태 탭**: 값 검사와 기본값(`receiving`)을 `parseStatusTab` 하나로 합쳤다. 이름은 공고 상세 라우트가 쓰는 `parseFilterContext`에 맞췄다. 탭을 바꿀 때 `router.setParams`를 부르는 것은 주소를 다루는 일이라 라우트에 두었다.
- **내 정보 수정 단계**: `Number(step)`과 `STEP_LABELS` 검사를 `parseEditStep`으로 옮겼다. 자리 화면과 수정 화면 중 하나를 고르는 `if`는 라우트에 남겼다(11/12 사용자 결정). `ProfileEditScreen`은 첫 줄에서 프로필을 조회하므로 분기를 화면 안으로 옮기면 모르는 단계에서도 조회가 나가기 때문이다.
- **주택 상세 신청 유형**: `isApplicantType`·`getApplicantTypeLabel`을 묶어 `readApplicantTypeLabel`로 두었다. 파일·함수 이름은 `features/evidence/routeParams.ts`의 `readEvidenceSubject`에 맞췄다.
- 추가한 두 곳은 `ProfileEditScreen.tsx`, `HousingDetailScreen.tsx`, `announcementDetail/labels.ts`를 고치지 않았다. 이 파일들은 -719·-720·-723·-726이 뒤에 고친다.

## 4. 검증 결과

| 명령·확인 방법                                        | 결과                                             |
| ----------------------------------------------------- | ------------------------------------------------ |
| `npm run typecheck`                                   | 성공                                             |
| `npm run lint -- --no-cache`                          | 성공                                             |
| `npm run format:check`                                | 성공                                             |
| `npm test -- --ci`                                    | 성공. 80개 묶음, 910개 통과(새 테스트 14개 포함) |
| 로컬 웹(mock 모드, `expo start --web`) 주소 직접 열기 | 아래 표와 같다. 브라우저 콘솔 오류 없음          |

로컬 웹에서 확인한 것

| 주소·동작                                                         | 결과                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `/auth/kakao/callback?code=1&state=abc123`                        | 진행 표시와 「이 창이 닫히지 않으면 닫고 다시 시도해 주세요.」     |
| `…&state=abc123.https://example.com/x`                            | 「로그인 창을 닫고 처음부터 다시 시도해 주세요.」                  |
| `…&state=abc123.eodisalka://auth/kakao/callback`                  | 「앱으로 돌아가 로그인을 마쳐 주세요.」와 「앱으로 돌아가기」 버튼 |
| 로그인 전 `/terms/service`, `/terms/privacy`                      | 약관 제목·한눈에 보기·본문·시행일                                  |
| 로그인 전 `/terms/unknown`                                        | 자리 화면(「약관」, 「준비 중인 화면이에요」)                      |
| 로그인 전 `/my-info/terms/service`                                | 시작 화면(`/start`)으로 이동(로그인 가드)                          |
| mock 로그인 뒤 `/my-info/terms/service`, `/my-info/terms/unknown` | 약관 본문, 자리 화면                                               |
| mock 로그인 뒤 `/my-info/edit/1`                                  | 「기본 정보 수정」 화면                                            |
| `/my-info/edit/9`, `/my-info/edit/abc`                            | 자리 화면(「내 정보 수정」)                                        |
| `/announcements?status=closed`                                    | 「접수 마감 공고 23건」                                            |
| `/announcements?status=nope`, `/announcements`                    | 「접수 중 공고 4건」                                               |
| 홈 「접수 마감」 칸 누르기                                        | `/announcements?status=closed`로 이동                              |
| 목록에서 「접수 전」 탭 누르기                                    | 주소가 `status=beforeReceipt`로 바뀌고 「접수 전 공고 3건」        |
| `/announcements/…/houses/unit-guri-a1?applicantType=YOUTH`        | 「내 신청 유형 청년 기준」                                         |
| 같은 주소에 `applicantType=nope`, 값 없음                         | 「내 신청 유형 전체 기준」                                         |

실제 카카오 로그인(Android 에뮬레이터 Pixel_10_Pro, Expo Go, 실서버, 로컬 Metro 콜백 `http://localhost:8081/auth/kakao/callback`)은 사용자가 직접 해 봤다.

| 코드                                         | 결과                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 이 브랜치                                    | 로그인돼 홈까지 갔다. 중간에 「앱으로 돌아가기」 화면이 한 번 뜨고 화면이 여러 개 지나간 뒤 홈이 떴다 |
| 콜백 라우트 파일만 고치기 전 내용으로 되돌림 | 위와 같은 흐름                                                                                        |

- 두 번 모두 흐름이 같아 이 티켓의 변경으로 생긴 것이 아니다. 비교 뒤 콜백 라우트는 이 브랜치 내용으로 되돌리고 `typecheck`·`lint`·포맷을 다시 확인했다.
- 「앱으로 돌아가기」 화면이 잠깐 보이는 것은 -322부터의 동작이다(콜백 페이지가 문구·버튼을 보인 채 앱 주소로 넘긴다). 그 뒤 지나간 화면이 무엇인지는 확인하지 않았다. Metro 로그에는 두 번 모두 콜백 페이지를 불러온 직후 Android 번들 요청이 한 번 더 찍혔다.
- 생략·실행 불가 항목과 이유:
  - 배포 웹의 팝업 로그인(팝업이 닫히고 로그인되는 것)은 확인하지 못했다. 머지·배포 뒤에만 볼 수 있다. 로컬 웹에서는 주소를 직접 열어 팝업 안내 화면만 봤다.
  - 설치 앱(APK)의 카카오톡 SDK 로그인은 보지 않았다. 콜백 페이지를 거치지 않아 이 변경이 닿지 않는다. 예전 APK가 배포 웹 콜백에서 `eodisalka://`로 돌아오는 것도 보지 않았다.
  - 앱(Android)에서 콜백 주소가 `Redirect`로 빠지는 것은 따로 보지 않았다. 코드는 전과 같은 조건(`Platform.OS !== 'web'`)이다.
  - 주택 상세는 주소를 직접 열어 확인했다. 공고 상세 「주택」 탭 카드를 눌러 들어가는 경로는 보지 않았다(카드가 주소를 만드는 코드는 고치지 않았다).
  - 카카오 로그인 말고는 고치기 전 화면과 나란히 놓고 비교하지 않았다. 문구와 분기는 옮긴 코드와 같고, 화면 JSX·스타일은 그대로 옮겼다.
- 최신 기준 브랜치 반영 여부: `origin/develop` d469cc17에서 분리해 작업했고, 코드 커밋 뒤 `origin/develop` 346842c7(-718·-729·-710 머지)로 rebase했다. 충돌은 없었다. 위 검사 네 개는 rebase 뒤에 다시 돌린 결과다(rebase 전에는 78개 묶음, 907개 통과). 로컬 웹과 Expo Go 확인은 rebase 전에 했다.
- -721(import 경계 lint)은 아직 `develop`에 없다. 새 파일은 `features`에서 `src/app`을 가져오지 않고, 다른 기능의 `screens/`를 가져오지 않으며, 순환 import가 없다. 머지된 뒤 lint로는 확인하지 못했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「카카오 로그인(앱·웹)이 그대로 동작한다」 중 앱(Expo Go)은 확인했고, 웹(배포 웹 팝업)은 확인하지 못했다. 나머지는 없음.
- 남은 작업·위험:
  - 배포 뒤 웹에서 카카오 로그인 한 번을 확인해야 한다.
  - Expo Go 카카오 로그인에서 앱으로 돌아올 때 화면이 여러 개 지나간다. 고치기 전 코드에서도 같아 이 티켓에서 다루지 않았다. 원인은 확인하지 않았다.
  - `TermScreen`은 돌아갈 화면이 없으면 `/signup`으로 간다. 웹에서 로그인한 채 `/my-info/terms/…`를 주소로 바로 열고 뒤로 가면 이 경로를 탄다. 앱에서는 내 정보 메뉴로 들어와 해당이 없다. 전부터 있던 동작이라 고치지 않았다(11/12 사용자 확인).
  - 세 탭 목록이 `statusTab.ts`, `components/StatusTabs.tsx`, `hooks/useNoticeSearch.ts`에 따로 있다. 전부터 있던 중복이고 이 티켓에서 합치지 않았다. 패키지 구조 정리를 맡은 세션에 넘겼다.
- 전달 상태: 커밋·push 완료(11/12 사용자 승인). MR 생성과 머지는 사용자가 한다. 머지 확인 뒤 Jira를 완료로 바꾼다.
