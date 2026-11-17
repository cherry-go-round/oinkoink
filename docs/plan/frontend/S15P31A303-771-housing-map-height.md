# S15P31A303-771 — 주택 탭 지도를 줄여 아래 카드와 한 화면에 보이게 하기

## 티켓·완료 기준

- 티켓: [S15P31A303-771](https://ssafy.atlassian.net/browse/S15P31A303-771)
- 브랜치: `feat/S15P31A303-771-housing-map-height`
- 디자인: [Figma 주택 탭 확정 섹션](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2271-19668) 지도 화면 두 장, [지도 크기 시안 A](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=2280-20051)
- 완료 기준:
  - [ ] 지도 높이 400 → 240. 지도 아래 고른 주택 카드 한 장은 그대로(핀을 누르면 카드가 바뀜)
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면에서 지도와 카드가 한 화면에 보이는지 확인

## 왜 필요한가

-766 지도 화면은 지도가 400이라 폰 한 화면(위 고정 150 + 아래 버튼 76을 빼면 약 586, 머리·세그먼트를 빼면 약 440)에서 지도만 보이고 카드가 화면 밖으로 밀린다. 지도를 240으로 줄이면 아래 카드까지 한 화면에 들어온다.

처음엔 B안(지도 220 + 옆으로 넘기는 카드)으로 계획하고 만들어 봤지만, 옆 카드가 걸쳐 보이고 카드 높이가 제각각인 것이 별로라 A안으로 바꿨다(11/13 사용자 결정).

## 할 일 — 파일 단위

- `frontend/src/theme/spacing.ts`: `housingMapHeight` 400 → 240.

## 검증 — 단계 → 확인 방법

- 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` (frontend)
- 화면 → 웹 목 화면 주택 탭 → 지도에서 「모집 주택」·세그먼트·지도·고른 카드가 한 화면에 보이는지 확인

## 하지 않을 것

- 옆으로 넘기는 카드(B안) — 만들어 보고 뺐다
- 목록 화면, 카드·핀 모양, 주택 상세 지도, 찜 0·1개 월드컵 띠(-769)

## 열린 질문

- 없음
