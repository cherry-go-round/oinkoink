# S15P31A303-724 — 여러 벌 있는 컴포넌트를 하나로 합치기

## 1. 머리말

- 티켓: [S15P31A303-724](https://ssafy.atlassian.net/browse/S15P31A303-724)
- 브랜치: `refactor/S15P31A303-724-merge-duplicate-components` (`origin/develop` 379ba4fc 기준)
- 계획서: [S15P31A303-724-merge-duplicate-components.md](../../plan/frontend/S15P31A303-724-merge-duplicate-components.md)
- 한 줄 요약: 기능 폴더 네 곳에 있던 개발용 `MockScenarioSwitcher`를 `src/components` 하나로 합치고, 보이는 조건을 컴포넌트 안의 `__DEV__ && isMockApi`로 모았다. `ScheduleLegend`·`MockQuestionGroupSwitcher`는 합치지 않았다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/components/MockScenarioSwitcher.tsx` | 새 파일. 하나로 합친 개발용 시나리오 전환 칩 |
| `frontend/src/features/{auth,home,application,announcementDetail}/components/MockScenarioSwitcher.tsx` | 삭제(4개, 350줄) |
| `features/auth/screens/StartScreen.tsx`, `SignupScreen.tsx` | import 줄과 칩 JSX만 바꿈 |
| `features/home/screens/HomeScreen.tsx` | import 줄과 칩 JSX만 바꿈. `isMockApi &&` 감싸기와 그 주석을 뺌 |
| `features/application/screens/ApplicationListScreen.tsx` | import 줄과 칩 JSX만 바꿈. `isMockApi &&` 감싸기와 `isMockApi` import를 뺌 |
| `features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | import 줄과 칩 JSX, 칩 여백 스타일 한 항목(`mockScenarioSwitcher`) |
| `features/application/mocks.ts` | `mockApplicationScenarios` 값을 `{ label }` 꼴로 바꿔 다른 세 기능과 맞춤 |
| `features/home/components/ScheduleLegend.tsx`, `features/schedule/components/ScheduleLegend.tsx` | 따로 두는 이유를 주석으로 남김 |

## 3. 코드

### `MockScenarioSwitcher`

- props: `title`, `scenarios`, `activeScenario`, `onScenarioChange`, `style?`. 시나리오 키 타입은 제네릭 `K extends string`이라 쓰는 쪽의 시나리오 키 타입(`MockLoginScenarioKey` 등)이 그대로 `onScenarioChange`까지 이어진다.
- `scenarios`는 각 기능 `mocks.ts`의 시나리오 객체(`Record<K, { label: string }>`)를 그대로 받는다. 칩 순서는 객체 키 순서이고, 바뀌기 전과 같다. `src/components`는 `src/features`를 import할 수 없어(-721 lint) 시나리오는 쓰는 화면이 넘긴다.
- 신청 목록만 시나리오 값이 문자열이었다(`default: '기록 있음'`). 다른 셋과 같은 `{ label }` 꼴로 바꿨다. 이 객체는 칩에서만 쓴다.
- 보이는 조건은 `!__DEV__ || !isMockApi`이면 `null`. 홈·신청 목록은 컴포넌트가 `__DEV__`만 보고 화면이 `isMockApi &&`로 감쌌는데(-332·-206), 조건을 컴포넌트 한 곳으로 모으고 화면 쪽 감싸기를 뺐다. 배포 번들(`__DEV__ === false`)에서는 전처럼 그리지 않는다.
- 모양은 네 벌 중 세 벌(`auth`·`home`·`application`)이 같은 모양으로 맞췄다(11/12 사용자 결정: 개발용이라 디자인을 맞출 필요가 크지 않다). 그래서 공고 상세 칩은 글자 11→12, 칩 간격 4→8, 제목 색 `textMuted`→`textSecondary`로 조금 바뀐다. 신청 목록의 고른 칩 글자는 Medium→Bold다. 모두 mock 개발 번들에서만 보인다.
- 바깥 여백은 기본이 위 12(`alignSelf: 'stretch'` 포함, 시작 화면용)이고, 공고 상세는 `style`로 위 0·좌우 20을 넘겨 전과 같은 자리에 둔다.

### 지운 칩 없음

홈·신청 목록 칩의 「API를 연결하면 지운다」 주석은 옛 내용이었다. 실 API 모드에서는 -332·-206부터 이미 숨어 있고, mock 모드에서는 빈 화면·오류·중복신청 모음 확인에 아직 쓴다. 그래서 지우지 않고 합쳤다(11/12 사용자 결정).

### 합치지 않은 것

- `ScheduleLegend`(홈·일정 탭): 문구는 이미 같다. 차이는 표시 모양이다. 홈은 주간 달력 날짜 밑 **점**을 설명해 동그라미(`scheduleMineDot`·`sizes.scheduleLegendDot`)로, 일정 탭은 월 달력 **막대**를 설명해 네모(`scheduleMine`·`sizes.legendSwatchWidth/Height`)로 그리고, 여백도 놓인 자리에 맞췄다. 홈은 11/11 확정 시안(-669), 일정 탭은 11/12 다듬기 시안(-716)이다. -716 뒤 일정 탭 범례도 오른쪽으로 옮겨 자리는 비슷해졌지만, 월 달력은 여전히 막대(`scheduleMine`)라 네모 모양은 그대로다. 합치면 점·막대 분기와 여백 props가 생겨 줄 수는 비슷하고 읽기는 어려워진다. 이유를 두 파일 주석에도 적었다.
- `MockQuestionGroupSwitcher`(`additionalQuestions`): 고른 값이 없고, 누르면 질문 묶음 시트를 바로 연다. 목록도 `additionalQuestions`의 mock 함수로 만든다. 역할이 달라 그대로 두었다. 보이는 조건은 이미 `__DEV__ && isMockApi`다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `grep -rn "function MockScenarioSwitcher" frontend/src` | `src/components/MockScenarioSwitcher.tsx` 1줄 |
| `npm run lint -- --no-cache` | 통과(exit 0, 경고·오류 없음) |
| `npm run typecheck` | 통과 |
| `npm run format:check` | 통과 |
| `npm test` | 74개 묶음, 893개 통과(379ba4fc 기준). rebase 뒤(eae982df 기준) 76개 묶음, 896개 통과 |
| mock 모드 웹(`.env` 없음 → `isMockApi` true, `npx expo start --web --port 8090`) 시작 화면 | 「개발용 · 카카오 로그인 결과」 칩 3개. 「신규 회원」을 누르면 고른 칩이 바뀌고, 카카오 로그인을 누르면 가입 화면으로 간다 |
| 같은 서버, 가입 화면(`/signup` 직접 진입) | 같은 칩이 약관 아래에 보인다 |
| 같은 서버, 홈(기존 회원 mock 로그인 뒤) | 「개발용 · 목 시나리오」 칩 5개. 「신청 없음」을 누르면 내 공고가 「진행 중인 신청이 없어요.」로 바뀌고 고른 칩 바탕색이 바뀐다 |
| 같은 서버, 신청 목록 | 「기록 없음」→ 기록 카드가 사라짐, 「불러오기 실패」→ 오류 화면, 「기록 있음」→ 기록 카드가 돌아옴 |
| 같은 서버, 공고 상세(`/announcements/notice-1`) | 「개발용 · 판정 상태」 칩 18개. 「소득 초과」→ 「신청 불가」, 「추가 질문 전체」→ 「개발용 · 질문 묶음」 칩이 함께 뜬다. 칩 상자 여백은 위 0·좌우 20px |
| 실 API 모드 웹(`EXPO_PUBLIC_USE_MOCK=false`, 포트 8091) 시작·가입 화면 | 칩이 보이지 않는다 |

- 생략·실행 불가 항목과 이유:
  - 실 API 모드의 홈·신청 목록·공고 상세는 띄워 보지 않았다. 로그인 가드 뒤라 실서버 계정이 필요하다. 컴포넌트 조건 `!__DEV__ || !isMockApi`로 확인했다.
  - 배포 빌드는 따로 만들지 않았다. `__DEV__` 조건이 그대로임을 코드로 확인했다.
  - 홈 칩의 일부 클릭은 화면 위에 뜬 「확인할 것」 팝업 때문에 브라우저 클릭 대신 페이지 스크립트의 `click()`으로 눌렀다.
- 최신 기준 브랜치 반영 여부: 화면 확인은 379ba4fc 기준이다. 그 뒤 `origin/develop` eae982df(-710·-545·-716 머지)로 rebase했다. -716이 `schedule/components/ScheduleLegend.tsx`의 같은 주석을 고쳐 충돌했고, -716의 주석·스타일을 그대로 두고 따로 두는 이유 세 줄만 덧붙여 풀었다. rebase 뒤 lint `--no-cache`·typecheck·format:check·test를 다시 돌려 모두 통과했다. 화면 확인은 다시 하지 않았다(칩 코드는 rebase로 바뀌지 않았다).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - `src/components/README.md`에 새 컴포넌트 소개를 넣지 않았다. -719가 같은 파일을 고치는 중이라 머지 뒤 필요하면 따로 맞춘다.
  - 큰 화면 세 개(`HomeScreen`·`AnnouncementDetailScreen`·`ApplicationListScreen`)의 import 줄과 칩 부분을 고쳤다. 뒤 묶음 -720·-723·-727이 같은 파일을 고치므로 먼저 머지되는 쪽 뒤에 rebase가 필요할 수 있다(칩 부분 몇 줄이라 충돌은 작다).
- 전달 상태: 커밋·push 완료, MR은 사용자가 만든다. 머지 전.
