# S15P31A303-592 — FUT-01 알림 권한 안내·알림 설정 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-592](https://ssafy.atlassian.net/browse/S15P31A303-592)
- 브랜치: `feat/S15P31A303-592-notification-settings`
- 완료 기준:
  - [ ] 권한 요청 전 안내 화면이 보인다 → 신청 기록을 처음 등록한 직후 동의 시트(Figma 01)
  - [ ] 권한 거절 상태에서 기기 설정 안내가 보인다 → 알림 설정 화면 위 「기기 알림이 꺼져 있어요」 + 「설정 열기」(Figma 04)
  - [ ] 항목별 켜기·끄기가 화면에서 동작한다 → 알림 설정 화면 토글 2개 + 토스트(Figma 03·03-1·03-2)

## 왜 필요한가

BE 알림(-597~-601)은 develop에 있지만 앱에는 알림을 받겠다고 고르거나 끄는 화면이 없다. 서버는 설정을 한 번도 고르지 않은 회원(`selectionCompleted: false`)에게 보내지 않으므로, 이 화면이 있어야 -559(설정 저장)·-558(토큰 등록)이 붙을 자리가 생긴다.

11/10 결정: 동의는 알림이 처음 필요해질 때(신청 기록 첫 등록 직후) 시트로 받는다. 「공고 변경」(정정·취소, -602)은 하지 않아 화면에서 뺀다.

## 디자인 기준

Figma `h5Kfz3c9Fo5ddn5BrFaOmN` 🧪 시안·검토 섹션 `1836:1856`의 01·02·03·04·03-1·03-2와 메모.

- 글자 굵기는 섹션 전체가 Bold로 잘못 바뀌어 있어 기존 화면 기준으로 맞춘다: 카드 제목 `title18Bold`, 줄 제목 `body16Bold`(내 정보 탭 `MenuRow`와 같음), 설명 `body13Regular`/`body14Regular`, 버튼 `button16Bold`, 토스트는 기존 `Toast` 그대로.
- 01 배경(홈)은 임시다. 실제로는 등록 뒤 돌아가는 신청 관리 탭 위에 뜬다.
- Figma 01에는 「나중에」가 없지만 티켓 지시대로 「알림 받기」 아래 글자 버튼으로 둔다.

## 할 일 — 파일 단위

새 폴더 `frontend/src/features/notification/` (-558도 같은 폴더에 토큰 등록 파일을 둔다. -558 계획서의 `pushNotification/` 폴더 이름은 이 폴더로 맞추도록 그 세션에 알린다.)

- `types.ts`: 화면에서 다루는 설정 `{ applicationSchedule, documentDeadline }`와 서버 모양 `{ selectionCompleted, applicationSchedule, documentDeadline, noticeChange }`(API 명세 -597). `noticeChange`는 화면에 없고 저장할 때 늘 `false`로 채운다(Figma 03 메모).
- `labels.ts`: 항목 이름·시각 설명(시트용 짧은 문장, 설정 화면용 시각 문장), 아래 안내 문장, 토스트 문장, MY 카드 요약을 만드는 함수. 문구는 `docs/notification-policy.md`와 Figma를 따른다.
  - 시트: 「신청 시작일과 지난 일정 결과 확인」 / 「서류 제출 마감 3일 전과 당일」
  - 설정: 「신청 시작일 오전 9시, 지난 일정 결과 확인은 다음 날 오후 1시」 / 「서류 제출 마감 3일 전과 당일 오전 9시」, 아래 「등록한 신청 기록의 확정 일정만 알려 드려요. 날짜가 아직 정해지지 않은 일정은 알리지 않아요.」
  - 토스트: 끌 때 「{항목} 알림을 껐어요. 마감이 다가와도 알려 드리지 않아요.」(신청 일정은 뒷문장을 「일정이 다가와도 …」로), 켤 때 「{항목} 알림을 켰어요」, 실패 「알림 설정을 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.」
  - MY 카드 요약: 켜진 항목을 「신청 일정 · 서류 기한」처럼 잇고, 모두 꺼짐·미선택이면 「꺼짐」.
- `labels.test.ts`: 요약·토스트 문장 경우별 테스트.
- `notificationPermission.ts` / `notificationPermission.web.ts`: 기기 권한 상태 읽기·요청(`granted`·`denied`·`undetermined`)과 「설정 열기」(`Linking.openSettings()`). 웹은 푸시가 없으니 늘 `granted`로 둔다. 네이티브 구현 방법은 열린 질문 1.
- `consentSheetStorage.ts` / `.web.ts`: 동의 시트를 이미 보였는지 기기에 기억한다(`interestRegionStorage`와 같은 방식: SecureStore / localStorage, 키 `notification.consent-sheet-shown.v1`). 시트를 띄우는 순간 기록해, 「나중에」·닫기·거절 뒤에도 다시 뜨지 않는다. 다시 켜려면 알림 설정에서 켠다(Figma 메모).
- `consentSheetRequest.ts`: 등록 성공 → 신청 관리 탭으로 돌아가는 사이에 「시트를 띄워 달라」를 넘기는 메모리 값(`sharedNoticeLink.ts`의 대기 값과 같은 방식). 주소 매개변수는 웹 새로고침 때 다시 뜰 수 있어 쓰지 않는다.
- `hooks/useNotificationPreferences.ts`: 설정을 React Query 캐시(`notificationKeys.preferences()`)에 둔다. 지금 `queryFn`은 미선택 기본값(`selectionCompleted: false`, 모두 `false`)을 돌려주고, 저장 함수는 바로 성공하는 자리다. -559가 이 두 곳만 `GET`·`PUT`으로 바꾼다. 토글은 먼저 화면을 바꾸고, 저장이 실패하면 이전 값으로 되돌린 뒤 실패 토스트를 띄우는 구조를 지금 넣는다.
- `queryKeys.ts`: `notificationKeys`.
- `components/NotificationToggleRow.tsx`: 제목 + 설명 + RN `Switch` 한 줄. 시트와 설정 화면이 같이 쓴다. `disabled`이면 흐리게(Figma 04). 긴 설명은 `lineBreakStrategyIOS="hangul-word"`.
- `components/NotificationConsentSheet.tsx`: 기존 `SheetModal`로 만든다. 「신청 기록을 등록했어요」, 제목 「일정 알림을 받아 볼까요?」, 설명 「신청한 공고의 일정이 다가오면 알려 드려요. 받을 알림은 내 정보 › 알림 설정에서 언제든 바꿀 수 있어요.」, 토글 2개(기본 켜짐), 「알림 받기」·「나중에」.
  - 「알림 받기」: OS 권한 요청 → 허용이면 고른 값을 설정 캐시에 저장(-559가 `PUT`으로 바꿈)하고 토큰 등록 자리(`TODO(S15P31A303-558)`)를 부른 뒤 닫는다. 거절이면 아무것도 저장하지 않고 닫는다.
  - 「나중에」·막 누르기·뒤로 가기: 아무것도 저장하지 않고 닫는다.
- `screens/NotificationSettingsScreen.tsx`: 상단 「‹ 알림 설정」, 「받을 알림」 카드에 토글 2개, 아래 안내 문장. 화면에 들어올 때와 앱으로 돌아올 때(`useAppStateFocus`) 기기 권한을 다시 읽는다.
  - 권한 거절(`denied`): 위에 「기기 알림이 꺼져 있어요」 / 「휴대폰 설정에서 어디살까 알림을 켜야 아래 알림을 받을 수 있어요.」 + 「설정 열기」, 토글은 흐리게(누를 수 없음).
  - 권한을 아직 묻지 않음(`undetermined`)에서 토글을 켜면 저장과 함께 권한을 요청한다(Figma 03 메모). 거절하면 토글은 저장된 값 그대로 두고 위 안내가 나타난다.
  - 토글을 바꾸면 기존 `Toast`로 문장을 보인다.
- `frontend/src/app/my-info/notifications.tsx`: 알림 설정 라우트(`/my-info/notifications`).
- `frontend/src/features/profile/screens/ProfileMenuScreen.tsx`: MY 카드 맨 아래 「알림 설정」 줄, 아래 줄에 요약.
- `frontend/src/features/applicationRecord/screens/ApplicationRecordScreen.tsx`: 등록 성공 뒤 시트를 아직 보이지 않았으면 대기 값을 세우고 신청 관리 탭으로 간다.
- `frontend/src/features/application/screens/ApplicationListScreen.tsx`: 화면에 들어올 때 대기 값이 있으면 꺼내고 시트를 띄운다.
- (열린 질문 1이 A이면) `frontend/package.json`, `package-lock.json`, `frontend/app.json`: `expo-notifications` 추가와 플러그인 등록.

## 검증 — 단계 → 확인 방법

- 문구·요약 → `labels.test.ts`
- 대기 값·이미 보임 기억 → 단위 테스트(꺼낸 뒤 다시 꺼내면 없음)
- 정적 검사 → `frontend`에서 `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`
- 화면 → mock 서버(`.claude/launch.json`에 이 worktree용 mock 설정 추가)를 웹으로 열어 확인
  - 신청 기록 등록 → 신청 관리 탭에 시트가 뜨고, 「나중에」 뒤 다시 등록해도 뜨지 않는다
  - 내 정보 탭 MY 카드에 「알림 설정 / 꺼짐」 → 화면에서 토글을 켜고 끄면 토스트와 요약이 바뀐다
  - 기기 알림 꺼짐(04)·저장 실패(03-2)는 웹에서 만들 수 없어 임시로 값을 바꿔 화면만 보고 되돌린다(커밋하지 않음)
- 안드로이드 어절 줄바꿈·실제 권한 창 → 실기기 확인 대상으로 결과 문서에 남긴다(RN에 안드로이드 설정 없음)

## 하지 않을 것

- 설정 `GET`·`PUT` 연동, mock API 응답(-559)
- 토큰 등록·알림 눌러 열기·BE 문구(-558)
- 「공고 변경」 토글(-602 안 함, 저장 때 `false`)
- 앱 아이콘·알림 아이콘
- 계정별 시트 기억(같은 기기에서 다른 계정으로 로그인해도 다시 뜨지 않는다. -559 뒤 서버 `selectionCompleted`가 `true`면 띄우지 않는 조건을 더할 수 있다)

## 열린 질문

1. **기기 권한 읽기·요청을 이 티켓에서 `expo-notifications`로 할지.** 권한 창을 띄우고(01-1) 거절 상태를 알려면(04) 이 라이브러리가 필요하다. -558 계획서도 같은 라이브러리를 넣기로 되어 있다.
   - A(추천): 이 티켓에서 `npx expo install expo-notifications`로 넣고 권한 함수만 만든다. -558은 설치 단계를 빼고 토큰 등록만 한다. 네이티브 모듈이라 실기기 확인에는 development build가 다시 필요하다(-558과 같은 빌드로 확인).
   - B: 이 티켓은 의존성 없이 권한 함수를 「늘 허용」으로 비워 두고, -558이 채운다. 04 화면은 -558 뒤에야 실제로 보인다.
