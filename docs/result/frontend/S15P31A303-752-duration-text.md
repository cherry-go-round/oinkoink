# S15P31A303-752 — [FE][NTC] 출퇴근 시간을 60분부터 「1시간 44분」, 24시간부터 「1일」로 보이기

## 1. 머리말

- 티켓: [S15P31A303-752](https://ssafy.atlassian.net/browse/S15P31A303-752)
- 브랜치: `feat/S15P31A303-752-duration-text`
- 계획서: 없음. 시간 글자 함수 하나와 쓰는 곳 네 군데를 바꾸는 작은 작업이라 생략(사용자와 규칙을 대화로 정함, 11/13).
- 한 줄 요약: 걸리는 시간을 59분까지 「27분」, 60분부터 「1시간 44분」, 24시간부터 「1일 2시간 5분」으로 보인다.

## 2. 구조

- `features/commute/commuteDisplay.ts`: 새 `formatDuration(totalMinutes)`. `getRouteTitle`·`getRouteSummary`(도보)가 쓴다.
- `features/commute/components/CommuteRouteCard.tsx`: 구간 막대의 구간별 시간.
- `features/houseLike/screens/WorldCupScreen.tsx`: 이상형 월드컵 카드 「직장까지 대중교통 ○」.
- `features/commute/commuteDisplay.test.ts`: `formatDuration` 테스트와 제목·도보 줄 예시 추가.
- `features/commute/mocks.ts`: 화면 확인용 장소 「먼 회사 세종청사」(이름이 「먼 」으로 시작하면 첫 지하철 구간만 59분 늘린 104분 경로).

## 3. 코드

- 0인 단위는 뺀다: 60분 「1시간」, 120분 「2시간」, 1440분 「1일」, 1620분 「1일 3시간」, 1445분 「1일 5분」. 0분이면 「0분」.
- 분 값은 반올림하고 음수는 0으로 본다(서버 값이 정수라 실제로는 그대로).
- 구간 막대는 칸 너비가 좁아 기존처럼 한 줄(`numberOfLines={1}`)로 자른다. 3분 미만 구간은 지금처럼 글자를 숨긴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 깨끗한 worktree(HEAD + 이 변경)에서 `npm ci` | 성공 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` (frontend 전체) | 성공 |
| `npm run typecheck` | 성공(exit 0) |
| `npx expo export --platform android` | 성공 |
| `npm test -- --ci` | 91개 묶음 · 996개 테스트 통과(`formatDuration` 0·27·59·60·104·120·1440·1445·1565·1620분, 제목 104분, 도보 75분) |
| 웹 mock 375×812 공고 상세 「주택」 탭 출퇴근 시간 | 「먼 회사 세종청사」를 직장으로 추가 → 「직장까지 1시간 44분 걸려요」, 구간 막대 「1시간 12분」, 45분 경로는 「45분」 그대로 |

- 생략·실행 불가 항목과 이유: 이상형 월드컵 카드는 같은 함수를 쓰는 한 줄이라 단위 테스트로 갈음했다(웹 mock 월드컵 경로 확인은 하지 않음). 폰 확인은 다음 빌드에서.
- 최신 기준 브랜치 반영 여부: `origin/develop` 552587a1(-750 머지)에서 분리.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 없음.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 확인받는다.
