# S15P31A303-558 — 푸시 알림 기기 토큰 등록·알림 열기 연동

## 1. 머리말

- 티켓: [S15P31A303-558](https://ssafy.atlassian.net/browse/S15P31A303-558)
- 브랜치: `feat/S15P31A303-558-push-notification`
- 계획서: [S15P31A303-558-push-notification.md](../../plan/frontend/S15P31A303-558-push-notification.md)
- 한 줄 요약: 앱이 알림 권한을 허용한 기기의 Expo 푸시 토큰을 서버에 등록하고, 알림을 누르면 신청 기록 상세를 연다. BE 기한 알림 제목·본문에 일정 종류·공고 이름·날짜(시각)를 넣었다.

## 2. 구조

FE (`frontend/src/features/notification/`)

| 파일 | 내용 |
| --- | --- |
| `installationId.ts` (새) | 설치별 UUID(`expo-crypto`)를 SecureStore에 한 번 만들어 계속 쓴다 |
| `pushDeviceApi.ts` (새) | `PUT /api/me/push-devices/{installationId}` |
| `registerPushDevice.ts`·`.web.ts` (새) | 권한 있음·실기기·로그인 세션이 있을 때만 토큰을 받아 등록. 안드로이드 `default` 채널(「일정 알림」)을 만든다. 웹은 하지 않음 |
| `pushNotificationEvents.ts`·`.web.ts` (새) | 앱 사용 중 배너 표시, 토큰 변경 구독, 알림 누름 구독(꺼진 앱이 알림으로 열린 경우 포함). 웹은 아무것도 하지 않음 |
| `notificationRoute.ts` (새) | 푸시 `data` → `/applications/{applicationId}` |
| `hooks/usePushRegistration.ts` (새) | 로그인 상태면 권한을 묻지 않고 등록, 토큰이 바뀌면 다시 등록 |
| `hooks/useNotificationOpen.ts` (새) | 누른 알림의 화면을 열 수 있을 때(준비·로그인·온보딩 끝) 연다 |
| `hooks/useNotificationConsentSheet.ts`, `screens/NotificationSettingsScreen.tsx` | -592가 남긴 `TODO(S15P31A303-558)` 두 곳에서 처음 허용 직후 등록 |
| `types.ts` | `PushDeviceRequest`, `PushNotificationData` |

- `frontend/src/app/_layout.tsx`: 앱 사용 중 배너 설정, 두 Hook 연결
- `frontend/src/api/mocks/index.ts`: 기기 등록 mock(빈 응답)
- `frontend/package.json`·`package-lock.json`: `expo-crypto ~57.0.4`

BE (`backend/`)

| 파일 | 내용 |
| --- | --- |
| `notification/application/DeadlineMessage.java` (새) | 알림 종류·차수·일정 코드·공고 이름·날짜·시각으로 제목·본문을 만든다 |
| `DeadlineCandidateService.java` | `Deadline`에 공고 이름(`noticeTitle`)을 더함(키·대상 비교에는 쓰지 않음). `findMessage`: 키가 맞는 지금 일정으로 문구를 만듦 |
| `DeadlineNotificationScheduler.java` | 발송 작업에 넣을 때 `findMessage` 문구를 붙임. 못 만들면 명단의 기본 문구 |
| `test/.../DeadlineMessageTest.java` (새), `DeadlineCandidateServiceTest.java`, `DeadlineNotificationSchedulerTest.java` | 경우별 문구, 키 맞추기·합친 알림·기한 키 아님, 문구 붙이기·기본 문구 유지 |

문서: `docs/notification-policy.md` 「기한 알림 문구」 표.

## 3. 코드

- **권한은 등록 함수에서 묻지 않는다.** -592의 동의 시트·알림 설정이 이미 OS 창을 띄우므로, 등록은 「허용돼 있으면 보낸다」만 한다. 그래서 같은 함수를 로그인·앱 시작(이미 허용한 기기)에도 그대로 쓴다. 실패는 화면에 알리지 않고 다음 로그인·앱 시작 때 다시 시도한다(`registerPushDeviceQuietly`).
- **`refreshToken` 필요**: 등록 API가 세션을 잇는 데 쓴다. 로그인 때 refresh token을 저장한 뒤 `signedIn`이 되므로(`AuthProvider.completeLogin`) 로그인 직후 등록이 세션을 찾는다.
- **로그아웃 해제는 FE가 하지 않는다.** BE가 로그아웃 요청 안에서 그 세션의 설치를 지운다(-598, `deleteBySessionId`).
- **안드로이드 채널 id `default`**: `ExpoPushGateway`가 `channelId`를 보내지 않아 Expo 기본 채널로 간다. 같은 id로 만들어야 이름·중요도(HIGH, 화면 위 배너)가 적용된다.
- **알림 누름 처리**: 앱이 꺼져 있다가 열린 경우를 위해 붙이자마자 `getLastNotificationResponse()`를 보고, 처리한 응답은 `clearLastNotificationResponse()`로 지워 두 번 열지 않는다. 열 주소는 ref에 두고, 알림마다 숫자 상태를 올려 효과가 다시 보게 했다(효과 안에서 상태를 바꾸면 lint `react-hooks/set-state-in-effect`가 막음). 로그인 전이면 기억했다가 로그인·온보딩 뒤 연다. -564 카카오 공유 링크와 같은 조건이다.
- **경로**: 정책상 세 종류 모두 신청 기록 상세. `version`이 1이 아니거나 모르는 종류·id 없음이면 열지 않는다. 완료 기준의 「공고 상세」는 이 정책상 쓰는 경우가 없다.
- **문구는 발송 작업을 넣을 때 만든다(B안, 11/11 결정)**: 처음엔 명단 표에 칸을 더해 저장했으나(A안), 대상을 정한 뒤 보내기 전에 공고 이름이 바뀌는 일이 드물어 DB 변경 없는 쪽으로 바꿨다. 09:00 명단을 읽어 발송 작업에 넣을 때, `isEligible`과 같은 방식으로 키가 맞는 지금 일정을 찾아 문구를 만든다. 키 문자열을 쪼개 읽지 않는다(시각 `18:00`에 `:`가 있어 깨지기 쉬움). 발송 작업(`push_delivery`)에 문구가 저장되므로 재시도도 같은 문구다. 공고 이름은 기한 계산 때 읽는 신청 기록 요약(`RecordSummary.title`)에서 가져온다. 대상마다 `isEligible`과 `findMessage`가 각각 일정을 읽어 조회가 한 번 더 든다.
- **합친 알림**: 시작과 서류 기한을 합친 알림은 명단에 종류가 다른 두 행이 생기고 같은 키라 하나만 발송된다. 어느 행이 나가도 같은 문구가 되도록 키에 맞는 서류 기한으로 만든다. 마감이 오늘이면 「시작·마감」, 3일 뒤면 「시작돼요」에 마감 날짜를 붙인다.
- 가독성: `DeadlineMessage`는 입력만으로 값을 내는 record + static `create`로 두어 mock 없이 테스트한다. `Deadline`에 공고 이름 칸이 늘어 위치 인자가 7개가 됐다. 기존 4·6개 생성자는 남겨 기존 테스트·호출을 바꾸지 않았다. 7개 생성은 `DeadlineCandidateService` 두 곳뿐이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend`: `npm test` | 성공. 64개 묶음 795개 통과(새 `notificationRoute`·`installationId`·`registerPushDevice` 포함) |
| `frontend`: `npm run lint` | 성공(처음 `useNotificationOpen`의 effect 안 setState 1건 → 고친 뒤 통과) |
| `frontend`: `npm run typecheck`, `npm run format:check` | 성공 |
| 웹 mock(`frontend-558-mock`): 내 정보 → 알림 설정에서 「서류 기한」 켜기 | 켜지고 「서류 기한 알림을 켰어요.」 토스트, 콘솔 오류 없음(웹은 등록을 건너뜀) |
| `backend`: `.\gradlew.bat test --tests DeadlineMessageTest --tests DeadlineNotificationSchedulerTest --tests DeadlineCandidateServiceTest` | 성공(NullAway 포함 컴파일) |
| `backend`: `.\gradlew.bat build` | 성공(Docker Desktop, `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8`). 테스트 1600개 실패 0, checkstyle 통과 |

- 생략·실행 불가 항목과 이유: 실기기·실서버 확인(계획서 「실기기 확인 시나리오」 A·B·C)은 머지·배포 뒤 사용자가 EC2에서 한다(11/11 결정). 아직 하지 않았다. iOS는 확인할 기기가 없다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 `origin/develop`(381fa9d7)로 rebase.

## 5. 남은 것·위험

- 미충족 완료 기준: 실기기에서 「허용하면 토큰이 서버에 등록」·「로그아웃하면 해제」·「알림을 누르면 화면이 열림」은 코드와 단위 테스트만 확인했고 실제 기기 확인은 배포 뒤로 남았다. 「공고 상세」로 여는 경우는 정책상 없다.
- 남은 작업·위험:
  - `expo-crypto`가 새 네이티브 모듈이라 development build를 다시 만들어야 실기기에서 동작한다.
  - `STATUS_CONFIRMATION` 푸시는 develop에 보내는 코드가 없다. 누르면 여는 경로만 FE에 있다(홍석호 님 확인 필요).
  - 알림 아이콘은 Expo 기본 그대로다(11/10 결정).
- 전달 상태: 커밋·push·MR 전.
