# S15P31A303-559 — 알림 받을 항목 설정 API 연동

## 1. 머리말

- 티켓: [S15P31A303-559](https://ssafy.atlassian.net/browse/S15P31A303-559)
- 브랜치: `feat/S15P31A303-559-notification-preferences-api`
- 계획서: [S15P31A303-559-notification-preferences-api.md](../../plan/frontend/S15P31A303-559-notification-preferences-api.md)
- 한 줄 요약: -592가 앱 메모리에 두던 알림 설정을 `GET`·`PUT /api/me/notification-preferences`로 바꾸고, mock 응답·조회 실패 화면을 더했다. 서버에서 이미 알림을 고른 회원에게는 동의 시트를 띄우지 않는다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/notification/preferencesApi.ts` | 앱 메모리 값 → `requestApi` `GET`·`PUT /me/notification-preferences` |
| `frontend/src/features/notification/types.ts` | 저장 요청 타입 `NotificationPreferencesRequest`(`selectionCompleted` 뺀 세 항목) |
| `frontend/src/features/notification/mocks.ts`(새 파일) | mock 서버의 설정 상태. 첫 값 미선택, 저장하면 선택 완료 |
| `frontend/src/api/mocks/index.ts` | mock 경로 표에 `GET`·`PUT /me/notification-preferences` |
| `frontend/src/features/notification/screens/NotificationSettingsScreen.tsx` | 조회 실패 시 `ErrorState`(다시 시도), 안내 문장은 설정을 불러왔을 때만 |
| `frontend/src/features/notification/hooks/useNotificationConsentSheet.ts` | 시트를 띄우기 전에 서버 `selectionCompleted` 확인 |

## 3. 코드

- **API 함수**: `profile/api.ts`처럼 `requestApi`를 쓴다. mock 모드 분기는 함수에 두지 않고 mock 경로 표가 받는다. 그래서 mock에서도 같은 요청 경로를 지나간다. 저장 본문은 `{ applicationSchedule, documentDeadline, noticeChange: false }`로, 명세대로 `selectionCompleted`는 보내지 않는다.
- **mock 상태**: 서버 규칙을 그대로 흉내 낸다. 첫 조회는 `selectionCompleted: false`와 모두 꺼짐이고, 저장하면 모두 꺼도 `selectionCompleted: true`다. 저장한 값은 다음 조회에 돌아온다. 새로고침하면 처음 값으로 돌아간다.
- **조회 실패**: 설정 화면의 `TODO(S15P31A303-559)` 자리에 다른 내 정보 화면과 같은 `ErrorState`를 두었다. 실패 화면 바로 아래에 「등록한 신청 기록의 확정 일정만 …」 문장이 붙으면 어색해서, 이 문장은 설정을 불러왔을 때만 보인다. MY 카드 요약은 원래부터 값이 없으면 줄을 비우므로 바꾸지 않았다.
- **동의 시트(11/10 결정 A)**: 기기에 「보였음」이 없을 때 `queryClient.ensureQueryData`로 설정을 확인한다(캐시가 있으면 캐시, 없으면 조회). `selectionCompleted: true`면 시트를 띄우지 않고 「보였음」만 남긴다. 조회가 실패하면 지금처럼 기기 기억만 보고 띄운다. 쿼리 기본 재시도(`shouldRetryQuery`)를 거치므로 이때는 시트가 몇 초 늦게 뜬다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend/`에서 `npm test` | 60개 묶음 763개 통과 |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npm run format:check` | 통과 |
| mock 서버(웹, 375×812): 내 정보 탭 | 첫 조회 미선택 → MY 요약 「꺼짐」 |
| 알림 설정에서 서류 기한 켬 | 토스트 「서류 기한 알림을 켰어요.」, 뒤로 가면 MY 요약 「서류 기한」 |
| 알림 설정에 다시 들어감 | 서류 기한 켜짐 그대로(`staleTime` 0이라 들어올 때 mock을 다시 조회) |
| 이미 고른 상태에서 신청 기록 직접 입력 등록 | 신청 관리 탭에 시트 안 뜸, 기기에 「보였음」 기록 |
| 새로고침(mock 미선택)·「보였음」 지우고 등록 | 시트 뜸 → 「알림 받기」 → MY 요약 「신청 일정 · 서류 기한」 |
| 조회 실패(mock 조회를 잠시 오류로 바꿈) | MY 요약 줄 비어 있음, 설정 화면 「잠시 문제가 생겼어요. / 다시 시도」, 안내 문장 숨김 |
| 조회 실패 중 「보였음」 지우고 등록 | 시트 뜸(기기 기억만 보고 띄우는 대체 경로) |

실서버 대조(11/10, 로컬 웹 실 API 모드 → CORS 프록시 → `https://oinkoink.kr/api`, 테스트 계정은 사용자가 로그인). 응답은 원본 그대로, 요청 본문은 `fetch`를 감싸 기록했다.

| 단계 | 요청 본문 | 응답 `data` | 화면 |
| --- | --- | --- | --- |
| 내 정보 탭 첫 조회 `GET` | — | `selectionCompleted:false, applicationSchedule:false, documentDeadline:false, noticeChange:false` | MY 요약 「꺼짐」, 설정 토글 둘 다 꺼짐 |
| 서류 기한 켬 `PUT` | (기록 전) | `true, false, true, false` | 서류 기한 켜짐 |
| 신청 일정 켬 `PUT` | `{"applicationSchedule":true,"documentDeadline":true,"noticeChange":false}` | `true, true, true, false` | 토스트 「신청 일정 알림을 켰어요.」 |
| 새로고침 뒤 `GET` | — | `true, true, true, false` | 토글 둘 다 켜짐 |
| 신청 일정 끔 `PUT` | `{"applicationSchedule":false,"documentDeadline":true,"noticeChange":false}` | — | 토스트 「신청 일정 알림을 껐어요. 일정이 다가와도 알려 드리지 않아요.」 |
| 서류 기한 끔 `PUT` | `{"applicationSchedule":false,"documentDeadline":false,"noticeChange":false}` | `true, false, false, false` | 토스트 「서류 기한 알림을 껐어요. 마감이 다가와도 알려 드리지 않아요.」 |
| 새로고침 뒤 내 정보 탭 `GET` | — | `true, false, false, false` | MY 요약 「꺼짐」 |

- 요청 본문에 `selectionCompleted`가 없고, 모두 꺼도 서버가 `selectionCompleted: true`로 돌려준다(명세와 같음).
- 대조 뒤 테스트 계정은 「고른 상태, 모두 꺼짐」으로 남았다(사용자 승인). `selectionCompleted`를 false로 되돌리는 API는 없어, 이 계정으로는 동의 시트가 뜨지 않는다.
- 실서버에서 동의 시트가 안 뜨는지는 실제 신청 기록을 만들어야 해서 보지 않았다(mock에서 확인).
- 잠시 바꾼 mock은 확인 뒤 되돌렸고, 되돌린 상태로 위 네 검사를 다시 돌려 통과했다.
- 생략·실행 불가 항목과 이유:
  - **배포 확인(11/10)**: 배포 서버 OpenAPI(`https://oinkoink.kr/v3/api-docs`)에 `GET`·`PUT /api/me/notification-preferences`가 있다. 요청 스키마 `NotificationPreferencesRequest`는 세 필드 모두 필수, 응답 `NotificationPreferencesResponse`는 네 필드로 FE 타입과 같다.
  - 저장 실패(03-2)는 -592에서 확인한 구조를 바꾸지 않아 다시 보지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(90378cfe, -592 머지 포함)에서 시작했고 그 뒤 새 커밋은 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(두 기준 모두 mock과 실서버에서 확인).
- 남은 작업·위험:
  - 한 기기에서 다른 계정으로 로그인하면, 그 계정이 한 번도 고르지 않았어도 시트가 뜨지 않는다(「보였음」이 기기 단위). 알림 설정 화면에서 켤 수는 있다.
  - 토큰 등록(`TODO(S15P31A303-558)` 두 곳)은 -558에서 한다.
- 전달 상태: 미커밋·미push. 커밋·push·MR은 각각 승인이 필요하다. 머지는 사람이 한다.
