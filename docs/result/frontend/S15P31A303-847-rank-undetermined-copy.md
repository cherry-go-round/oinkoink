# S15P31A303-847 — [FE][ELG] 공통 조건을 몰라 순위가 미정일 때 순위 단계 안내 문구 고치기

## 1. 머리말

- 티켓: [S15P31A303-847](https://ssafy.atlassian.net/browse/S15P31A303-847)
- 브랜치: `fix/S15P31A303-847-rank-undetermined-copy`
- 계획서: [S15P31A303-847-rank-undetermined-copy.md](../../plan/frontend/S15P31A303-847-rank-undetermined-copy.md)
- 한 줄 요약: 순위 단계가 순위 조건뿐 아니라 공통 조건의 빠진 칸도 보게 해서, 공통 조건을 몰라 순위가 미정일 때 「공고문에서 순위 조건을 확인해 주세요」 대신 그 값을 알려 달라고 안내한다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/noticeDetail/labels.ts` | `getRankStepCopy`에 세 번째 인자 `commonConditions`를 더하고, 아직 결론이 안 난 조건의 빠진 칸만 모으는 `listOpenMissingFields`를 새로 만들었다 |
| `frontend/src/features/noticeDetail/components/ranking/RankStep.tsx` | `commonConditions` prop을 받아 `getRankStepCopy`에 넘긴다 |
| `frontend/src/features/noticeDetail/components/JourneyArea.tsx` | 이미 만들어 두던 `commonConditions`를 `RankStep`에 넘긴다 |
| `frontend/src/features/noticeDetail/mocks.ts` | 「순위 미확정(공통 조건)」 시나리오(`rankUndeterminedCommon`)와 그 A3 응답을 더했다 |
| `frontend/src/features/noticeDetail/labels.test.ts` | 「순위 미정 안내」 describe로 경우별 테스트 4건을 더했다 |

## 3. 코드

### 왜 순위 단계가 이유를 잘못 말했나

`JourneyArea`는 순위 단계에 `scope.kind === 'RANK'`인 조건만 넘긴다. 그런데 순위 묶음은 공통 조건까지 합쳐 결론을 낸다(BE 2026-11-17 회신: 평택송화 국민임대 기록에서 공통 조건 「세대 총자산」이 모름이라 3순위 묶음이 `NEEDS_REVIEW(USER_UNKNOWN)`). 그래서 공통 조건 때문에 순위가 미정일 때 `getRankStepCopy`가 보는 `missingFields`가 빈 배열이 되고, 공고문을 보라는 폴백 문구로 떨어졌다. 공고문을 봐도 풀리지 않는 안내였다.

### 고친 방법

`getRankStepCopy`의 `UNDETERMINED` 가지에서 **순위 조건을 먼저 보고, 순위 조건이 다 정해졌을 때만 공통 조건을 본다.**

```ts
const rankMissingFields = rankConditions.flatMap((condition) => condition.missingFields);
const missingFields =
  rankMissingFields.length > 0 ? rankMissingFields : listOpenMissingFields(commonConditions);
```

순위 조건을 먼저 보는 이유는 두 가지다. 순위 단계에서 사용자가 바로 누를 수 있는 입력 줄은 순위 조건 줄이고, 기존에 맞게 나오던 문구(순위 조건의 모름)를 그대로 두어야 하기 때문이다. 공통 조건은 순위 조건에 아무 할 일이 없을 때만 쓰는 2순위 근거다.

공통 조건은 전부 보지 않고 `listOpenMissingFields`로 걸러 쓴다.

```ts
// 아직 결론이 안 난 조건의 빠진 칸. 직접 확인 줄은 앱에서 입력할 칸이 없어 뺀다.
function listOpenMissingFields(conditions: EligibilityCondition[]): MissingField[] {
  return conditions
    .filter(
      (condition) => TODO_RESULTS.includes(condition.result) && !isDirectCheckCondition(condition),
    )
    .flatMap((condition) => condition.missingFields);
}
```

- `TODO_RESULTS`(`NEEDS_REVIEW`·`NEEDS_INPUT`)로 거르는 이유: 이미 `MET`·`NOT_MET`으로 결론이 난 줄의 빠진 칸은 순위를 막고 있는 것이 아니다. 그런 줄을 알려 달라고 하면 눌러도 풀리지 않는 안내가 된다.
- 직접 확인 줄(`reasonCode: 'DIRECT_CHECK'`)을 빼는 이유: 앱이 판정하지 않고 묻지도 않는 줄이라 입력할 칸이 없다. 1단계도 같은 이유로 할 일 개수에서 뺀다.

문장은 1단계·가점 단계가 쓰는 `getMissingFieldsPhrase`를 그대로 쓴다. 칸 이름표와 조사 처리를 한곳에 두기 위해서다. 둘 다 비면 지금까지의 폴백 문구가 그대로 나온다 — 이제 이 문구는 **입력할 칸이 아무 데도 없을 때만** 나온다.

`commonConditions`는 기본값 `[]`이라 기존 호출(테스트 포함)이 그대로 동작한다. `RankStep`은 이 값을 문구에만 쓰고 조건 줄은 지금처럼 순위 조건만 그린다. 공통 조건 줄을 순위 단계에 또 그리면 1단계와 같은 줄이 두 번 보인다.

### 목 시나리오

기존 「순위 미확정」 시나리오는 순위 조건 자체가 `NEEDS_INPUT`이라 이번에 고친 경우를 재현하지 못한다. 그래서 「순위 미확정(공통 조건)」(`rankUndeterminedCommon`)을 따로 더했다. 공통 자산 조건을 `NEEDS_INPUT`(빠진 칸 `household_total_assets`, 질문 `Q22-6`·`Q22-9`)으로 바꾸고 순위 조건은 결론이 난 상태 그대로 둔다. 두 시나리오를 번갈아 보면 바뀐 문구와 그대로인 문구를 한 화면에서 비교할 수 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` | 성공. 이 worktree에 `node_modules`가 없어 먼저 설치했다 |
| `npm test -- --ci` | 성공. 112개 스위트·1252개 테스트 통과(새 테스트 4건 포함) |
| `npm run typecheck` | 성공. 오류 없음 |
| `npx prettier --check .` | 성공. 처음에 `labels.test.ts`가 걸려 `--write`로 고친 뒤 다시 통과 |
| `npm run lint` | 성공. 경고·오류 없음 |
| 웹 목 화면(`npx expo start --web --port 8083`) | 성공. 아래에 따로 적는다 |

웹 목 화면은 공고 상세 「개발용 · 판정 상태」에서 두 시나리오를 번갈아 보며 확인했다(375×812).

| 시나리오 | 순위 단계 |
| --- | --- |
| 순위 미확정(기존) | 「순위를 아직 몰라요 / **현재 거주지 전입일을 입력하면 순위를 알 수 있어요.**」 — 바뀌지 않았다 |
| 순위 미확정(공통 조건)(새로 더함) | 「순위를 아직 몰라요 / **세대 자산을 입력하면 순위를 알 수 있어요.**」 — 고치기 전에는 「공고문에서 순위 조건을 확인해 주세요.」였다 |

새 시나리오에서 1단계 신청 자격에 「자산 [입력하기]」 줄이 보이고, 2단계 순위의 조건 줄은 「1순위 · 거주 지역 — 제주특별자치도」(충족)로 그대로 남는다. 입력할 칸이 아무 데도 없는 세 번째 경우는 화면 시나리오가 없어 단위 테스트로 확인했다.

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `origin/develop`(940ca519)에서 브랜치를 땄다. 그 뒤 `origin/develop`은 바뀌지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - **순위 단계 안의 입력 입구**: 공통 조건의 값을 넣을 입구는 1단계 신청 자격의 같은 조건 줄에 있고, 순위 단계에는 누를 곳이 없다. 사용자가 위로 올라가 찾아야 한다. 순위 단계에서 바로 누르게 할지는 화면 시안(S15P31A303-802) 쪽에서 함께 정하는 편이 낫다고 보고 이번 범위에서 뺐다.
  - **엔진 설계**: 지금 엔진은 신청 자격이 `ELIGIBLE`일 때만 순위를 확정한다. 「자격이 미정이어도 순위 조건이 정해지면 예상 순위를 낸다」로 바꿀지는 AI 쪽에서 검토 중이다. 그렇게 바뀌어도 순위가 미정인 경우는 남으므로 이 수정은 그대로 유효하다.
  - 목 시나리오에서 자산 질문에 답해도 순위는 `UNDETERMINED`로 남는다. 목의 답변 반영은 전입일·부모 소득 질문에만 걸려 있고, 이번에 건드리지 않았다. 답한 뒤에는 폴백 문구가 나오므로 세 번째 경우를 눈으로 보는 데도 쓸 수 있다.
- 전달 상태: 아직 커밋·push·MR·머지 전이다. Jira 상태는 `진행 중`.
