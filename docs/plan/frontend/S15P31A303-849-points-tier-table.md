# S15P31A303-849 — [FE][ELG] 가점 구간을 배점 표로 접고 유형 변경 안내 문구 빼기

## 티켓·완료 기준

- 티켓: [S15P31A303-849](https://ssafy.atlassian.net/browse/S15P31A303-849)
- 브랜치: `feat/S15P31A303-849-points-tier-table`
- 시안: Figma `2931:402` (NTC-04-1 내 분석 · 가점 구역 다듬기)
- 완료 기준:
  - [ ] 접은 상태에서 가점 줄이 「이름 / 내 구간 / 점수 / 펼치기」로 보인다. 구간 칩이 늘 펼쳐져 있지 않다
  - [ ] 펼치면 배점 구간이 표로 보이고 내 구간이 강조된다
  - [ ] 펼친 영역의 증빙 서류와 「공고문에서 확인하기 ›」는 그대로 남는다
  - [ ] 내 구간을 하나로 정할 수 없는 항목은 강조하지 않고 기존 안내를 유지한다
  - [ ] 「하나만 인정」 묶음 줄이 깨지지 않는다
  - [ ] 신청 유형 카드의 「유형을 바꾸면 아래 선정 과정 결과도 함께 바뀌어요.」가 사라진다. 변경 시트 안내는 그대로 둔다
  - [ ] 증빙 서류가 배점 표와 같은 흰 상자에 「증빙 서류」 라벨과 함께 보인다
  - [ ] 조건 줄의 이름·캡션 굵기가 올라간다. 공용 줄이라 지원 자격·순위도 함께 바뀐다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

> **11/16 기준 바꿈** — 원래 「지원 자격·순위 구역의 모양이 바뀌지 않는다」였다. 가점 줄 글자가 얇아 굵기를 올리기로 했는데, 이름을 그리는 `ConditionRow`가 세 구역 공용이다. 가점만 굵게 하면 바로 위아래의 같은 줄이 서로 다른 굵기가 되어 고장처럼 보인다. 그래서 **세 구역을 함께 올리기로** 하고 기준을 뒤집었다. -848에서 색을 전역으로 올린 것과 같은 방향이다.

## 왜 필요한가

가점 구역은 선정 과정에서 유일하게 **숫자가 어떻게 나왔는지**를 따져야 하는 자리다. 그런데 지금은 배점 구간이 칩으로 **항상 펼쳐져** 있다. 항목이 대여섯 개면 칩이 수십 개 깔려 줄이 길어지고, 정작 「내가 왜 3점인지」는 칩 더미 속에 묻힌다.

원인은 `PointsStep`이 칩을 `ConditionRow`의 `summary`로 넘기는 것이다. `summary`는 접혀 있어도 늘 보이는 자리다(`ConditionRow.tsx:16`). `details`는 이미 있는데 증빙 서류와 근거 링크만 들어 있다.

시안은 이걸 뒤집는다. 접었을 때는 **내 구간 한 줄**만 작게 보이고(「거주 기간 / 5년 이상 — 3점」), 펼치면 **배점 구간 전체가 표**로 나와 다른 구간이 몇 점인지, 한 칸 더 채우면 몇 점이 오르는지가 보인다.

## 데이터는 이미 있다

새 API도 새 필드도 필요 없다. A4 응답의 `points.items[].tiers[]`가 `{ label, points }`를 주고, `pointsDisplay.ts`의 `createItemChips`가 이미 표에 필요한 것을 전부 만든다.

| 지금 만드는 것 | 표에서 쓰는 자리 |
| --- | --- |
| `labels[index]` (공통 앞말을 뗀 구간 이름) | 표의 왼쪽 칸 |
| `formatTierPoints(tier.points)` | 표의 오른쪽 칸 |
| `isActive` (`activeCount === 1 && tier.points === item.points`) | 내 구간 강조 |

`isActive`는 **같은 점수의 구간이 둘 이상이면 아무것도 강조하지 않는다**. 「내 구간을 하나로 정할 수 없으면 강조하지 않는다」는 지금 규칙을 그대로 쓴다.

## 바꿀 모습

### 접은 줄

`ConditionRow`의 `caption`(이름 아래 작은 회색 글)에 내 구간 이름을 넣는다. 지금 `caption`은 「하나만 인정」에만 쓴다.

| 상황 | caption |
| --- | --- |
| 내 구간이 하나로 정해짐 | 그 구간 이름 (「5년 이상」) |
| 「하나만 인정」 묶음 | 「하나만 인정」 |
| 둘 다 | 「하나만 인정 · 신혼부부」 |
| 입력 전·확인 필요 | 없음 (지금 그대로) |

> **11/16 구현 중 바꿈** — 처음에는 묶음 줄의 칩을 그대로 두려 했는데, `summary`를 없애면 **묶음 줄만** 칩이 남아 목록이 들쭉날쭉해진다. 묶음 칩도 「항목 이름 — 점수, 내 것 강조」라 표와 모양이 똑같아서 같이 표로 넘긴다. 캡션도 둘 중 하나를 버리지 않고 `·`로 잇는다.

### [입력하기] 줄은 구간을 보여 주지 않는다

`ConditionRow`는 `onPress`가 있으면 펼치지 않는다. 그래서 [입력하기] 줄은 표를 둘 자리가 없다. 시안(`2931:417`)도 그 줄에는 아무것도 달지 않았다. 지금은 칩이 늘 보이던 자리라 **보이던 것이 사라지는 쪽**이지만, 입력한 뒤에는 보통 줄이 되어 표가 열린다.

### 펼친 표

새 컴포넌트 `components/ranking/PointsTierTable.tsx`를 만든다. 시안 `2932:13` 값이다.

- 표: 흰 바탕, `radius[8]`, 안쪽 여백 없음
- 줄: 높이 36, 위아래 9 좌우 12, 칸 사이 8
- 보통 줄: 글자 `textSecondary`
- 내 구간 줄: 바탕 `bgInfo`(`#EEF2F8`), 글자 `textAccent`, 굵게
- 구간이 하나뿐인 항목도 표로 둔다. 줄 하나짜리 표가 칩 하나보다 읽기 낫다

표는 `details` 맨 위에 두고, 그 아래 지금 있는 「확인 필요」 사유 → 증빙 서류 → 「공고문에서 확인하기 ›」 순서를 유지한다.

## 할 일 — 파일 단위

**커밋 1 — 계획서**

**커밋 2 — 유형 변경 안내 문구 빼기**

- `frontend/src/features/noticeDetail/components/TrackCard.tsx`: 35번째 줄 `<Text style={styles.hint}>…</Text>`와 쓰이지 않게 되는 `hint` 스타일을 지운다
- `TrackSelectSheet.tsx`의 「유형을 바꾸면 지원 자격과 예상 순위도 새로 분석돼요.」는 **그대로 둔다**. 실제로 유형을 고르는 자리의 안내라 역할이 다르다
- 이 문구를 검사하는 테스트가 있으면 함께 고친다

**커밋 3 — 글자 굵기** (11/16에 더했다)

시연에서 얇아 보인다는 지적에서 나왔다. 색은 -848에서 올렸는데 굵기가 그대로라 아직 묽게 읽힌다.

- `frontend/src/features/noticeDetail/components/eligibility/ConditionRow.tsx`: 이름 Body/14 Medium → **Bold**, 캡션 Caption/12 Regular `textMuted` → **Medium `textSecondary`**(시안 색에 맞춘다). 공용이라 세 구역이 함께 바뀐다
- `frontend/src/features/noticeDetail/components/ranking/PointsTierTable.tsx`: 구간 줄 Regular → **Medium**. 내 구간 줄은 Bold 그대로라 둘이 갈린다

**커밋 4 — 증빙 서류** (11/16에 더했다)

지금은 「증빙 서류  주민등록표 초본」 한 줄이 작은 회색으로 깔려 눈에 안 들어온다. 배점 표와 같은 흰 상자로 올려 형제처럼 읽히게 한다.

- `frontend/src/features/noticeDetail/components/ranking/PointsStep.tsx`: `DetailLine` 대신 「증빙 서류」 라벨 + 흰 상자(`radius[8]`)를 그린다. 줄마다 앞에 지름 3의 가운데점을 두고 이름은 Caption/12 Medium이다. 표와는 14 띄운다
- `frontend/src/theme/spacing.ts`: 가운데점 크기 `proofDot: 3`

아이콘은 넣지 않는다. 토스페이스 📄는 원본이 연회색이라 묻히고(라이선스상 색을 못 바꾼다), Lucide 문서 아이콘은 이 자리에 무겁다. 가운데점이 줄을 구분하면서 가장 조용하다.

**커밋 5 — 훑어보고 걸린 두 곳** (11/16에 더했다)

굵기를 올린 뒤 공고 상세의 글자를 전부 재 봤다. 색은 모두 토큰 안이었고, 두 곳이 걸렸다.

- `ConditionRow.tsx`: 「해당 없음」 줄(`isMuted`)이 이름만 흐리고 굵기는 Bold라 어중간해졌다. 굵기도 Medium으로 내려 한 걸음 물러나게 한다
- `components/Badge.tsx`: 배지 글자가 Caption/11로 화면에서 가장 작았다. 판정 결과를 전하는 자리라 **Caption/12**로 올린다. 공용이라 18곳이 같이 커진다. Figma Badge(`5:27`)는 아직 11이라 시안이 뒤따라야 한다

**커밋 6 — 배점 표**

- `frontend/src/features/noticeDetail/components/ranking/PointsTierTable.tsx` (새 파일): 구간 목록을 표로 그린다
- `frontend/src/features/noticeDetail/components/ranking/PointsStep.tsx`: `summary`로 넘기던 칩을 지우고, `caption`에 내 구간을, `details` 맨 위에 표를 넣는다
- `frontend/src/features/noticeDetail/pointsDisplay.ts`: `PointsChip`을 `PointsTier`(`label`·`pointsText`를 따로 가짐)로 바꾸고 `PointsRow.chips`를 `tiers`로, 내 구간 이름 `activeTierLabel`을 더한다. 표는 구간과 점수를 두 칸으로 나눠 그리므로 한 문자열로 붙여 두면 다시 쪼개야 한다
- `frontend/src/features/noticeDetail/pointsDisplay.test.ts`: `activeTierLabel`이 구간이 하나로 정해질 때만 차는지 재는 테스트를 더한다

`ConditionRow`는 **고치지 않는다.** 지원 자격·순위가 같이 쓰는 공용 줄이라, `caption`·`summary`·`details`에 무엇을 넘기는지만 `PointsStep`에서 바꾼다.

## 검증 — 단계 → 확인 방법

- 커밋마다 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test -- --ci`
- 구간 뽑기 → `pointsDisplay.test.ts`가 구간 하나·여럿·같은 점수 둘·입력 전 네 경우를 잰다
- 눈으로 → 웹 목 공고 상세 내 분석에서
  - 접은 상태에 칩이 없고 내 구간이 이름 아래 보이는지
  - 펼치면 표가 나오고 내 구간 줄만 강조되는지
  - 「하나만 인정」 줄과 「입력하기」 줄이 전처럼 동작하는지
  - 지원 자격·순위 구역이 그대로인지
  - 신청 유형 카드에 안내 문구가 없는지

## 하지 않을 것

- `ConditionRow`를 고치지 않는다. 공용이라 다른 구역이 같이 바뀐다
- 서버 응답·타입을 바꾸지 않는다. `tiers`는 이미 온다
- 점수 계산에 손대지 않는다. 엔진 값을 그대로 쓴다는 지금 규칙을 유지한다
- 순위 구역은 이번에 건드리지 않는다

## 열린 질문

- 접은 줄의 `caption`에 구간 이름만 넣을지, 「5년 이상 · 3점」처럼 점수까지 붙일지. 점수는 오른쪽에 이미 있어 시안대로 구간 이름만 넣는 쪽으로 잡았다
- 구간이 많은 항목(예닐곱 개)의 표가 길어질 때 접는 장치가 필요한지. 시안에는 없어 이번에는 전부 편다
