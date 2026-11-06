# S15P31A303-477 — 온보딩 복지 '해당 없음' 위치와 수정 중 진행 바 표시

## 1. 머리말

- 티켓: [S15P31A303-477](https://ssafy.atlassian.net/browse/S15P31A303-477)
- 브랜치: `fix/S15P31A303-477-onboarding-welfare-progress`
- 계획서: [S15P31A303-477-onboarding-welfare-progress.md](../../plan/frontend/S15P31A303-477-onboarding-welfare-progress.md)
- 한 줄 요약
  - 복지(7-1)의 '해당 없음'을 첫 줄로 올렸다.
  - 최종 확인에서 '수정'으로 들어가면 진행 바를 전부 채우고 고치는 단계만 연파랑으로 그린다. 단계 이름 줄에는 '· 수정 중'을 붙인다(시안 B).
  - (11/06 추가) 최종 확인 요약에서 넘긴 질문의 '확인 전'과 주황 글자를 뺐다. 영역 전체를 넘겼으면 '입력 안 함'으로 쓴다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/onboarding/progress.ts` | 새 파일. `listProgressSegmentStates(step, stepCount, editingStep)` → 칸마다 `done`·`editing`·`empty` |
| `frontend/src/features/onboarding/progress.test.ts` | 새 파일. 처음 답할 때, 수정 중, 다른 단계 수정 3개 테스트 |
| `frontend/src/features/onboarding/components/OnboardingProgress.tsx` | `editingStep`을 받아 칸 상태를 그린다. 수정 중 칸은 `gaugePending` |
| `frontend/src/features/onboarding/components/ExclusiveChoiceList.tsx` | `nonePosition`('first'·'last', 기본 'last') |
| `frontend/src/features/onboarding/components/QuestionInput.tsx` | 복지만 `nonePosition="first"` |
| `frontend/src/features/onboarding/hooks/useOnboardingAnswers.ts` | `editingStep`을 내보낸다 |
| `frontend/src/features/onboarding/screens/OnboardingScreen.tsx` | 질문 화면에 `editingStep` 전달, 단계 이름 줄에 '· 수정 중' |
| `frontend/src/features/onboarding/components/ReviewSummary.tsx` | 주황 글자색(`#B54708`)과 `unknownSummary` 스타일 삭제 |
| `frontend/src/features/onboarding/summary.ts` | 넘긴 질문 이름표(`UNKNOWN_LABELS`)·'확인 전' 삭제. 빈 영역은 '입력 안 함'. 청약통장 빈 칸은 적지 않음 |
| `frontend/src/features/onboarding/summary.test.ts` | 바뀐 요약 문구에 맞춤 |
| Figma `06 최종 Wireframes` | 시안 구역 `1357:5440`(진행 바 A·B·C, 복지, '확인 전' 현재·A·B·C), `ON 7-1`(`1180:6166`)의 '해당 없음' 첫 줄, 수정 중 예시 화면 `1358:5524`(`ON 9` 아래), `ON 9` 청약통장 '입력 안 함' |

## 3. 코드

- **진행 바**
  - 수정 중인지는 기존 `editingStep` 상태를 그대로 쓴다. 최종 확인 → '수정'에서 정해지고, 단계를 마쳐 최종 확인으로 돌아가면 null이 된다.
  - 수정으로 다른 단계에 새 질문이 생기면 그 단계가 `editingStep`이 되므로, 연파랑 칸도 그 단계로 옮겨 간다.
  - 칸 상태 계산은 순수 함수로 빼서 테스트했다. 컴포넌트 렌더 테스트 환경이 없다.
- **복지 '해당 없음'**
  - `ExclusiveChoiceList`에 위치 옵션을 더하고 복지에만 'first'를 줬다.
  - 장애인 세대원(7-2)의 '없음'은 맨 아래 그대로다.
  - 고르면 다른 항목이 풀리는 동작은 바꾸지 않았다.

- **(11/06 추가) 최종 확인 요약**
  - 사용자가 줄 전체 주황이 싫다고 했다. 시안 A·B·C를 보여 줬고, 결론은 넘긴 질문을 요약에 아예 적지 않는 것이었다.
  - 그래서 '<이름> 확인 전' 조각과 주황색을 함께 없앴다.
  - `hasUnknown`은 그대로 모아서 아래 안내 카드('확인이 필요한 정보가 있어요')를 띄우는 데만 쓴다.
  - 영역을 모두 넘겨 적을 값이 없으면 빈 줄 대신 '입력 안 함'을 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 성공. 457개 통과(새 테스트 3개 포함) |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 웹 mock(`EXPO_PUBLIC_USE_MOCK=true`, 온보딩 미완료 회원) | 아래 확인 내용 참고 |
| Figma 스크린샷(`1357:5440`) | A·B·C와 복지 첫 줄 시안 확인 |

웹 mock 확인 내용:

- 1~8단계를 처음 답할 때 단계 이름 줄에 '수정 중'이 없다.
- 최종 확인에서 복지·우선공급 '수정'을 누르면 '7 / 8 · 복지·우선공급 · 수정 중'이 보인다. 진행 바는 8칸이 모두 남색이고 7번 칸만 연파랑이다.
- 복지 화면의 첫 줄이 '해당 없음'이다. 다른 항목을 고르면 '해당 없음'이 풀리는 동작도 그대로다.
- 7-2의 '없음'은 맨 아래다.
- 7-2까지 마치면 최종 확인으로 돌아오고, 진행 바가 8/8로 돌아온다.
- (11/06 추가) 전입일·함께 등록된 사람·소득·총자산·복지 자격·등록 장애인을 넘긴 뒤 최종 확인을 확인했다.
  - 기본 정보는 '2000.01.01 · 서울 종로구', 소득·자산은 '자동차 없음', 복지·우선공급은 '입력 안 함'으로 보인다.
  - 모든 줄이 회색이고, 아래 안내 카드가 보인다.

- 생략·실행 불가 항목과 이유
  - 실서버 계정은 온보딩이 이미 완료돼 수정 화면에 들어갈 수 없다. 그래서 웹 mock(온보딩 미완료)으로 확인했다.
  - 에뮬레이터·실기기에서는 확인하지 않았다. 바뀐 부분이 색과 순서뿐이라 웹 렌더와 차이가 작다.
  - 빌드(EAS)는 하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`4de60a7`)에서 분리했다. 커밋 승인 뒤 최신 develop으로 rebase하고 검사를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 완료 기준의 "에뮬레이터 또는 실기기" 확인은 위 사유로 웹 mock으로 대신했다.
- 남은 작업·위험
  - Figma 진행 바 컴포넌트에는 수정 중 변형을 더하지 않았다. 예시 화면 한 장으로 대신한다.
- 전달 상태: 미커밋. 커밋·rebase·push·MR은 각각 승인이 필요하다.
