# S15P31A303-702 — [FE][COM] 하단 탭바 아이콘을 Figma 꽉 찬 아이콘으로 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-702](https://ssafy.atlassian.net/browse/S15P31A303-702)
- 브랜치: `refactor/S15P31A303-702-tab-bar-icons` (`origin/develop` 76066556에서 분리)
- 완료 기준(Jira):
  - [ ] Figma 탭바 컴포넌트에서 아이콘 5개(홈·공고·일정·신청 관리·내 정보)를 선택(남색 `#19244D`)·기본(회색) 두 벌로 내보내 `frontend/assets/icons/tab-*.svg`를 바꾼다
  - [ ] 지금 선택·기본이 같은 파일인 신청 관리·내 정보도 두 벌로 나눈다(`BottomNavigation.tsx`의 아이콘 표)
  - [ ] 기본 회색이 Figma 값과 같은지 확인한다(Figma `#C3C8D0` / 코드 `#98A0AA`가 다름. 하나로 정한다)
  - [ ] 아이콘 크기 22, 라벨·여백은 바꾸지 않는다
  - [ ] 웹 mock에서 탭 5개를 눌러 선택·기본 모양을 확인한다

크기: 보통(공용 컴포넌트 `BottomNavigation`과 아이콘 파일 10개).

## 왜 필요한가

- 지금 탭바는 일정만 꽉 찬 아이콘이고 나머지 넷은 선 아이콘(21px, 선 1.75)이라 섞여 있다.
- 신청 관리·내 정보는 선택해도 회색 아이콘 그대로라 선택한 탭이 아이콘으로 드러나지 않는다.
- 기준 Figma: `Bottom Navigation · 5탭`(`1659:623`), 11/11 결정(꽉 찬 아이콘, 공고는 점 + 막대 목록).

## 할 일 — 파일 단위

- `frontend/assets/icons/tab-*.svg`: Figma 내보내기(22×22 viewBox)로 바꾼다.
  - 홈 `tab-home.svg`·`tab-home-active.svg`: 집 모양 채움(`M11 2L20 10V20H14V14H8V20H2V10L11 2Z`).
  - 공고 `tab-announcement.svg`·`-active.svg`: 점 4×4(모서리 2) + 막대 12×4(모서리 1.5) 세 줄(y 3·9·15). Figma가 사각형 조합이라 같은 값으로 SVG를 쓴다.
  - 일정 `tab-schedule.svg`·`-active.svg`: 이미 Figma와 같은 모양이라 회색 값만 바꾼다.
  - 신청 관리 `tab-application.svg` + 새 `tab-application-active.svg`: 접힌 문서 채움 + 흰 줄 두 개.
  - 내 정보 `tab-profile.svg` + 새 `tab-profile-active.svg`: 머리 원 + 어깨 채움.
- `frontend/src/components/BottomNavigation.tsx`: 신청 관리·내 정보도 선택·기본 두 벌로. 「아직 받지 않은 활성 아이콘」 주석 정리.
- `frontend/src/theme/spacing.ts`: `tabIcon` 21 → 22.

## 회색 정하기(추천)

Figma 안에서도 아이콘과 라벨 회색이 다르다. 아이콘은 `#C3C8D0`(채움이라 더 옅게), 라벨은 `#99A1AB`다.

- 아이콘: Figma대로 `#C3C8D0`. 꽉 찬 모양에 `#98A0AA`를 쓰면 선 아이콘보다 면적이 커서 선택한 탭과 구분이 약해진다.
- 라벨: 지금 `colors.textMuted`(`#98A0AA`)를 그대로 둔다. Figma `#99A1AB`와 RGB가 1씩 차이 나서 눈으로 구분되지 않고, 다른 화면도 이 토큰을 쓴다.

아이콘 색은 SVG 파일 안에 들어가므로 색 토큰을 새로 만들지 않는다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npx tsc --noEmit`, `npm test` (`frontend/`)
- 웹 mock(375×812) → 탭 5개를 차례로 눌러 선택 탭만 남색 채움·굵은 라벨, 나머지는 연회색 채움인지, 아이콘 22px인지
- iOS·Android는 시뮬레이터를 띄울 수 있으면 확인, 아니면 실행 불가로 기록

## 하지 않을 것

- 탭바 높이·여백·모서리·그림자(Figma는 위가 둥근 바 + 그림자, 코드는 위 테두리) — 11/12 결정으로 S15P31A303-704에서 한다
- 라벨 글자·색 토큰 변경
- 같은 탭 다시 누르면 맨 위로(홈은 -701, 공고는 기존)

## 열린 질문

- 없음(11/12 확인: 회색은 추천대로 아이콘 `#C3C8D0`, 라벨 `textMuted` 유지).
