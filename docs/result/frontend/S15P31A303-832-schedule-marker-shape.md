# S15P31A303-832 — 공고 상세 일정 탭 신청 방법을 바꿨다 돌아오면 진행 중 점이 네모로 깨지는 문제 고치기

## 1. 머리말

- 티켓: [S15P31A303-832](https://ssafy.atlassian.net/browse/S15P31A303-832)
- 브랜치: `fix/S15P31A303-832-schedule-marker-shape`
- 계획서: [S15P31A303-832-schedule-marker-shape.md](../../plan/frontend/S15P31A303-832-schedule-marker-shape.md)
- 한 줄 요약: 일정 타임라인의 단계 점 자리를 늘 실제 뷰로 남겨(`collapsable={false}`), 신청 방법 탭을 오가도 진행 중 후광이 네모로 깨지지 않게 했다.

## 2. 구조

- `frontend/src/features/noticeDetail/components/schedule/ScheduleTimeline.tsx`: `StepMarker`의 바깥 점 자리 View 세 갈래(지남·진행 중·예정)에 `collapsable={false}`를 넣고, 이유를 컴포넌트 주석에 적었다.
- Figma 「05-3 일정」 확정 시안 진행 중 점 후광(`2265:9155`)에 Interaction 주석을 달았다(움직임 없음, 탭을 바꾸거나 다른 화면에 다녀와도 동그라미 유지). 시안 모양은 바꾸지 않았다.

## 3. 코드

증상: 안드로이드 폰에서 신청 방법 탭(인터넷·현장방문)이 있는 공고의 일정 탭을 인터넷 → 현장방문 → 인터넷으로 오가면, 「진행 중」 단계의 바깥 연한 후광(20)이 네모가 된다. 안쪽 남색 점(10)은 동그랗다.

원인: React Native 새 아키텍처(Fabric)는 바탕색·테두리·투명도 같은 그리기 속성이 없는 View를 레이아웃 전용으로 보고 실제 안드로이드 뷰를 만들지 않는다(view flattening, `ViewShadowNode.cpp`의 `formsView` 판정). 「예정」 점 자리(`styles.marker`)는 `borderRadius`만 있고 바탕색이 없어 여기에 해당한다. 탭을 바꾸면 같은 `key`의 줄이 진행 중 → 예정 → 진행 중으로 바뀌면서 후광 뷰가 없어졌다가 다시 만들어지고, 이때 둥근 모서리가 빠진다. 안쪽 점은 늘 바탕색이 있어 납작해지지 않으므로 깨지지 않는다.

수정: 점 자리 View에 `collapsable={false}`를 줘 상태와 상관없이 실제 뷰를 유지한다. 상태가 바뀌어도 같은 뷰에 바탕색만 바뀌므로 이미 적용된 둥근 모서리가 남는다. 줄 `key`를 바꾸거나 상태별로 다시 만들게 하는 방법보다 원인(납작 처리) 자체를 막는 쪽이 범위가 작고 확실해 이 방법을 택했다. 세 갈래 모두에 넣은 것은 지남 ↔ 진행 중 ↔ 예정 어느 방향으로 바뀌어도 같은 뷰를 쓰게 하기 위해서다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (frontend) | 성공(exit 0) |
| `npm run format:check` (frontend) | 성공. All matched files use Prettier code style |
| `npm run typecheck` (frontend) | 성공(exit 0) |
| `npm test` (frontend) | 성공. 108개 묶음, 1195개 테스트 통과 |
| 웹 목 화면(`EXPO_PUBLIC_USE_MOCK=true`, 포트 8093) 신청 방법이 갈린 목 공고(`lh-wonjong-national-waitlist`) | 일정 탭 인터넷 ↔ 현장·방문을 오가도 점 모양·연결선이 전과 같음 |

- 생략·실행 불가 항목과 이유: 안드로이드 폰에서 실제 증상이 사라졌는지는 아직 확인하지 못했다. 웹은 뷰 납작 처리를 하지 않아 원래 버그가 재현되지 않고, 목 공고는 오늘(10/28 기준)이 모든 단계보다 앞이라 진행 중 상태 전환을 볼 수 없다. 폰이 USB로 연결돼 있어 `--android` 미리 보기는 쓰지 않았다.
- 최신 기준 브랜치 반영 여부: 브랜치를 `origin/develop`(`8d931b7e`)에서 만들었고 그 위에서 검사했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「인터넷 → 현장방문 → 인터넷을 여러 번 오가도 진행 중 후광이 동그랗다(안드로이드 폰 확인)」는 사용자 폰 확인 전이다.
- 남은 작업·위험: 앱의 다른 곳에도 바탕색 없이 `borderRadius`만 있다가 상태에 따라 바탕색이 생기는 View가 있으면 같은 증상이 날 수 있다. 이번 범위에서는 점검하지 않았다.
- 전달 상태: 로컬 커밋 2개(코드 `fix`, 문서 `docs`). 미push·MR 없음.
