# S15P31A303-732 — FUT-01 받은 알림 목록 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-732](https://ssafy.atlassian.net/browse/S15P31A303-732)
- 브랜치: `feat/S15P31A303-732-notification-list`
- 완료 기준:
  - [ ] 홈 종 아이콘을 누르면 알림 목록 화면이 열린다.
  - [ ] 받은 푸시가 최근 순으로 쌓이고, 앱을 다시 켜도 남아 있다.
  - [ ] 줄을 누르면 그 신청 상세로 간다.
  - [ ] 받은 알림이 없으면 빈 화면이 보인다.
  - [ ] 단위 테스트와 폰(로컬 APK)으로 확인한다.

## 왜 필요한가

- 홈 상단 종 아이콘은 지금 눌러도 아무 일이 없다(`HomeTopBar`의 TODO).
- 사용자 결정(11/12): 서버 목록 API 없이 이 기기에서 받은 알림만 기기에 저장해 보여 준다. 디자인은 Figma 10 알림 「FUT-01 알림 목록 · 확정 (11/12)」(`2148:700`).

## 할 일 — 파일 단위

- `frontend/src/features/notification/receivedNotifications.ts` (새 파일, 순수 함수)
  - `ReceivedNotification`: `id`(알림 요청 id), `title`, `body`, `receivedAt`(ISO), `data`(푸시 `data`).
  - `addReceivedNotifications(list, items)`: 같은 id는 한 번만, 받은 시각 최신순, 최대 50개.
  - `parseReceivedNotifications(stored)`: 저장값이 깨졌으면 빈 목록.
  - `formatReceivedTime(receivedAt, now)`: 오늘이면 「오늘 09:00」, 아니면 「11.09 (월)」(`formatMonthDotDayWeekday` 재사용).
- `frontend/src/features/notification/receivedNotifications.test.ts` (새 파일): 중복·순서·50개 자르기·깨진 값·시각 표시.
- `frontend/src/features/notification/pushNotificationEvents.ts`
  - 앱을 쓰는 중에 온 알림: `addNotificationReceivedListener`.
  - 앱이 꺼져 있거나 뒤에 있을 때 온 알림: 앱을 켤 때·앞으로 올 때 `getPresentedNotificationsAsync()`(알림창에 남은 것)와 누른 알림(`addNotificationOpenListener`가 이미 받는 응답)을 모은다.
  - `.web.ts`는 같은 모양으로 아무것도 하지 않는다.
- `frontend/src/features/notification/hooks/useReceivedNotifications.ts` (새 파일)
  - 기기 저장소(`deviceStorage`, 키 `notification.received.v1`)에 읽기·쓰기. 최근 검색어(`useRecentSearches`)와 같은 방식이고, 실패해도 알리지 않는다.
  - 로그인 중일 때만 모은다. 로그아웃·세션 만료로 로그인 전이 되면 지운다(다른 회원이 같은 기기로 로그인해도 이전 회원의 알림이 보이지 않게).
- `frontend/src/app/_layout.tsx`: 모으기 훅 연결, `notifications` 화면 등록.
- `frontend/src/app/notifications.tsx` (새 파일): 라우트.
- `frontend/src/features/notification/screens/NotificationListScreen.tsx` (새 파일)
  - `TopBar`(「‹ 알림」, 구분선 없음: 공통 TopBar에 `hasDivider` 추가), 줄은 제목 16 굵게 + 오른쪽 받은 시각 12, 아래 본문 14(위아래 16, 좌우 20). 아이콘·구분선·카드 없음.
  - 줄을 누르면 `getNotificationPath(data)`로 신청 상세. 주소가 없으면 그대로 둔다.
  - 받은 알림이 없으면 종 그림(64) + 「아직 받은 알림이 없어요」(14 굵게) + 「신청 일정과 서류 기한 알림이 오면 여기에 모여요.」(12).
- `frontend/src/features/notification/labels.ts`: 화면 문구.
- `frontend/assets/images/notification/bell.webp` (새 파일): 3D 종 그림(투명 배경, 사용자 제공).
- `frontend/src/features/home/components/HomeTopBar.tsx`: 종 아이콘 누르면 `/notifications`.
- `docs/notification-policy.md`: 「알림함은 범위에서 제외」를 「기기에서 받은 알림 목록만 보여 준다(서버 보관·조회 없음)」로 고친다.
- 결과 문서: `docs/result/frontend/S15P31A303-732-notification-list.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹 mock(8083이 아닌 임시 포트) → 종 아이콘 → 빈 화면 모양
- 폰(로컬 릴리스 APK, 실제 서버) → 앱을 쓰는 중에 받은 알림·꺼진 상태에서 받은 알림이 목록에 쌓이는지, 앱을 다시 켜도 남는지, 줄을 누르면 신청 상세로 가는지. 실제 푸시는 오전 9시 발송이라, 맞추기 어려우면 Expo 푸시 도구로 테스트 알림을 보낸다(이 기기 토큰으로, 사용자 확인 뒤).

## 하지 않을 것

- 서버 알림 목록 API, 읽음 표시, 종 아이콘 빨간 점, 날짜별 묶음, 알림 지우기.
- 관심 지역 공고 알림(서버 발송 기능이 없음).

## 열린 질문

- 보관 개수: 최근 50개로 두려고 한다.
- 로그아웃하면 목록을 지우려고 한다(위 이유). 남겨 두길 원하면 말해 달라.
- 앱이 꺼져 있을 때 온 알림 중 알림창에서 지운 것은 목록에 넣을 방법이 없다(기기가 앱을 깨우지 않음). 이 한계를 받아들일지.
