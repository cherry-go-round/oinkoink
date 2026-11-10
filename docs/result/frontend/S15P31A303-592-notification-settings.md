# S15P31A303-592 — FUT-01 알림 권한 안내·알림 설정 화면

## 1. 머리말

- 티켓: [S15P31A303-592](https://ssafy.atlassian.net/browse/S15P31A303-592)
- 브랜치: `feat/S15P31A303-592-notification-settings`
- 계획서: [S15P31A303-592-notification-settings.md](../../plan/frontend/S15P31A303-592-notification-settings.md)
- 한 줄 요약: 신청 기록을 처음 등록한 직후 알림 동의 시트를 한 번 띄우고, 내 정보 탭 MY 카드에 「알림 설정」 줄과 알림 설정 화면(토글 2개·기기 알림 꺼짐 안내·토스트)을 만들었다. 설정 저장·토큰 등록은 자리만 두고 -559·-558이 채운다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | `expo-notifications ~57.0.25` (`npx expo install`) |
| `frontend/app.json` | `plugins`에 `expo-notifications` (아이콘·채널 설정 없음, -558이 정함) |
| `frontend/src/features/notification/types.ts` | 화면 설정(`NotificationChoices`)·서버 모양(`NotificationPreferences`)·기기 권한 |
| `frontend/src/features/notification/labels.ts`(+ 테스트) | 항목 이름·시각 설명·안내 문장·토스트 문장·MY 카드 요약 |
| `frontend/src/features/notification/permissionStatus.ts`(+ 테스트) | `expo-notifications` 권한 응답 → `granted`·`denied`·`undetermined` |
| `frontend/src/features/notification/notificationPermission.ts` / `.web.ts` | 권한 읽기·요청, 「설정 열기」(`Linking.openSettings`). 웹은 늘 허용 |
| `frontend/src/features/notification/consentSheetStorage.ts` / `.web.ts` | 동의 시트를 이미 보였는지 기기에 기억(`notification.consent-sheet-shown.v1`) |
| `frontend/src/features/notification/consentSheetRequest.ts` | 등록 화면 → 신청 관리 탭으로 「시트 띄우기」를 넘기는 메모리 값 |
| `frontend/src/features/notification/preferencesApi.ts` | 설정 조회·저장 자리(앱 메모리). `TODO(S15P31A303-559)` |
| `frontend/src/features/notification/queryKeys.ts` | `notificationKeys.preferences()` |
| `frontend/src/features/notification/hooks/` | `useNotificationPreferences`·`useNotificationPreferencesSaver`(먼저 바꾸고 실패 시 되돌림), `useNotificationPermission`(앱 복귀 때 다시 읽음), `useNotificationConsentSheet` |
| `frontend/src/features/notification/components/NotificationToggleRow.tsx` | 제목·설명·스위치 한 줄. 시트와 설정 화면이 같이 씀 |
| `frontend/src/features/notification/components/NotificationConsentSheet.tsx` | 동의 시트(Figma 01). `SheetModal` 사용 |
| `frontend/src/features/notification/screens/NotificationSettingsScreen.tsx` | 알림 설정 화면(Figma 03·04·03-1·03-2) |
| `frontend/src/app/my-info/notifications.tsx` | `/my-info/notifications` 라우트 |
| `frontend/src/features/profile/screens/ProfileMenuScreen.tsx` | MY 카드 맨 아래 「알림 설정」 + 요약 |
| `frontend/src/features/applicationRecord/screens/ApplicationRecordScreen.tsx` | 등록 성공 뒤 시트 요청을 세우고 신청 관리 탭으로 |
| `frontend/src/features/application/screens/ApplicationListScreen.tsx` | 요청이 있으면 동의 시트를 띄움, 저장 실패 시 기존 토스트로 안내 |

## 3. 코드

- **동의 시트는 등록 직후 한 번**: 등록 화면은 신청 관리 탭으로 `replace`하므로, 「시트를 띄워 달라」는 앱 메모리 값으로 넘긴다(카카오 공유 링크 대기 값과 같은 방식). 주소 매개변수는 웹 새로고침 때 다시 뜰 수 있어 쓰지 않았다. 탭이 포커스를 받으면 값을 꺼내 비우고, 기기 저장소에 「보였음」이 없을 때만 남기고 띄운다. 띄우는 순간 남기므로 「나중에」·막 누르기·뒤로 가기·권한 거절 뒤에도 다시 뜨지 않는다. 저장소를 읽거나 쓰지 못하면 매번 뜰 수 있어 띄우지 않는다.
- **시트 버튼**: 「알림 받기」는 OS 권한을 요청하고, 허용일 때만 고른 값을 저장한다(`TODO(S15P31A303-558)` 토큰 등록 자리). 두 토글을 모두 끄고 누르면 권한은 묻지 않고 「모두 끔」 선택으로 저장한다(서버에서 미선택과 구별됨). 「나중에」·닫기·거절은 아무것도 저장하지 않는다. Figma 01에 없는 「나중에」는 지시대로 「알림 받기」 아래 글자 버튼으로 두었다.
- **설정 상태의 자리**: 설정은 React Query 캐시 하나를 MY 카드 요약과 설정 화면이 같이 본다. 지금 `preferencesApi.ts`는 앱 메모리 값을 돌려주고 저장은 바로 성공한다. -559는 이 파일의 두 함수만 `GET`·`PUT`으로 바꾸면 된다. 첫 값은 서버 첫 조회와 같은 미선택(`selectionCompleted: false`, 모두 꺼짐)이고, 저장은 늘 `noticeChange: false`를 붙인다.
- **토글과 토스트**: 저장 Hook이 화면을 먼저 바꾸고, 실패하면 이전 값으로 되돌린다. 화면은 성공 때 「{항목} 알림을 켰어요.」/「{항목} 알림을 껐어요. {마감·일정}이 다가와도 알려 드리지 않아요.」, 실패 때 「알림 설정을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.」를 기존 `Toast`로 띄운다. 기기 권한을 아직 묻지 않은 상태에서 켜면 그때 권한을 묻고(Figma 03 메모), 허용하면 「알림을 켰어요.」, 거절하면 저장하지 않는다.
- **기기 권한**: 안드로이드 13 이상은 한 번도 묻지 않아도 `denied`(다시 물을 수 있음)를 주므로, 다시 물을 수 없는 거절만 「꺼짐」으로 본다(`permissionStatus.ts`). 꺼짐이면 위에 「기기 알림이 꺼져 있어요」와 「설정 열기」를 두고 토글을 흐리게(누를 수 없게) 한다. 기기 설정에 다녀와 앱으로 돌아오면 권한을 다시 읽는다.
- **글자 굵기**: Figma 섹션이 전부 Bold로 바뀌어 있어 기존 화면에 맞췄다. 줄 제목 `body15Bold`, 설명 `body13Regular`, 시트 제목 `title22Bold`, 안내 카드 제목 `body16Bold`. 상단 바는 Figma 03처럼 왼쪽 정렬인 기존 `TopBar`를 썼다.
- **어절 줄바꿈**: 시트 설명·항목 설명·안내 문장에 `lineBreakStrategyIOS="hangul-word"`. 안드로이드는 RN에 같은 설정이 없다.
- **웹 스위치 색**: react-native-web은 켜진 손잡이를 `activeThumbColor`(기본 청록)로 칠해서 흰색을 따로 넘겼다. RN 타입에 없는 값이라 `as object`로 펼친다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend/`에서 `npm test` | 60개 묶음 763개 통과(새 `labels.test.ts`·`permissionStatus.test.ts` 포함) |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm run format:check` | 통과 |
| mock 서버(웹, 375×812): 내 정보 탭 | MY 카드 「알림 설정 / 꺼짐」(02) |
| 알림 설정 화면 | 미선택이라 둘 다 꺼짐(03). 서류 기한 켬 → 「서류 기한 알림을 켰어요.」, 끔 → 「서류 기한 알림을 껐어요. 마감이 다가와도 알려 드리지 않아요.」(03-1). 신청 일정 켬 → MY 요약 「신청 일정」 |
| 신청 기록 직접 입력 등록 | 신청 관리 탭에 동의 시트(01), 두 토글 켜짐. 「나중에」 → 닫힘, 저장소에 「보였음」, 요약 그대로 |
| 두 번째 등록 | 시트 안 뜸 |
| 저장소 값을 지우고 세 번째 등록 → 시트에서 신청 일정 끄고 「알림 받기」 | MY 요약 「서류 기한」 |
| 기기 알림 꺼짐(웹 권한 함수를 잠시 `denied`로 바꿈) | 위 안내·「설정 열기」, 토글 흐림(04) |
| 저장 실패(저장 함수를 잠시 실패로 바꿈) | 켬 → 잠깐 켜졌다가 꺼짐으로 되돌아가고 실패 토스트(03-2, 화면 DOM으로 확인) |

- 04 확인 뒤 「받을 알림」 글자도 토글 줄과 같이 흐리게 했다(Figma 04는 카드 전체가 흐림). 이 한 줄은 웹 화면으로 다시 보지 않았다.
- 잠시 바꾼 두 곳은 확인 뒤 되돌렸고, 되돌린 상태로 위 네 검사를 다시 돌려 통과했다.
- 생략·실행 불가 항목과 이유: 실제 OS 권한 창, 「설정 열기」로 기기 설정 이동, 안드로이드 어절 줄바꿈, 네이티브 스위치 모양은 실기기(development build)가 필요해 확인하지 못했다. `expo-notifications`가 네이티브 모듈이라 지금 설치된 빌드에는 들어 있지 않다. -558 실기기 확인 때 같은 빌드로 본다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(ba44c8ca)에서 시작했다. 그 뒤 develop에 `ai/` 변경 커밋 3개가 더 들어왔고 프런트엔드와 겹치지 않는다. 커밋 뒤 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(세 기준 모두 웹 mock에서 확인). 단, 실제 OS 권한 창·거절 상태는 실기기 확인 전이다.
- 남은 작업·위험:
  - -559: `preferencesApi.ts`를 `GET`·`PUT`으로 바꾸고, 조회 실패 화면(`TODO`)과 mock API 응답을 더한다. 서버가 이미 `selectionCompleted: true`면 동의 시트를 띄우지 않는 조건도 이때 더할 수 있다.
  - -558: 시트·설정 화면의 `TODO(S15P31A303-558)` 두 곳에서 허용 직후 토큰을 등록한다. `expo-notifications` 설치는 이 티켓에서 끝났으니 -558 계획서의 설치 단계와 폴더 이름(`pushNotification/` → `notification/`)을 맞춰야 한다.
  - 시트 「보였음」은 기기 단위다. 같은 기기에서 다른 계정으로 로그인하면 그 계정에는 시트가 뜨지 않는다(알림 설정에서 켤 수 있다).
  - 안드로이드는 어절 단위 줄바꿈 설정이 없어 긴 설명이 글자 단위로 끊길 수 있다. 실기기에서 확인한다.
- 전달 상태: 미커밋·미push. 커밋·push·MR은 각각 승인 필요. 머지는 사람이 한다.
