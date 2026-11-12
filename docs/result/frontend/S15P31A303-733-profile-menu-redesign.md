# S15P31A303-733 — 내 정보 탭 메뉴와 하위 화면을 새 확정 시안(D안)으로

## 1. 머리말

- 티켓: [S15P31A303-733](https://ssafy.atlassian.net/browse/S15P31A303-733)
- 브랜치: `feat/S15P31A303-733-profile-menu-redesign`
- 계획서: [S15P31A303-733-profile-menu-redesign.md](../../plan/frontend/S15P31A303-733-profile-menu-redesign.md)
- 시안: Figma 09 내 정보 「USR-02·COM-03 내 정보 · 확정 (11/12 새 버전)」(`2149:372`)
- 한 줄 요약
  - 메뉴: 홈·공고와 같은 제목 줄을 두고, 회색 바탕에 흰 판의 글자와 간격을 줄였다.
  - 메뉴에서 열리는 화면(내 조건·알림 설정·약관): 흰 바탕에 제목 18 남색 상단 바로 바꿨다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/components/TopBar.tsx` | `variant="page"` 추가: 선·바탕 없이 제목 `title18Bold` 남색, 좌 8·우 13. 기본 모양은 그대로 |
| `frontend/src/theme/spacing.ts` | `fineSpacing[11]`(메뉴·알림 줄 위아래), `sizes.menuRowIcon`(20) |
| `frontend/src/features/profile/screens/ProfileMenuScreen.tsx` | 「내 정보」 제목 줄, 판·줄 크기·간격, 「내 조건」 줄 이름, 알림 설정 보조 글자 삭제 |
| `frontend/src/features/profile/screens/ProfileInfoScreen.tsx` | 제목 「내 조건」, `TopBar`(page) + 검색 버튼, 영역 사이 회색 선, 위 여백 8 |
| `frontend/src/features/profile/components/ProfileSectionCard.tsx` | 테두리 카드 삭제, 판 제목 16, 「수정」 오른쪽 끝 맞춤, 줄 최소 높이 40 |
| `frontend/src/features/profile/components/ProfileTopBar.tsx` | 쓰지 않게 된 검색 버튼 옵션 삭제(영역 수정 화면만 씀) |
| `frontend/src/features/notification/screens/NotificationSettingsScreen.tsx` | 흰 바탕, `TopBar`(page), 판·「받을 알림」·각주 삭제, 기기 알림 꺼짐 안내 크기·문구 |
| `frontend/src/features/notification/components/NotificationToggleRow.tsx` | 이름 `body16Medium`, 줄 위아래 11, 읽어 주는 이름 「~ 알림 알림」 중복 제거 |
| `frontend/src/features/notification/labels.ts`, `labels.test.ts` | 항목 이름·설명 문구, 짧은 이름 「서류 마감」, 안 쓰는 `NOTIFICATION_SCOPE_NOTE`·`getNotificationSummary`와 그 테스트 삭제 |
| `frontend/src/features/auth/screens/TermScreen.tsx` | `TopBar`(page), 「한눈에 보기」 연회색 상자(모서리 20)·점 뒤 내어 쓰기, 표 줄 연회색 상자, 시행일 `caption12Regular` |

Figma는 코드보다 먼저 바꿨다. 확정 섹션의 글자 15·13을 Foundations 글자 스타일로 연결했다(결정 1).

## 3. 코드

- **글자 크기(결정 1, 사용자 「컴포넌트에 있는 걸로」)**
  - 시안의 15 SemiBold는 Choice Row와 같은 `body16Medium`, 13은 `caption12Regular`·`caption12Bold`로 맞췄다.
  - typography의 「13·15는 새로 만들지 않는다」(-697) 규칙을 지킨다.
- **상단 바**
  - 하위 화면 세 곳(내 조건·알림 설정·약관)이 같은 모양이라, 공용 `TopBar`에 `variant`를 더했다.
  - 기본값을 그대로 두어 원문 뷰어·가입·서류 화면은 바뀌지 않는다.
  - 내 조건의 검색 버튼은 `TopBar`의 `children` 자리에 둔다. 아이콘은 공고 탭 검색 버튼과 같은 `Icon name="search"`(22, 기본 글자색)를 쓴다(사용자 요청).
- **메뉴**
  - 제목 줄은 공고 탭 제목 줄과 같다(높이 56, 왼쪽 20, `title18Bold` 남색).
  - 판: 모서리 20, 안쪽 위 16·좌우 16·아래 6, 판 제목 아래 2.
  - 줄: 위아래 11, 화살표 20.
  - 알림 설정 줄 보조 글자를 빼서 알림 설정 조회(`useNotificationPreferences`)도 메뉴에서 뺐다.
- **내 조건**
  - 영역 사이 선은 화면이 그리고(`index > 0`), 영역 안 추가 질문 묶음 구분선은 카드가 그대로 그린다.
  - 「수정」은 높이·좌우 여백을 없애 값 끝과 맞추고, 누르는 영역은 기존 `hitSlop` 12로 둔다.
- **알림 설정**
  - 기기 알림 꺼짐 안내 문구는 시안(「푸시를 받으려면 기기 알림 허용이 필요해요.」)으로 바꿨다.
  - 항목 이름은 알림 동의 시트와 같이 쓰므로 시트도 「신청 일정 알림」·「서류 마감 알림」으로 바뀐다(결정 2).
  - 켜기·끄기는 기기 기본 `Switch` 그대로다.
- **약관**
  - 요약 줄은 점과 글을 나눠, 글이 두 줄이 되면 점 뒤로 내어 쓴다(시안과 같음).
  - 가입 화면 「보기」로 여는 약관도 같은 화면이라 같이 바뀐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| `npm test` | 성공. 82개 묶음, 917개 통과(rebase 전) |
| `npx jest src/features/auth src/features/notification src/features/profile` (약관 요약 줄 수정 뒤) | 성공. 16개 묶음, 117개 통과 |
| rebase 뒤 `npm run typecheck`·`npm run lint`·`npm run format:check`·`npx jest` | 모두 성공. 84개 묶음, 934개 통과 |
| 웹 mock(8085, `EXPO_PUBLIC_USE_MOCK=true`, 375×812) · 내 정보 메뉴 | 제목 줄·판·줄 크기·「내 조건」·알림 설정 보조 글자 없음이 시안과 같음 |
| 웹 mock · 내 조건 | 제목 「내 조건」·검색 버튼, 흰 바탕, 판 제목 16 + 「수정」, 영역 사이 선 확인 |
| 웹 mock · 알림 설정 | 흰 바탕, 두 줄(「신청 일정 알림」·「서류 마감 알림」 + 설명), 판·각주 없음. 이름 글꼴 `Pretendard-Medium 16px` 확인 |
| 웹 mock · 개인정보 수집·이용 | 연회색 「한눈에 보기」(점 뒤 내어 쓰기), 표 줄 연회색 상자 확인 |

- 생략·실행 불가 항목과 이유
  - 안드로이드 폰 확인: 폰이 연결되어 있지 않다(`adb devices`에 에뮬레이터만 있음). 폰을 연결하면 로컬 릴리스 APK로 확인한다.
  - 기기 알림 꺼짐 화면: 웹에서는 기기 권한이 꺼진 상태를 만들 수 없어 보지 못했다.
  - 로그아웃 확인 창·관심 지역 선택: 바꾸지 않았다.
- 최신 기준 브랜치 반영 여부
  - 코드 커밋 뒤 `origin/develop`(`48d4ff8d`, -732 받은 알림 목록 머지)으로 rebase했다.
  - 충돌 두 곳을 풀었다.
    - `TopBar.tsx`: -732의 `hasDivider`와 이 작업의 `variant`를 같이 둔다. `page`는 `hasDivider`와 관계없이 선이 없다.
    - `labels.ts`: -732의 알림 목록 문구는 남기고, 이 작업에서 지운 `getNotificationSummary`는 지운 채로 둔다.
  - 풀고 나서 검사 4종을 다시 돌렸다(위 표).

## 5. 남은 것·위험

- 미충족 완료 기준: 「웹 mock과 안드로이드 폰에서 시안과 대조」 중 안드로이드 폰 확인이 남았다.
- 남은 작업·위험
  - 내 조건 영역 사이 선(`border`)과 영역 안 추가 질문 묶음 선(`divider`)의 색이 비슷해 구분이 약할 수 있다. 시안에는 묶음 선 예시가 없다.
  - 내 조건의 검색 화면은 이전 버전 그대로라 검색창 안내가 「내 정보 검색어」로 남아 있다.
  - 영역 수정 화면도 이전 버전 그대로라 가운데 제목 상단 바다.
  - -732 받은 알림 목록의 빈 화면 문구는 「신청 일정과 서류 기한 알림이 오면」이다. 알림 이름을 「서류 마감 알림」으로 바꿨으니 맞출지 정해야 한다(Figma 10 알림 확정 문구라 이 작업에서는 건드리지 않았다).
- 전달 상태: 커밋 2개(코드·문서), 미push. push·MR은 별도 승인 필요.
