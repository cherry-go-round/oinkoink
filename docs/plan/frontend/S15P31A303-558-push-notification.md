# S15P31A303-558 — 푸시 알림 기기 토큰 등록·알림 열기 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-558](https://ssafy.atlassian.net/browse/S15P31A303-558)
- 브랜치: `feat/S15P31A303-558-push-notification`
- 선행: -559(`feat/S15P31A303-559-notification-preferences-api`) develop 머지. 머지 뒤 이 브랜치를 최신 develop으로 rebase하고 시작한다.
- 완료 기준:
  - [ ] 로그인 뒤 알림 권한을 요청하고 허용하면 기기 토큰이 서버에 등록된다
  - [ ] 로그아웃하면 토큰 등록이 해제된다
  - [ ] 알림을 누르면 공고 상세 또는 신청 기록 화면이 열린다
  - [ ] (11/10 추가) 서류 마감 3일 전·당일, 일정 시작, 시작·마감 합친 알림의 제목·본문이 서로 구별된다
  - [ ] (11/10 추가) 본문에 공고 이름과 날짜(시각이 있으면 시각)가 들어간다
  - [ ] (11/10 추가) BE 테스트 통과, `docs/notification-policy.md` 반영

## 왜 필요한가

BE의 토큰 API(-598)·발송(-600)·기한 스케줄러(-601)는 develop에 있고, -592로 `expo-notifications`·`expo-device`, 권한 확인·요청(`features/notification/notificationPermission.ts`), 동의 시트, 알림 설정 화면도 들어왔다. 하지만 앱은 아직 Expo 푸시 토큰을 만들거나 서버에 등록하지 않는다(동의 시트·설정 화면에 `TODO(S15P31A303-558)`만 있음). 그래서 알림이 한 건도 오지 않는다.

또 지금 기한 알림 본문은 모두 「신청 기록에서 일정을 확인해 주세요.」라서, 공고를 여러 개 신청한 사람은 어느 공고의 어떤 일정인지 알 수 없다. 사용자 결정(11/10)에 따라 본문에 공고 이름을 넣는다(Figma 🧪 시안·검토 「FUT-01 알림 동의 시트·알림 설정 시안」 05-2 안 B).

## 할 일 — 파일 단위

### FE

패키지·`app.json` 플러그인은 -592에서 들어와 바꾸지 않는다. 새 파일은 기존 `frontend/src/features/notification/` 안에 둔다.

- `frontend/package.json`, `package-lock.json`: `npx expo install expo-crypto`(11/11 결정). 네이티브 모듈이라 development build를 다시 만들어야 한다.
- `features/notification/installationId.ts`: 앱 설치별 UUID(`Crypto.randomUUID()`)를 SecureStore에 한 번 만들어 두고 계속 쓴다(API 계약 「FE는 앱 설치별 무작위 UUID를 보관」).
- `features/notification/pushDeviceApi.ts`: `PUT /api/me/push-devices/{installationId}`(`pushToken`, `platform`, `refreshToken`). 기존 API 클라이언트·인증 헤더를 그대로 쓴다. `preferencesApi.ts`와 같은 모양.
- `features/notification/registerPushDevice.ts`: 권한이 허용돼 있을 때만 `getExpoPushTokenAsync({ projectId })`(`app.json`의 EAS `projectId`) → 등록. 실기기가 아니면 등록하지 않는다(`expo-device`). 웹은 `.web.ts`로 아무것도 하지 않는다(-592 `notificationPermission.web.ts`와 같은 방식). 안드로이드 알림 채널은 토큰을 받기 전에 코드로 만든다. BE(`ExpoPushGateway`)가 `channelId`를 보내지 않아 Expo가 `default` 채널로 보내므로, id `default`·이름 「일정 알림」으로 만든다.
- `features/notification/hooks/usePushRegistration.ts`: 로그인 상태가 되면 위 함수를 권한 요청 없이 부른다(이미 허용한 기기·재설치·다른 계정 로그인). `addPushTokenListener`로 토큰이 바뀌면 같은 설치 id로 다시 등록한다.
- `TODO(S15P31A303-558)` 두 곳을 채운다(-559가 같은 파일을 고치므로 머지 뒤 작업):
  - `hooks/useNotificationConsentSheet.ts` `acceptChoices`: 시트에서 권한까지 허용했으면 등록한다.
  - `screens/NotificationSettingsScreen.tsx` `handleToggle`: 켤 때 방금 허용했으면 등록한다.
  - 등록 실패는 화면에 알리지 않는다(설정 저장과 따로, 다음 앱 시작·로그인 때 다시 시도).
- `features/notification/notificationRoute.ts`: 푸시 `data`(`version`, `type`, `applicationId`, `noticeId`)를 경로로 바꾼다. `version` 1이고 `APPLICATION_DEADLINE`·`DOCUMENT_DEADLINE`·`STATUS_CONFIRMATION`이며 `applicationId`가 있으면 `/applications/{applicationId}`(정책 「세 type 모두 신청 기록 화면」). 모르는 종류나 id가 없으면 경로 없음(홈 그대로). 완료 기준의 「공고 상세」는 이 정책상 쓰는 경우가 없다.
- `features/notification/pendingNotificationRoute.ts`, `hooks/useNotificationResponse.ts`: 알림을 누른 응답(앱이 꺼져 있다가 열린 경우 포함, `useLastNotificationResponse`)을 받아 위 경로를 기억한다.
- `frontend/src/app/_layout.tsx`: 두 Hook을 붙이고, 기억한 경로는 카카오 공유 링크(-564) `getPendingSharedNoticeId` 효과와 같은 조건(`isReady && isSignedIn && !isOnboardingPending`)에서 연다. 로그인 전에 누르면 로그인·온보딩 뒤 열린다(11/10 결정 2).
- 앱이 켜져 있을 때 온 알림도 OS 배너로 보인다: `setNotificationHandler`에서 배너·목록 표시를 켠다(11/11 결정). 앱 안 토스트는 따로 두지 않는다.
- 로그아웃: BE가 로그아웃 요청 안에서 그 세션의 설치를 해제한다(-598). FE는 따로 해제 요청을 보내지 않고, 지금 로그아웃 흐름이 그대로 동작하는지만 확인한다.
- 테스트(Jest): `notificationRoute`(종류별·id 없음·모르는 version), 설치 id 재사용, `registerPushDevice`(권한 없음·실기기 아님이면 부르지 않음).

### BE (알림 문구)

- `backend/src/main/java/com/oinkoink/domain/notification/application/DeadlineMessage.java` (새 파일): 알림 종류·차수(START·D3·D0·합침)·일정 코드·공고 이름·날짜·시각으로 제목과 본문을 만든다. 일정 코드 이름은 FE `SCHEDULE_EVENT_NAMES`와 같게 둔다(접수·서류 제출·계약·당첨자 발표 등. 모르는 코드는 「일정」). 받침에 따라 조사를 고른다.
- `DeadlineCandidateService`: 기한 계산 때 이미 읽는 신청 기록의 공고 이름(`RecordSummary.title`)을 `Deadline`에 함께 담는다. `findMessage`: 알림의 키가 맞는 지금 일정을 찾아(`isEligible`과 같은 방식) 위 문구를 만든다.
- `DeadlineNotificationScheduler`: 09:00 명단을 읽어 발송 작업에 넣을 때 `findMessage`로 문구를 붙인다. 만들 수 없으면 명단의 기본 문구 그대로. 명단 표·DB는 바꾸지 않는다(11/11 결정 B). 발송 작업(`push_delivery`)에 문구가 저장되므로 재시도도 같은 문구다.
- `backend/src/test/...`: `DeadlineMessage` 단위 테스트(경우별 문구·시각 없음·모르는 코드·조사), 스케줄러 테스트의 기대 문구 수정.
- `docs/notification-policy.md`: 알림별 제목·본문 표를 더한다.

문구(안 B, 공고 이름 「행복주택 강서 A」 예):

| 경우 | 제목 | 본문 |
| --- | --- | --- |
| 서류 마감 3일 전 | 서류 제출 마감 3일 전이에요 | 행복주택 강서 A · 11.13 (금) 18:00까지 |
| 서류 마감 당일 | 오늘 서류 제출 마감이에요 | 행복주택 강서 A · 오늘 18:00까지 |
| 일정 시작(기간 일정: 접수·서류 제출·계약·입주) | 오늘 접수가 시작돼요 | 행복주택 강서 A · 11.10 (화) |
| 일정 시작(하루 일정: 발표 등) | 오늘 당첨자 발표일이에요 | 행복주택 강서 A · 11.10 (화) 10:00 |
| 시작·마감 당일 합침 | 오늘 서류 제출 시작·마감이에요 | 행복주택 강서 A · 오늘 18:00까지 |
| 시작·마감 3일 전 합침 | 오늘 서류 제출이 시작돼요 | 행복주택 강서 A · 11.13 (금) 18:00까지 |

시각이 없으면 시각을 빼고 「오늘까지」·「11.13 (금)까지」로 쓴다.

## 검증 — 단계 → 확인 방법

- 시작 전 → -559 머지 확인, `git fetch origin` 후 `git rebase origin/develop`
- FE 정적 검사 → `frontend`에서 `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`
- BE 검사 → `backend`에서 `.\gradlew.bat build` (Docker Desktop 필요, Windows는 UTF-8 설정)
- 웹 → mock 서버로 동의 시트·알림 설정을 열어 등록 코드가 웹에서 오류 없이 건너뛰는지 확인
- 실기기·실서버 확인 → MR 머지 뒤 인프라 담당자와 배포하고 아래 「실기기 확인 시나리오」대로 한다(11/11 결정). MR 시점에는 실행하지 않았다고 결과 문서에 적는다.

### 실기기 확인 시나리오

준비

- 안드로이드 실기기 1대, `expo-crypto`·이 브랜치가 들어간 development build(EAS `development` 프로필 또는 `npx expo run:android`), 실서버(`https://oinkoink.kr/api`)를 보는 설정, QA 계정 1개
- BE가 배포된 뒤 EC2에 접속한다. DB는 `docker exec -it oinkoink-postgres psql -U oinkoink -d oinkoink`, BE 로그는 `docker logs -f oinkoink-backend`(`infra/db/README.md`, `infra/deploy/README.md`)
- QA 계정은 알림 설정을 켜 둔다. -559 확인 때 「모두 꺼짐」으로 남긴 계정이면 앱 알림 설정에서 먼저 켠다
- 서버 동작 중 테스트에 쓰는 것:
  - 등록 결과는 FE에서 읽을 API가 없어(PUT만 있음) `housing.push_device`를 본다
  - 기한 스케줄러는 매일 09:00 KST에만 돈다. 대신 발송 작업자(`PushDeliveryWorker`)가 10초마다 `housing.push_delivery`의 `PENDING` 행을 보내므로, 이 표에 테스트 행을 하나 넣으면 실서버 → Expo → 기기 경로를 바로 확인할 수 있다
  - 테스트 행은 내 QA 계정에만 넣고, 중복 방지 키를 `manual-test:558:`로 시작해 끝나고 지운다. 키가 `deadline:`으로 시작하지 않으면 작업자가 기한을 다시 따지지 않고 바로 보낸다(`DeadlineCandidateService.isEligible`)

자주 쓰는 SQL

```sql
-- 내 기기 등록 확인 (방금 바뀐 순)
select installation_id, member_id, platform, updated_at
from housing.push_device order by updated_at desc limit 5;

-- 내 신청 기록 id
select housing_application_record_id from housing.housing_application_record where member_id = <회원 id>;

-- 테스트 푸시 넣기 (10초 안에 발송)
insert into housing.push_delivery
  (id, member_id, installation_id, deduplication_key, notification_type, title, body,
   application_id, notice_id, status, scheduled_at, next_attempt_at, updated_at)
select gen_random_uuid(), member_id, installation_id, 'manual-test:558:' || gen_random_uuid(),
       'DOCUMENT_DEADLINE', '[테스트] 서류 제출 마감 3일 전이에요', '행복주택 강서 A · 11.13 (금) 18:00까지',
       '<신청 기록 id>', null, 'PENDING', now(), now(), now()
from housing.push_device where installation_id = '<설치 id>';

-- 발송 결과
select status, attempts, last_error, updated_at from housing.push_delivery
where deduplication_key like 'manual-test:558:%' order by updated_at desc;

-- 끝나고 지우기 (발송 이력 push_delivery_event도 함께 지워진다)
delete from housing.push_delivery where deduplication_key like 'manual-test:558:%';
```

A. 기기 등록·해제

| # | 확인할 것 | 방법 | 통과 기준 |
| --- | --- | --- | --- |
| A1 | 동의 시트에서 허용 → 등록 | 새로 설치·로그인 → 신청 기록 첫 등록 → 시트 「알림 받기」 → OS 창 허용 | `push_device`에 내 회원 id·`ANDROID` 행 1개 |
| A2 | 거절 | 앱 데이터 지우고 다시 로그인 → 시트에서 OS 창 거절 | 행이 생기지 않음, 앱 오류 없음 |
| A3 | 알림 설정에서 허용 → 등록 | A2 상태에서 기기 설정으로 권한을 「묻기」로 되돌림 → 내 정보 → 알림 설정에서 켜기 → 허용 | 행 1개 |
| A4 | 로그아웃 해제 | 로그아웃 | 그 설치 행이 지워짐(BE -598, 세션 기준 삭제) |
| A5 | 이미 허용한 기기 재로그인 | 다시 로그인(시트·OS 창 없이) | 같은 설치 id 행이 다시 생김, 행이 늘지 않음 |
| A6 | 앱 다시 시작 | 앱을 완전히 끄고 다시 켬 | 같은 설치 id, `updated_at`만 바뀜 |

B. 알림 받기·눌러서 이동 (위 SQL로 테스트 행을 넣어 보냄)

| # | 확인할 것 | 방법 | 통과 기준 |
| --- | --- | --- | --- |
| B1 | 서버 발송 | 테스트 행 넣기 → 결과 조회 | `status`가 `PENDING` → `RECEIPT`(Expo 접수) → 약 15분 뒤 `DELIVERED`, `last_error` 없음. `CANCELLED`·`NO_ELIGIBLE_DEVICE`면 기기 행·알림 설정을 본다 |
| B2 | 앱 켜져 있을 때 | 앱 화면을 띄운 채 발송 | 앱 위에 OS 배너가 뜨고, 누르면 그 신청 기록 상세 |
| B3 | 앱이 뒤에 있을 때 | 홈으로 보낸 뒤 발송 → 알림 누름 | 앱이 앞으로 오며 그 신청 기록 상세 |
| B4 | 앱이 완전히 꺼져 있을 때 | 최근 앱에서 지운 뒤 발송 → 알림 누름 | 스플래시 뒤 그 신청 기록 상세 |
| B5 | 로그인 전 | 앱에서 로그아웃하지 않고(행이 지워지므로) 발송 → 알림을 누르기 전에 로그아웃 → 알림 누름 → 로그인 | 로그인(·온보딩) 뒤 그 신청 기록 상세 |
| B6 | 다른 종류 | `notification_type`을 `APPLICATION_DEADLINE`·`STATUS_CONFIRMATION`으로 바꿔 발송 | 둘 다 그 신청 기록 상세 |
| B7 | 열 수 없는 알림 | `application_id`를 `null`로 발송 | 눌러도 홈 그대로, 오류 없음 |
| B8 | 남의 기록 id | 내 것이 아닌 신청 기록 id로 발송 | 상세 화면의 기존 「찾을 수 없음」 처리, 앱이 멈추지 않음 |
| B9 | 알림 채널 | 기기 설정 → 앱 → 알림 | 채널 이름이 「일정 알림」 |

C. 실제 기한 알림 문구 (09:00 스케줄러)

| # | 확인할 것 | 방법 | 통과 기준 |
| --- | --- | --- | --- |
| C1 | 오늘 발송 작업의 문구 | 배포 다음 날 09:01 이후 `select deduplication_key, title, body, status from housing.push_delivery where deduplication_key like 'deadline:%' and scheduled_at >= current_date` | `title`·`body`가 경우별 문구 표와 맞음(받침·시각 없음 포함). 기기를 등록하고 설정을 켠 회원만 행이 생기므로 비어 있을 수 있다 |
| C2 | 내 기기로 온 알림 | 전날 내 QA 계정으로 「3일 뒤 서류 마감」이나 「다음 날 시작 일정」이 있는 공고에 신청 기록을 만들어 둠 → 09:00 | 잠금화면 제목·본문이 C1과 같고, 누르면 그 기록 |

- 경우별 문구(3일 전·당일·시작·합침·시각 없음·모르는 코드)는 모두 BE 단위 테스트에서 확인한다. C는 실데이터로 한두 경우만 맞으면 된다. 맞는 공고가 없으면 C2는 건너뛰고 C1만 기록한다.
- A·B는 FE 변경, C는 BE 변경을 확인한다. B는 서버 배포만 되어 있으면(BE 문구 변경과 무관) 할 수 있다.
- 끝나면 테스트 행 지우기 SQL을 실행한다.

## 하지 않을 것

- 권한 안내 시트·알림 설정 화면(-592, 머지됨), 설정 저장 연동(-559)
- `expo-crypto` 외 패키지 추가·`app.json` 플러그인 변경(-592에서 함)
- 알림 아이콘·앱 아이콘(앱 아이콘이 없어 11/10에 뺌)
- 공고 정정·취소 알림(-602, 하지 않기로 함)과 「공고 변경」 토글(숨김, `noticeChange` false 유지)
- 지난 일정 상태 확인 푸시(`STATUS_CONFIRMATION`) 발송: 종류만 있고 보내는 코드가 develop에 없다. 홍석호 님께 확인할 일로 남긴다. 누르면 여는 경로는 FE에서 함께 처리한다
- iOS 실기기 확인(안드로이드만 확인 가능)

## 열린 질문

없음.

정한 것(11/11): 설치 id는 `expo-crypto`. 실기기 확인은 머지·배포 뒤 사용자가 EC2에서 DB·로그를 보며 한다(시나리오는 위). 앱 사용 중 알림도 배너로 보인다. 알림 문구는 BE에서 만든다(잠금화면 문구는 서버가 보낸 값이라 FE에서 만들 수 없음). BE 문구는 09:00 발송 작업에 넣을 때 지금 일정과 공고 이름으로 만든다(B안, DB 변경 없음). 대상을 정한 뒤 보내기 전에 공고 이름이 바뀌는 경우는 드물어 따로 막지 않는다.
