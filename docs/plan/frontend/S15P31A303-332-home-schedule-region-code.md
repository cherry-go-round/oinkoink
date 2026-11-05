# S15P31A303-332 — 홈 공고 일정(A21) 지역 코드 전환

## 티켓·완료 기준

- 티켓: [S15P31A303-332](https://ssafy.atlassian.net/browse/S15P31A303-332) (진행 중, 후속 수정)
- 브랜치: `fix/S15P31A303-332-home-schedule-region-code`
- 완료 기준(이번 범위):
  - [ ] A21 요청이 관심 지역을 5자리 지역 코드로 보낸다(A20과 같음). 전국이면 보내지 않는다
  - [ ] 실서버 홈 「공고 일정」이 오류·준비 중이 아니라 실제 일정 달력으로 보인다(일정이 없으면 점 없는 달력)
  - [ ] mock 모드 달력은 지금과 같다

## 왜 필요한가

11/04 develop에 -374(홈 공고 일정 API)가 머지·배포됐다. 명세 A21의 `region`이 지역 이름에서 **5자리 법정동 코드**로 바뀌었다. 이름·ALL·빈 값·미등록 코드는 400이다.

FE는 332(MR !143)에서 「코드 전환 전까지 이름」이라는 이전 명세대로 이름을 보낸다. 그래서 지금 실서버 홈 달력은 400을 받아 「준비 중」 대신 처리 실패 화면이 될 수 있다. A20과 같은 코드표로 보내면 달력이 처음으로 실데이터로 나온다.

## 할 일 — 파일 단위

- `frontend/src/features/home/screens/HomeScreen.tsx`: A21 요청에 `toRegionCodes(interestRegions)`를 넘긴다. 요청 key도 코드로 만든다.
- `frontend/src/features/home/api.ts`: `listHomeSchedules`의 인자 이름·설명을 지역 코드로 바꾼다.
- `frontend/src/features/home/regionCode.ts`: 더 쓰지 않는 `toRegionNames`와 관련 설명을 지운다.
- 결과 문서: `docs/result/frontend/S15P31A303-332-home-schedule-region-code.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npx expo lint --no-cache`, `npm run format:check`, `npm test`
- 실서버 에뮬레이터(로그인) → 서울·경기 / 전국에서 홈 「공고 일정」 달력과 점, 날짜를 누르면 보이는 일정 줄이 공고 일정(A16)과 같은지
- mock 모드 → 10월 마지막 주 달력과 다음 주 넘기기가 지금과 같은지

## 하지 않을 것

- 내 공고(A22): -375가 아직 해야 할 일이라 「준비 중」을 그대로 둔다.
- 관심 지역 기기 저장·284개 지역 목록: -354 범위다. 임시 코드표는 그대로 둔다.
- 「내 신청 일정」(`isMyApplication`) 표시 구분: 화면 디자인에 없다.

## 열린 질문

- 없음.
