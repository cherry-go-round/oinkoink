# S15P31A303-750 — [FE][NTC] 금액이 공고에 없는 주택형은 「공고문에서 보기」와 보증금 전환 칸 빼기

## 티켓·완료 기준

- 티켓: [S15P31A303-750](https://ssafy.atlassian.net/browse/S15P31A303-750)
- 브랜치: `feat/S15P31A303-750-not-stated-amount` (`origin/develop` ed89fc92에서 분리)
- 완료 기준(Jira):
  - [ ] 값 상태가 공고 미기재(NOT_STATED)인 주택형은 「공고문에서 보기」를 숨긴다
  - [ ] 같은 경우 보증금 전환 칸(제목·막대·안내)을 통째로 숨긴다
  - [ ] 남는 것: 호수 · 보증금/월 임대료 「공고 미기재」 · 안내 한 줄
  - [ ] 다른 값 상태(추후 개별 안내·확인 중 등)는 지금 그대로인지 확인하고 테스트에 남긴다
  - [ ] 웹 mock 다산역 44B에서 확인

크기: 작음~보통. 금액 상자 컴포넌트 하나의 분기와 컴포넌트 테스트.

## 왜 필요한가

- 웹 mock 다산역 44B(지금 develop): 「공고 미기재」가 금액 두 칸 + 안내 「공고문에 금액이 없어요. 공급기관에 확인해 주세요.」 + 전환 안내 「공고 미기재 · 공급기관에 확인해 주세요.」로 거듭 나오고, 바로 아래 「공고문에서 보기 ›」가 있어 「공고문에 없다」와 앞뒤가 맞지 않는다.
- 기본 금액이 없으면 보증금 전환 막대(빈 회색 막대)도 보여 줄 것이 없다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/components/housing/RentAmountBox.tsx`
  - `row.valueStatus === 'NOT_STATED'`이면 구분선 · 보증금 전환 칸(제목·막대·안내) · 「공고문에서 보기」를 그리지 않는다. 남는 것은 호수 줄 · 보증금 | 월 임대료(「공고 미기재」) · 안내 줄(`listRentRowNotes`: 「공고문에 금액이 없어요. 공급기관에 확인해 주세요.」 + 금액 기준 단서가 있으면 그 줄).
  - 그 밖의 값 상태(PRESENT · INDIVIDUAL_NOTICE · UNVERIFIED · NOT_APPLICABLE)는 지금 그대로.
- `frontend/src/features/announcementDetail/components/housing/FloorPlanSection.tsx`(11/12 범위 추가, 사용자 요청): 평면도가 없으면 「평면도가 없어요. 공고 원문에서 확인해 주세요.」 한 줄 대신 평면도 상자와 같은 크기 상자를 두고 가운데에 흐린 글자(Body/14 Regular, text muted) 「평면도가 제공되지 않아요」. 이미지를 받지 못한 평면도(`imageUrl` 없음)는 「원문에서 평면도 보기」 링크 대신 빼고, 이미지 있는 평면도가 하나도 없으면 같은 빈 상자(원문에도 그림이 없을 수 있어서, 11/12 사용자 결정). 장 수 「1 / n」도 이미지 있는 것만 센다. 컴포넌트 테스트 `FloorPlanSection.test.tsx`(새), mock 주석 정리(`mocks.ts`).
- `frontend/src/features/announcementDetail/components/housing/RentAmountBox.test.tsx`(새, `@testing-library/react-native`):
  - NOT_STATED: 「보증금 전환」·「공고문에서 보기」가 없고, 「공고 미기재」 두 칸과 안내 줄이 있다.
  - INDIVIDUAL_NOTICE · UNVERIFIED · PRESENT(전환 없음): 「보증금 전환」과 「공고문에서 보기」(근거가 있을 때)가 지금처럼 있다.
- Figma 06 주택 상세 확정 섹션(`2164:5189`): 확정 메모에 「금액이 공고에 없는 주택형(NOT_STATED)은 금액 상자에 호수 · 금액 · 안내 줄만, 보증금 전환·공고문에서 보기 없음」 한 줄을 더한다(열린 질문 1). 평면도 줄에도 「평면도가 없으면 같은 크기 상자 + 흐린 글자」를 더한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → 깨끗한 worktree에서 CI와 같게 `npm ci` → `npm run lint` → `npm run format:check`(frontend 전체) → `npm run typecheck` → `npx expo export --platform android` → `npm test -- --ci`
- 컴포넌트 테스트 → 위 `RentAmountBox.test.tsx`
- 웹 mock(375×812) → 다산역 44B는 호수 · 「공고 미기재」 두 칸 · 안내 줄만, 평면도 자리는 같은 크기 상자 + 「평면도가 제공되지 않아요」. 36A(이미지 못 받은 평면도만)도 같은 빈 상자. 26A·36A(값 있음)는 지금 그대로(전환 막대·공고문에서 보기)

## 하지 않을 것

- 안내 문구 자체 변경(「공고문에 금액이 없어요. 공급기관에 확인해 주세요.」 유지)
- 「공고 미기재」 금액 칸 모양 변경
- 공고 상세 「주택」 탭 카드·내 분석 등 다른 화면의 금액 표기

## 열린 질문

- 없음. Figma는 확정 메모에 규칙 한 줄만 남기기로 정함(11/12).
