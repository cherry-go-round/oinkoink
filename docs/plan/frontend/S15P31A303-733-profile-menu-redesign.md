# S15P31A303-733 — 내 정보 탭 메뉴와 하위 화면을 새 확정 시안(D안)으로

## 티켓·완료 기준

- 티켓: [S15P31A303-733](https://ssafy.atlassian.net/browse/S15P31A303-733)
- 브랜치: `feat/S15P31A303-733-profile-menu-redesign`
- 시안: Figma 09 내 정보 「USR-02·COM-03 내 정보 · 확정 (11/12 새 버전)」 섹션(`2149:372`)
- 완료 기준:
  - [ ] 메뉴: 맨 위 「내 정보」 제목, 회색 바탕에 흰 판, 판 제목·줄 글자를 줄이고 간격을 좁힌다. 안쪽 「내 정보」 줄 이름은 「내 조건」으로, 알림 설정 줄의 보조 글자는 뺀다
  - [ ] 내 조건: 상단 바 제목을 「내 조건」으로, 흰 바탕에 영역마다 판 제목 + 「수정」, 영역 사이는 회색 선
  - [ ] 알림 설정: 흰 바탕에 판 없이 두 줄, 항목 이름·설명 문구를 시안대로(「신청 일정 알림」·「서류 마감 알림」), 판 제목·아래 각주 삭제
  - [ ] 약관 3종: 흰 바탕, 「한눈에 보기」만 연회색 상자
  - [ ] 웹 mock과 안드로이드 폰에서 시안과 대조

## 왜 필요한가

- 지금 메뉴는 판 제목 18, 줄 이름 16 굵게, 줄 위아래 14라서 홈·공고 화면보다 글자가 크고 간격이 넓다.
- 탭 안 「내 정보」 줄이 탭 이름과 겹친다. 그래서 「내 조건」으로 바꾼다.
- 시안 바탕 규칙(11/12 결정): 회색 바탕에 흰 판은 메뉴 화면만 쓴다. 메뉴에서 열리는 화면(내 조건·알림 설정·약관)은 흰 바탕이다.

## 할 일 — 파일 단위

- `frontend/src/components/TopBar.tsx`
  - 하위 화면 상단 바 모양을 옵션으로 더한다.
    - 제목: 18 굵게, 남색(`title18Bold` + `textAccent`)
    - 아래 선 없음, 바탕 투명
  - 기본 모양은 그대로 둔다. 원문 뷰어·가입·서류 화면은 바뀌지 않는다.
- `frontend/src/features/profile/screens/ProfileMenuScreen.tsx`
  - 맨 위 제목 줄: 「내 정보」. 공고 탭 제목 줄과 같이 높이 56, 왼쪽 20, `title18Bold` 남색.
  - 내용: 좌우 20, 위 8, 판 사이 12.
  - 판: 모서리 20, 안쪽 위 16·좌우 16·아래 6, 판 제목 16 굵게.
  - 줄: 위아래 11. 이름은 `body16Medium`, 보조 글자는 `caption12Regular`(결정 1). 화살표는 20이다.
  - 「내 정보」 줄 → 「내 조건」. 알림 설정 줄의 보조 글자(`getNotificationSummary`)와 알림 설정 조회는 뺀다.
- `frontend/src/features/profile/screens/ProfileInfoScreen.tsx`
  - 상단 바: 제목 「내 조건」(세 곳). 하위 화면 상단 바(검색 아이콘 포함)로 바꾼다.
  - 영역 사이에 회색 선(`border`)을 둔다.
- `frontend/src/features/profile/components/ProfileSectionCard.tsx`
  - 테두리 카드를 없애고 흰 바탕에 바로 놓는다.
  - 판 제목: 18 → 16 굵게.
  - 「수정」: 오른쪽 끝을 값과 맞춘다(안쪽 여백 16 → 0).
  - 줄 높이: Figma대로 40. 「입력하기」는 지금처럼 `hitSlop`으로 누르는 영역을 넓힌다.
  - 추가 질문 묶음 사이 구분선은 그대로 둔다.
- `frontend/src/features/profile/components/ProfileTopBar.tsx`
  - 「내 조건」은 위 하위 화면 상단 바로 옮긴다.
  - 영역 수정 화면이 계속 쓰므로 파일은 남긴다(이전 버전 화면 그대로).
- `frontend/src/features/notification/screens/NotificationSettingsScreen.tsx`
  - 흰 바탕, 하위 화면 상단 바, 내용 좌우 20·위 8.
  - 판, 「받을 알림」 제목, 줄 사이 선, 아래 각주(`NOTIFICATION_SCOPE_NOTE`)를 뺀다.
  - 기기 알림 꺼짐 안내
    - 모양: 연파랑 상자, 모서리 20, 안쪽 16, 간격 8
    - 문구: 「푸시를 받으려면 기기 알림 허용이 필요해요.」(시안)
- `frontend/src/features/notification/components/NotificationToggleRow.tsx`
  - 줄 위아래 11. 이름은 `body16Medium`, 설명은 `caption12Regular`(결정 1).
  - 읽어 주는 이름은 `${title} 알림` → `title`. 이름이 이미 「~ 알림」이라 「알림 알림」이 되지 않게 한다.
  - 켜기·끄기는 지금처럼 기기 기본 `Switch`를 쓴다.
- `frontend/src/features/notification/labels.ts`
  - 이름: 「신청 일정 알림」, 「서류 마감 알림」.
  - 설명: 「신청 시작일과 지난 일정의 결과를 알려 드려요.」, 「서류 제출 마감 전에 미리 알려 드려요.」
  - 토스트에 쓰는 짧은 이름: 「서류 기한」 → 「서류 마감」.
  - 쓰지 않게 되는 `NOTIFICATION_SCOPE_NOTE`, `getNotificationSummary`는 지운다. 테스트도 함께 정리한다(`labels.test.ts`).
- `frontend/src/features/auth/screens/TermScreen.tsx`
  - 하위 화면 상단 바, 내용 위 8.
  - 「한눈에 보기」: 연파랑 → 연회색(`bgSubtle`) 상자, 모서리 20, 안쪽 16, 간격 6. 제목은 16 굵게 기본 글자색, 요약 줄은 14 보통.
  - 표 줄 상자: 선 대신 연회색 바탕, 안쪽 좌우 16.
  - 가입 화면의 「보기」에서도 같은 화면이 열리므로 그쪽도 같이 바뀐다.
- `frontend/src/theme/spacing.ts`
  - 필요하면 메뉴 줄 화살표 20, 메뉴 줄 위아래 11 같은 이름만 더한다.
- Figma(코드보다 먼저, 결정 1): 확정 섹션 글자를 Foundations 글자 스타일로 바꿨다(완료).
- 결과 문서: `docs/result/frontend/S15P31A303-733-profile-menu-redesign.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` (frontend)
- 웹 mock(8085 임시 실행, 8083은 건드리지 않음)
  - 다음 화면을 Figma 확정 섹션 캡처와 나란히 대조한다: 메뉴, 내 조건, 알림 설정(기기 알림 꺼짐 포함), 약관 3종, 로그아웃 확인
  - 가입 화면 「보기」로 연 약관도 확인한다
- 안드로이드 폰(로컬 릴리스 APK, `C:\b686`)
  - 위 화면의 글자 줄바꿈, 탭바 아래 여백, 토글 동작을 본다
  - 알림 켜기·끄기 토스트 문구를 확인한다

## 하지 않을 것

- 내 조건의 검색·영역 수정·저장 전 확인 시트. 이전 버전 화면을 그대로 둔다.
- 관심 지역 선택 전체 화면과 로그아웃 확인 창. 이미 시안과 같다.
- 알림 동의 시트 모양. 이름만 같이 바뀐다(결정 2).
- 기기 기본 `Switch`를 Figma 토글 모양으로 직접 그리기.

## 결정

1. **글자 크기(11/12 사용자 결정 「컴포넌트에 있는 걸로」)**: 시안의 15·13을 Figma 컴포넌트·Foundations 글자 스타일로 바꿨다. Figma 확정 섹션 글자에도 스타일을 연결했다.
   - 메뉴·알림 줄 이름 15 SemiBold → Body/16 Medium(`body16Medium`, Choice Row와 같음)
   - 보조 글자·알림 설명·시행일 13 → Caption/12 Regular(`caption12Regular`)
   - 약관 조 제목 15 → Body/16 Bold(`body16Bold`)
   - 「수정」 13 → Caption/12 Bold(`caption12Bold`)
   - 내 조건 줄 14 → Body/14 Regular·Medium(줄 높이 22)
2. **알림 동의 시트 이름**: 추천대로 같이 바꾼다. 같은 알림을 두 이름으로 부르지 않게 한다.

## 열린 질문

- 없음
