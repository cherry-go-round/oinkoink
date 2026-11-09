# S15P31A303-616 — 공고 상세 공고 정보 탭을 누르면 다른 위치로 이동하는 문제 수정

## 티켓·완료 기준

- 티켓: [S15P31A303-616](https://ssafy.atlassian.net/browse/S15P31A303-616)
- 브랜치: `fix/S15P31A303-616-section-tab-scroll`
- 완료 기준:
  - [ ] 앞 영역이 늦게 로드되거나 신청 유형을 바꿔 길이가 바뀐 뒤에도 각 탭을 누르면 해당 영역 시작으로 이동한다(웹)
  - [ ] 스크롤 위치에 따른 탭 선택 표시도 바뀐 위치 기준으로 맞는다
  - [ ] 기존 동작(마지막 영역이 짧을 때 누른 탭 유지, 안드로이드 관성 처리)이 유지된다

## 왜 필요한가

공고 상세는 네 영역(내 분석·주택·일정·서류·공고 정보)의 시작 위치를 각 영역 `onLayout`의 `y`로 저장하고, 탭을 누르면 그 위치로 스크롤한다. react-native-web의 `onLayout`은 `ResizeObserver` 기반이라 **요소 자신의 크기가 바뀔 때만** 불린다. 그래서 앞 영역이 늦게 로드되거나 유형 변경으로 길이가 바뀌어 뒤 영역이 위치만 밀리면, 뒤 영역의 저장된 위치는 처음 잰 값으로 남는다.

- QA 공고 17(제주 원문 복제): 앞 영역이 나중에 길어져 옛 값이 작음 → 「전체 일정」 근처에서 멈춤.
- mock 재현: 유형을 바꿔 앞 영역이 짧아짐 → 옛 값이 커서 공고 정보 제목을 지나 맨 아래로 감(제목 실제 위치 2584, 이동 위치 2881).

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/sectionScroll.ts`: 영역 **높이**와 영역 사이 간격으로 시작 위치를 계산하는 순수 함수 `getSectionTops(heights, gap)`를 추가한다. 앞 영역 높이를 모두 잰 영역만 위치를 돌려준다. 높이는 크기 변화라 웹·앱 모두 `onLayout`이 불린다.
- `frontend/src/features/announcementDetail/sectionScroll.test.ts`: 위 함수 테스트(누적 계산, 앞 영역 미측정 시 제외, 앞 영역 높이 변화 반영).
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: `handleSectionLayout`이 `y` 대신 `height`를 저장하고, `sectionTops`는 `getSectionTops`로 계산한다. 간격은 `sectionDivider`의 높이 + 위아래 여백(8 + 32×2)을 상수로 두어 스타일과 같은 값을 쓴다. 탭 이동·보이는 영역 계산 코드는 그대로 둔다.

## 검증 — 단계 → 확인 방법

- `frontend`에서 `npm test`(sectionScroll), 타입 검사·lint → package.json에 정의된 스크립트로 실행해 통과 확인.
- 웹 mock(375px·800px): 첫 진입 후 각 탭 누르기 / 유형 변경 후 각 탭 누르기 → 영역 제목이 고정 탭(+유형 바) 바로 아래에 오는지 DOM 위치로 확인. 스크롤하며 탭 선택 표시 확인.
- 실서버 QA 공고 17 → 접속 가능하면 웹에서 같은 확인, 불가하면 결과 문서에 미확인으로 남긴다.
- 안드로이드 실기기 → 이번 범위에서 실행하지 못하면 결과 문서에 미확인으로 남긴다(앱은 원래 `onLayout`이 위치 변화에도 불려 같은 결과가 나와야 함).

## 하지 않을 것

- 탭 이동 방식(누른 탭 유지, 관성 멈춤 후 이동) 변경
- 마지막 영역이 짧아 맨 위까지 못 올라오는 경우의 여백 추가
- `-480` 브랜치의 미커밋 변경 손대기(작업은 별도 worktree에서)

## 열린 질문

- 없음
