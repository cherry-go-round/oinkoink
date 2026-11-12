# S15P31A303-559 — 알림 받을 항목 설정 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-559](https://ssafy.atlassian.net/browse/S15P31A303-559)
- 브랜치: `feat/S15P31A303-559-notification-preferences-api` (-592 머지 뒤 `origin/develop`에서 딴다)
- 완료 기준:
  - [ ] 설정 화면에 서버에 저장된 항목별 on/off가 보인다
  - [ ] 항목을 바꾸면 서버에 저장되고 다시 들어와도 유지된다

## 왜 필요한가

-592에서 동의 시트·알림 설정 화면·MY 카드 요약을 만들었지만, 설정은 앱 메모리(`preferencesApi.ts`)에만 있다. 앱을 다시 켜면 사라지고 서버는 늘 `selectionCompleted: false`라 푸시를 보내지 않는다. BE 설정 API(-599)는 develop에 있으므로(`NotificationPreferencesApi.java`) 이 자리를 실제 `GET`·`PUT /api/me/notification-preferences`로 바꾼다.

계약은 API 명세 「FUT-01 푸시 토큰·설정 계약 (-597)」을 따른다.

- 조회·저장 응답 `data`: `{ selectionCompleted, applicationSchedule, documentDeadline, noticeChange }`
- 저장 요청: `selectionCompleted` 없이 세 boolean 모두. 「공고 변경」은 하지 않으므로 `noticeChange: false`(-592 결정)
- 첫 조회는 `selectionCompleted: false` + 모두 `false`. 모두 `false`로 저장하면 `selectionCompleted: true`

## 할 일 — 파일 단위

- `frontend/src/features/notification/preferencesApi.ts`: 두 함수를 `requestApi`로 바꾼다(`profile/api.ts`와 같은 방식). 조회 `GET /me/notification-preferences`, 저장 `PUT /me/notification-preferences`에 `{ applicationSchedule, documentDeadline, noticeChange: false }`. mock 모드 분기는 아래 mock 표가 받으므로 두지 않는다. 앱 메모리 값과 `TODO(S15P31A303-559)`는 지운다.
- `frontend/src/features/notification/mocks.ts`(새 파일): mock 서버용 설정 상태. 첫 값 미선택, 저장하면 `selectionCompleted: true`로 바꿔 돌려준다(서버와 같은 규칙).
- `frontend/src/api/mocks/index.ts`: 위 두 경로를 mock 표에 한 줄씩 더한다.
- `frontend/src/features/notification/screens/NotificationSettingsScreen.tsx`: `TODO(S15P31A303-559): 조회 실패 화면` 자리에 기존 `ErrorState`(다시 시도 = `refetch`)를 둔다. 아래 안내 문장은 설정을 불러왔을 때만 보인다. 로딩은 지금 `ActivityIndicator` 그대로.
- `frontend/src/features/notification/hooks/useNotificationConsentSheet.ts`: 기기에 「보였음」이 없을 때 설정을 확인한다(캐시가 있으면 캐시, 없으면 조회). 서버 설정이 이미 `selectionCompleted: true`면 시트를 띄우지 않고 「보였음」만 남긴다. 조회가 실패하면 지금처럼 기기 기억만 보고 띄운다(11/10 결정 A).
- MY 카드 요약(`ProfileMenuScreen.tsx`)은 바꾸지 않는다. 조회 전·실패 때 이미 요약 줄을 비우게 되어 있다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `frontend`에서 `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`
- mock 서버(웹) →
  - 처음 알림 설정 화면: 둘 다 꺼짐, MY 요약 「꺼짐」
  - 토글 켬·끔 → 토스트, 화면을 나갔다 다시 들어와도 값 유지(캐시를 지우고 다시 조회해도 mock 상태에서 같은 값)
  - 저장 실패·조회 실패는 mock 응답을 잠시 오류로 바꿔 03-2 되돌림·`ErrorState`를 보고 되돌린다(커밋하지 않음)
- 실서버(-599 배포 확인 뒤, 테스트 계정) → 필드 하나씩 대조
  - `GET` 응답 원본의 네 필드 ↔ 화면 토글 두 개 ↔ MY 요약
  - 토글 바꾼 뒤 `PUT` 요청 본문(세 필드, `selectionCompleted` 없음)과 응답, 앱 재시작·재로그인 뒤 `GET`이 같은 값
  - 둘 다 끈 저장 뒤 `selectionCompleted: true`인지
  - 배포 전이면 실행하지 못한 이유로 결과 문서에 남긴다

## 하지 않을 것

- 토큰 등록·알림 눌러 열기·BE 푸시 문구(-558)
- 「공고 변경」 토글과 정정·취소 알림(-602)
- 실기기 권한 창 확인(-592·-558 development build 때)
- 동의 시트 「보였음」을 계정별로 바꾸는 일(열린 질문 1의 서버 조건으로 대신함)

## 열린 질문

1. ~~서버 설정이 이미 고른 상태면 동의 시트를 띄우지 않을지~~ → 11/10 A로 결정(할 일에 반영). 한 기기에서 다른 계정으로 로그인한 경우는 여전히 뜨지 않는다(범위 밖).
2. **실서버 확인 시점.** -599가 배포 서버에 올라가 있는지 아직 확인하지 않았다. 배포 전이면 mock 확인까지로 MR을 올리고 실서버 대조를 남은 것으로 둘지, 배포를 기다릴지.
