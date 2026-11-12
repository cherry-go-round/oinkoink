# S15P31A303-732 — FUT-01 받은 알림 목록 화면

## 1. 머리말

- 티켓: [S15P31A303-732](https://ssafy.atlassian.net/browse/S15P31A303-732)
- 브랜치: `feat/S15P31A303-732-notification-list`
- 계획서: [S15P31A303-732-notification-list.md](../../plan/frontend/S15P31A303-732-notification-list.md)
- 한 줄 요약: 홈 종 아이콘을 누르면 이 기기에서 받은 알림을 최신순으로 보여 주는 목록 화면을 만들었다.

## 2. 구조

| 경로                                                                       | 변경                                                                           |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `frontend/src/features/notification/receivedNotifications.ts`              | 목록 한 건 만들기·더하기(중복 제거, 최신순, 50개)·저장값 읽기·받은 시각 표시   |
| `frontend/src/features/notification/receivedNotifications.test.ts`         | 위 함수 테스트                                                                 |
| `frontend/src/features/notification/receivedNotificationStore.ts`          | 기기 저장(`notification.received.v1`)과 앱 전체가 함께 쓰는 목록               |
| `frontend/src/features/notification/hooks/useReceivedNotifications.ts`     | 목록 읽기 Hook, 받은 알림 모으기·로그아웃 시 지우기 Hook                       |
| `frontend/src/features/notification/pushNotificationEvents.ts` (`.web.ts`) | 받은 알림 모으기(`addReceivedNotificationListener`). 웹은 아무것도 하지 않는다 |
| `frontend/src/features/notification/screens/NotificationListScreen.tsx`    | 알림 목록·빈 화면                                                              |
| `frontend/src/features/notification/labels.ts`                             | 화면 문구                                                                      |
| `frontend/src/app/notifications.tsx`, `frontend/src/app/_layout.tsx`       | 라우트 등록, 모으기 Hook 연결                                                  |
| `frontend/src/features/home/components/HomeTopBar.tsx`                     | 종 아이콘 → `/notifications`                                                   |
| `frontend/src/components/TopBar.tsx`                                       | `hasDivider`(기본 true) 추가. 알림 목록만 구분선 없음                          |
| `frontend/assets/images/notification/bell.webp`                            | 빈 화면 3D 종 그림(투명 배경, 사용자 제공)                                     |
| `docs/notification-policy.md`                                              | 「알림함 제외」를 기기 저장 알림 목록으로 고침                                 |

## 3. 코드

- **모으는 경로**: 앱을 쓰는 중에 온 알림, 누른 알림, 앱을 켜거나 앞으로 올 때 알림창에 남아 있는 알림. 같은 알림은 요청 id로 한 번만 남긴다.
- **놓치지 않게**: 알림으로 앱이 켜지면 로그인 확인 전에 알림이 오므로 모으기는 로그인 상태와 상관없이 붙인다. 마지막으로 누른 알림을 `useNotificationOpen`이 지우기 전에 읽도록 그보다 먼저 부른다.
- **로그아웃**: 로그인 전이 되면 목록과 저장값을 지운다(같은 기기에 다른 회원이 로그인해도 이전 알림이 보이지 않게).
- **화면**: Figma 10 알림 「FUT-01 알림 목록 · 확정 (11/12)」. 줄은 제목 16 굵게 + 오른쪽 받은 시각 12, 아래 본문 14. 오늘이면 「오늘 09:00」, 아니면 「11.09 (월)」. 누르면 `getNotificationPath`로 신청 상세(푸시 누름과 같음).
- **상단바**: 공통 `TopBar`에 `hasDivider`(기본 true)를 더해 알림 목록만 아래 구분선을 뺐다(사용자 요청 11/12). 다른 화면은 그대로다. 제목은 공통 `TopBar`의 16 굵게를 쓴다(Figma 시안은 18).

## 4. 검증 결과

| 명령·확인 방법         | 결과                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `npm run typecheck`    | 성공                                                                                   |
| `npm run lint`         | 성공                                                                                   |
| `npm run format:check` | 성공                                                                                   |
| `npm test`             | 성공. 83개 묶음, 930개 통과                                                            |
| 웹 mock(8092)          | 홈 종 → 빈 화면(종 그림), 저장값을 넣으면 목록, 줄 누르면 `/applications/:id`          |
| 로컬 릴리스 APK 빌드   | 성공(구분선·굵기 고치기 전 빌드). 설치·실기기 확인은 하지 않음(사용자가 목업으로 확인) |

- 생략·실행 불가 항목과 이유: 실제 푸시 수신(앱 사용 중·꺼진 상태)은 실기기에서 확인하지 않았다. 웹은 푸시를 받지 않아 저장값을 직접 넣어 목록을 봤다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`880b1ddc`)에서 분리했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「받은 푸시가 쌓이고 다시 켜도 남는다」는 단위 테스트와 웹 저장값으로만 확인했다. 실제 푸시로는 확인하지 않았다.
- 남은 작업·위험: 앱이 꺼져 있을 때 와서 알림창에서 지운 알림은 목록에 들어가지 않는다(기기가 앱을 깨우지 않음). 저장은 SecureStore라 50개(약 15KB)까지 둔다.
- 전달 상태: 미커밋. 커밋·push·MR은 각각 승인이 필요하다.
