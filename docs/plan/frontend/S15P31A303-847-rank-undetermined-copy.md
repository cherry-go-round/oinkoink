# S15P31A303-847 — [FE][ELG] 공통 조건을 몰라 순위가 미정일 때 순위 단계 안내 문구 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-847](https://ssafy.atlassian.net/browse/S15P31A303-847)
- 브랜치: `fix/S15P31A303-847-rank-undetermined-copy`
- 완료 기준:
  - [ ] 공통 조건의 모름 때문에 순위가 미정이면 그 값을 알려 달라고 안내한다(`getMissingFieldsPhrase` 재사용)
  - [ ] 순위 조건의 모름 때문일 때는 지금 문구가 그대로 나온다
  - [ ] 입력할 칸이 아무 데도 없을 때만 「공고문에서 순위 조건을 확인해 주세요」가 나온다
  - [ ] `labels.test.ts`에 경우별 테스트를 더한다
  - [ ] frontend 검사 4종(`npm run lint`, `npx prettier --check .`, `npm run typecheck`, `npm test -- --ci`) 통과
  - [ ] 웹 목 화면으로 확인

## 왜 필요한가

공고 상세 「내 분석 → 선정 과정 → 순위」 단계가 순위 미정 사유를 틀리게 안내한다.

지금 화면:

> 순위를 아직 몰라요
> 공고문에서 순위 조건을 확인해 주세요.

실제로 순위를 막고 있는 건 공통 조건(예: 세대 총자산)을 모르는 것이다. 공고문을 봐도 풀리지 않고, 사용자가 값을 알려 줘야 풀린다.

백엔드 2026-11-17 회신(평택송화 국민임대 기록 기준): 순위 묶음은 공통 조건까지 합쳐 결론을 낸다. 공통 조건 「세대 총자산」이 모름이라 3순위 묶음이 `NEEDS_REVIEW(USER_UNKNOWN)`가 됐고, A3와 A4는 어긋나지 않았다. 엔진이 「자격이 미정이어도 순위 조건이 정해지면 예상 순위를 낸다」로 바뀌더라도 순위가 미정인 경우는 남으므로 이 수정은 유효하다.

원인은 FE에 있다. `JourneyArea`가 순위 단계에 `scope.kind === 'RANK'`인 조건만 넘기고, `getRankStepCopy`의 `UNDETERMINED` 가지가 그 조건들의 `missingFields`만 본다. 공통 조건의 모름은 목록에 없어 빈 배열이 되고 폴백 문구로 떨어진다.

기대 결과:

> 순위를 아직 몰라요
> 세대 자산을 입력하면 순위를 알 수 있어요.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/labels.ts`: `getRankStepCopy`에 공통 조건 인자를 더한다(`commonConditions: EligibilityCondition[] = []`). `UNDETERMINED` 가지에서 순위 조건의 `missingFields`를 먼저 쓰고, 비어 있으면 공통 조건의 `missingFields`를 쓴다. 공통 조건은 아직 결론이 안 난 줄(`NEEDS_INPUT`·`NEEDS_REVIEW`)만 보고 직접 확인 조건은 뺀다. 둘 다 비면 지금 폴백 문구를 그대로 쓴다.
- `frontend/src/features/noticeDetail/components/ranking/RankStep.tsx`: `commonConditions` prop을 받아 `getRankStepCopy`에 넘긴다. 조건 줄 목록은 지금처럼 순위 조건만 그린다.
- `frontend/src/features/noticeDetail/components/JourneyArea.tsx`: 이미 만들어 둔 `commonConditions`를 `RankStep`에 넘긴다.
- `frontend/src/features/noticeDetail/mocks.ts`: 「순위 미확정(공통 조건)」 시나리오를 더한다. 공통 자산 조건을 `NEEDS_INPUT`(빠진 칸 `household_total_assets`)으로 두고 순위 조건은 지금처럼 결론이 난 상태로 둔다. 기존 「순위 미확정」 시나리오는 그대로 둔다.
- `frontend/src/features/noticeDetail/labels.test.ts`: `getRankStepCopy`의 `UNDETERMINED` 세 경우(순위 조건 모름 / 공통 조건 모름 / 둘 다 없음) 테스트를 더한다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `cd frontend && npm test -- --ci`. 새 테스트 3건 통과.
- 정적 검사 → `cd frontend && npm run lint`, `npx prettier --check .`, `npm run typecheck`.
- 웹 목 화면 → `cd frontend && npx expo start --web --port 8083`. 공고 상세 「개발용 · 판정 상태」에서 새 시나리오를 고르면 순위 단계가 「세대 자산을 입력하면 순위를 알 수 있어요」로 뜬다. 기존 「순위 미확정」 시나리오는 문구가 바뀌지 않는다.

## 하지 않을 것

- 순위 단계 안에 공통 조건 줄이나 입력 버튼을 새로 그리지 않는다. 그 값의 입력 입구는 1단계 신청 자격의 같은 조건 줄에 이미 있다. 순위 단계에서 바로 누를 입구가 필요한지는 결과 문서에 남긴다.
- 엔진의 순위 확정 규칙(자격 미정일 때 예상 순위를 낼지)은 AI 쪽 검토 사항이라 건드리지 않는다.
- `getEligibilityStepCopy`·가점 단계 문구는 그대로 둔다.
- 이 세션 범위 밖인 가점 구역 시안 파일은 건드리지 않는다.

## 열린 질문

- 없음.
