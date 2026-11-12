# S15P31A303-724 — 여러 벌 있는 컴포넌트를 하나로 합치기

## 티켓·완료 기준

- 티켓: [S15P31A303-724](https://ssafy.atlassian.net/browse/S15P31A303-724)
- 브랜치: `refactor/S15P31A303-724-merge-duplicate-components` (`origin/develop` 379ba4fc 기준)
- 완료 기준:
  - [ ] `MockScenarioSwitcher`가 `src/components` 한 곳에만 있고, 시나리오 목록·제목·고른 값을 props로 받는다.
  - [ ] 실 API 연결이 끝나 더 쓰지 않는 mock 전환 칩은 지운다(아래 결정 1: 지울 칩 없음).
  - [ ] mock 전환 칩은 모두 `__DEV__ && isMockApi`일 때만 보인다.
  - [ ] `ScheduleLegend`는 합칠지 판단하고, 합치지 않으면 이유를 남긴다.
  - [ ] 배포 빌드 화면이 바뀌지 않는다. `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`가 통과한다.

## 왜 필요한가

패키지 구조를 외부에 보여 줄 예정(S15P31A303-588)인데, 문구와 시나리오 타입만 다른 `MockScenarioSwitcher`가 기능 폴더 네 곳(`auth`·`home`·`application`·`announcementDetail`)에 86~90줄씩 있다. 보이는 조건도 컴포넌트마다 달라 읽는 사람이 헷갈린다.

## 확인한 사실 (379ba4fc)

- `home`·`application`의 칩 컴포넌트는 안에서 `__DEV__`만 검사하지만, 쓰는 화면이 `{isMockApi && <MockScenarioSwitcher … />}`로 감싸 있다(`HomeScreen.tsx:415`, `ApplicationListScreen.tsx:175`). 홈은 S15P31A303-332(5ffd007d 「실서버 모드 개발용 칩 숨김」), 신청 목록은 S15P31A303-206(9acb4f2b)부터 그렇다.
  - 그래서 지금 실 API 모드(`EXPO_PUBLIC_USE_MOCK=false`) 개발 빌드에서는 두 칩이 그려지지 않고, 누를 수도 없다. 홈의 목 응답 분기(`isLocalScenario = isMockApi && …`)도 실 API 모드에서는 꺼져 있다.
  - 실 API 모드를 화면으로 띄워 보지는 않았다. 로그인 가드 뒤라 실서버 계정 로그인이 필요해서다. 근거는 위 코드다.
- mock 모드에서는 두 칩을 아직 쓴다. 홈은 내 공고 5가지(단지형·물색형·직접 입력·계약 완료·신청 없음), 신청 목록은 4가지(기록 있음·기록 없음·불러오기 실패·중복신청 모음)로 빈 화면·오류·중복신청 화면을 확인한다. 「API를 연결하면 지운다」는 주석만 옛 내용이다.
- 네 벌의 모양: `auth`·`home`·`application`은 같다(글자 12, 칩 간격 8, 위 여백 12. `application`만 고른 칩 글자가 Medium). `announcementDetail`은 작게(글자 11, 칩 간격 4, 제목 `textMuted`) 했고 위 여백 대신 좌우 여백 20을 둔다.
- `MockQuestionGroupSwitcher`(`additionalQuestions`)는 고른 값이 없고, 누르면 질문 묶음 시트를 연다. 목록도 `additionalQuestions`의 mock 함수에서 직접 만든다. 보이는 조건은 이미 `__DEV__ && isMockApi`다.
- `ScheduleLegend` 두 벌은 문구가 이제 같다(「내 신청」·「관심 지역 공고」). 차이는 표시 모양이다. 홈은 주간 달력 날짜 밑 **점**과 같은 동그라미(`scheduleMineDot`, `sizes.scheduleLegendDot`), 일정 탭은 월 달력 **막대**와 같은 네모(`scheduleMine`, `sizes.legendSwatchWidth/Height`)이고, 둘 다 11/11 확정 시안(-669 홈, -670 일정 탭 C5안)을 따른다. 여백도 놓인 자리에 맞춰 다르다.

## 결정 (확인 요청)

1. **`home`·`application` 칩은 지우지 않고 합친다.** 실 API 모드에서는 이미 안 보이고, mock 모드에서는 빈 화면·오류 확인에 아직 쓴다. 지울 칩은 없다. 「API를 연결하면 지운다」 주석은 없앤다.
2. **보이는 조건을 합친 컴포넌트 안의 `__DEV__ && isMockApi` 한 곳으로 맞춘다.** 그러면 홈·신청 목록 화면의 `isMockApi &&` 감싸기는 겹치므로 뺀다. 배포 빌드(`__DEV__ === false`)에서는 지금처럼 안 보인다.
3. **`ScheduleLegend`는 합치지 않는다.** 두 범례는 각자 옆 달력의 표시(점·막대)를 설명하는 것이라 모양이 다른 것이 시안 차이다. 합치면 `marker: 'dot' | 'bar'` 분기와 여백 props가 생겨 줄 수만 비슷하고 읽기는 어려워진다. 이유는 결과 문서와 두 파일의 주석에 남긴다.
4. **칩 모양은 세 벌이 같은 `auth`·`home` 모양으로 맞춘다.** 공고 상세 칩은 글자가 11→12로 조금 커진다(개발용 mock 화면에서만 보임). 바깥 여백은 `style` prop으로 쓰는 쪽이 정한다(기본은 위 여백 12, 공고 상세는 위 여백 0·좌우 20을 넘긴다).
5. **`MockQuestionGroupSwitcher`는 합치지 않는다.** 고른 값이 없는 「바로 열기」 칩이고 목록을 `additionalQuestions` 안에서 만든다. 합치면 고른 값 없는 경우를 따로 다뤄야 한다. 지금 그대로 둔다.

## 할 일 — 파일 단위

- `frontend/src/components/MockScenarioSwitcher.tsx`(새 파일): 하나로 합친 칩. props는 `title`, `scenarios: Readonly<Record<K, { label: string }>>`, `activeScenario: K`, `onScenarioChange(scenario: K)`, `style?`. `K extends string` 제네릭이다. `@/api/config`의 `isMockApi`만 가져오고 `src/features`는 import하지 않는다. `!__DEV__ || !isMockApi`면 `null`.
- 지울 파일: `features/{auth,home,application,announcementDetail}/components/MockScenarioSwitcher.tsx` 4개.
- 쓰는 화면 5곳: import 줄과 칩을 쓰는 JSX만 고친다(`title`·`scenarios` 넘기기). 다른 본문은 건드리지 않는다.
  - `features/auth/screens/StartScreen.tsx`, `SignupScreen.tsx`: 제목 「개발용 · 카카오 로그인 결과」, `mockLoginScenarios`.
  - `features/home/screens/HomeScreen.tsx`: 제목 「개발용 · 목 시나리오」, `mockScenarios`. `isMockApi &&` 감싸기와 그 위 주석을 뺀다(`isMockApi` import는 다른 곳에서 써서 남는다).
  - `features/application/screens/ApplicationListScreen.tsx`: 제목 「개발용 · 목 시나리오」, `mockApplicationScenarios`. `isMockApi &&` 감싸기를 뺀다(`isMockApi`를 다른 곳에서 안 쓰면 import도 뺀다).
  - `features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 제목 「개발용 · 판정 상태」, `mockAnalysisScenarios`, `style`. 공고 상세의 칩 여백 스타일 한 줄(`StyleSheet`에 항목 하나)만 더한다.
- `features/application/mocks.ts`: `mockApplicationScenarios`의 값을 `'기록 있음'` → `{ label: '기록 있음' }` 꼴로 바꿔 다른 세 기능과 맞춘다(이 객체는 칩에서만 쓴다).
- `features/auth/mocks.ts`: 「로그인·가입 화면의 MockScenarioSwitcher로 고른다」 주석은 그대로 맞으므로 두거나 위치만 고친다.
- `features/home/components/ScheduleLegend.tsx`, `features/schedule/components/ScheduleLegend.tsx`: 합치지 않는 이유를 주석 한 줄씩(옆 달력의 점·막대에 맞춘 모양).
- `docs/result/frontend/S15P31A303-724-merge-duplicate-components.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 정의가 한 곳 → `grep -rn "function MockScenarioSwitcher" frontend/src` 결과가 1줄.
- 경계·순환 → `npm run lint -- --no-cache` 통과.
- 나머지 검사 → `npm run typecheck`, `npm run format:check`, `npm test`.
- mock 모드 동작 → `EXPO_PUBLIC_USE_MOCK=true`로 로컬 웹(`npm run web`)을 띄워 시작 화면·가입 약관·홈·신청 목록·공고 상세에서 칩이 보이고, 눌렀을 때 고른 칩 색이 바뀌며 화면 내용(로그인 결과·내 공고·목록·판정 상태)이 바뀌는지 본다.
- 실 API 모드 숨김 → 컴포넌트 조건 `!__DEV__ || !isMockApi`를 코드로 확인한다. 실 API 모드 웹에서 로그인 전 화면(시작·약관)에 칩이 없는지는 띄워서 본다. 로그인 뒤 화면은 실서버 계정이 필요해 보지 않는다.
- 배포 빌드 → `__DEV__` 조건이 그대로임을 코드로 확인한다. 배포 빌드를 따로 만들지는 않는다.

## 하지 않을 것

- `ScheduleLegend`·`MockQuestionGroupSwitcher` 합치기(위 결정 3·5).
- 기능 폴더·식별자 이름 바꾸기(S15P31A303-730), mock 구조 정리(S15P31A303-728).
- 큰 화면(`HomeScreen`·`AnnouncementDetailScreen`·`ApplicationListScreen`)의 칩 밖 본문 수정(-720·-723·-727).
- `src/components/README.md` 수정. -719가 같은 파일을 고치는 중이라, 새 컴포넌트 소개가 필요하면 머지 뒤 따로 맞춘다.

## 열린 질문

- 위 결정 1~5에 동의하는지. 특히 3(`ScheduleLegend` 합치지 않음)과 4(공고 상세 칩 글자 크기를 다른 셋에 맞춤).
