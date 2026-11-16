# S15P31A303-832 — 공고 상세 일정 탭 신청 방법을 바꿨다 돌아오면 진행 중 점이 네모로 깨지는 문제 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-832](https://ssafy.atlassian.net/browse/S15P31A303-832)
- 브랜치: `fix/S15P31A303-832-schedule-marker-shape`
- 완료 기준:
  - [ ] 신청 방법 탭이 있는 공고에서 인터넷 → 현장방문 → 인터넷을 여러 번 오가도 진행 중 후광이 동그랗다(안드로이드 폰 확인)
  - [ ] 지남·예정 점 모양과 연결선은 그대로다
  - [ ] FE 로컬 검사(lint·format:check·typecheck·test)를 통과한다

## 왜 필요한가

안드로이드 폰에서 신청 방법 탭(인터넷·현장방문)이 있는 공고의 일정 탭을 오가면 「진행 중」 단계의 바깥 연한 후광(20)이 네모로 바뀐다. 안쪽 남색 점(10)은 동그랗다. 11/18 시연 화면에 보인다.

원인은 React Native 새 아키텍처(Fabric)의 뷰 납작하게 하기(view flattening)다. 「예정」 단계 점 자리(`styles.marker`)는 `borderRadius`만 있고 바탕색이 없어 실제 안드로이드 뷰를 만들지 않는다(`ViewShadowNode.cpp`의 `formsView` 판정). 탭을 바꾸면 같은 `key`의 줄이 진행 중 → 예정 → 진행 중으로 바뀌고, 이때 후광 뷰가 납작해졌다가 다시 만들어지며 둥근 모서리가 빠진다. 웹은 납작 처리를 하지 않아 재현되지 않는다.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/components/schedule/ScheduleTimeline.tsx`: `StepMarker`의 바깥 점 자리 View(지남·진행 중·예정 세 갈래)에 `collapsable={false}`를 준다. 점 자리가 항상 실제 뷰로 남아, 상태가 바뀌어도 바탕색만 바뀌고 둥근 모서리는 유지된다. 이유를 짧은 주석으로 남긴다.

## 검증 — 단계 → 확인 방법

- FE 로컬 검사 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` 통과
- 웹 목 화면(`EXPO_PUBLIC_USE_MOCK=true`, 다른 세션과 겹치지 않는 포트) → 일정 탭 점 세 상태 모양이 전과 같은지 확인
- 안드로이드 폰(사용자 확인) → 신청 방법 탭이 있는 공고에서 인터넷 ↔ 현장방문을 여러 번 오가며 진행 중 후광이 동그란지 확인. 폰 연결 중이라 `--android` 미리 보기는 쓰지 않고, 사용자가 쓰는 방식(Expo Go 등)으로 확인을 요청한다.

## 하지 않을 것

- 진행 중 표시 모양·색·크기 변경, 펄스 등 애니메이션 추가(확정 시안 그대로, Figma `2265:9155` 주석)
- 앱의 다른 `radius.full` 사용처 일괄 점검·수정(같은 증상이 보이면 별도 티켓)
- 줄 `key` 구조 변경

## 열린 질문

- 없음
