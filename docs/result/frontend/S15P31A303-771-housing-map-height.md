# S15P31A303-771 — 주택 탭 지도를 줄여 아래 카드와 한 화면에 보이게 하기

## 1. 머리말

- 티켓: [S15P31A303-771](https://ssafy.atlassian.net/browse/S15P31A303-771)
- 브랜치: `feat/S15P31A303-771-housing-map-height`
- 계획서: [S15P31A303-771-housing-map-height.md](../../plan/frontend/S15P31A303-771-housing-map-height.md)
- 디자인: [Figma 주택 탭 확정 섹션](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2271-19668) 지도 화면 두 장, [지도 크기 시안 A](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2280-20051)
- 한 줄 요약: 주택 탭 지도 화면의 지도 높이를 400 → 240으로 줄여, 지도 아래 고른 주택 카드까지 폰 한 화면에 보이게 했다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `frontend/src/theme/spacing.ts` | `housingMapHeight` 400 → 240 |

## 3. 코드

- 지도 칸 높이는 `HousingPinMap`(앱 WebView·웹 iframe)이 `sizes.housingMapHeight` 하나로 쓴다. 이 값만 바꿨고, 지도 HTML은 처음에 핀 전부가 보이게 맞추므로 높이가 줄어도 핀이 잘리지 않는다.
- 폰 한 화면(812)에서 위 고정(상단바 56 + 탭 48 + 신청 유형 줄 46)과 아래 버튼 76을 빼면 내용은 약 586, 「모집 주택」·세그먼트를 빼면 약 440이다. 지도 240 + 사이 20 + 카드 약 150이 들어간다.
- 처음엔 B안(지도 220 + 옆으로 넘기는 카드)으로 만들어 봤다. 옆 카드가 걸쳐 보이고 카드 높이가 제각각인 것이 별로라는 피드백에 A안으로 바꿨고, B안 코드는 커밋하지 않고 지웠다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run format:check` (frontend) | 통과 |
| `npm run lint` | 통과 |
| `npm run typecheck` | 통과 |
| `npx jest` (전체) | 95개 묶음, 1028개 모두 통과 |
| 웹 목 화면(8086) — 주택 탭 → 지도 | 지도 칸 높이 240. 「모집 주택 3」 → 세그먼트 → 지도 → 고른 주택 카드가 이어서 보임 |

- 생략·실행 불가 항목과 이유: 안드로이드 실기기에서 812 높이 한 화면을 직접 보지는 않았다(웹 목 창은 폭·높이가 폰과 다르다).
- 최신 기준 브랜치 반영 여부: `origin/develop`(cae1d20b)에서 땄고, 검사를 마친 뒤 다시 확인했을 때 develop에 새 커밋이 없었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 주택이 멀리 떨어진 공고는 지도가 작아져 핀이 더 가깝게 모여 보일 수 있다(손가락으로 확대 가능).
- 전달 상태: 미커밋·미push·미머지. 커밋·push·MR은 각각 허락을 받고 진행한다.
