# S15P31A303-477 — 온보딩 복지 '해당 없음' 위치와 수정 중 진행 바 표시

## 티켓·완료 기준

- 티켓: [S15P31A303-477](https://ssafy.atlassian.net/browse/S15P31A303-477)
- 브랜치: `fix/S15P31A303-477-onboarding-welfare-progress`
- 완료 기준:
  - [ ] 복지 단계의 '해당 없음'이 첫 번째 선택지로 보인다
  - [ ] 최종 확인 → 수정으로 들어가도 진행 바가 보이고, 전 단계가 채워진 채 수정 중인 단계만 다른 색이다
  - [ ] 수정을 마치면 최종 확인으로 돌아간다(지금 동작 유지)
  - [ ] (11/06 추가) 최종 확인에서 넘긴 질문은 요약에 적지 않고, 줄을 주황으로 칠하지 않는다. 영역을 모두 넘겼으면 '입력 안 함'으로 보인다
  - [ ] 단위 테스트와 에뮬레이터 또는 실기기로 확인한다

## 왜 필요한가

- **복지 '해당 없음'이 맨 아래에 있다.** 복지(7-1)는 대부분 '해당 없음'인데, 선택지 7개 아래 마지막 줄에 있다. `ExclusiveChoiceList`가 '해당 없음'을 항상 마지막에 그리고, Figma `ON 7-1`(`1180:6166`)도 같다.
- **수정 중 진행 바가 앞 단계로 돌아간 것처럼 보인다.** 최종 확인에서는 진행 바가 8/8로 다 차 있다. 그런데 '수정'으로 3단계에 들어가면 `OnboardingProgress`가 질문의 단계(3)까지만 채운다. 그래서 진행이 뒤로 돌아간 것처럼 보인다.

- **(11/06 추가) 최종 확인의 '확인 전' 표시가 경고처럼 보인다.** `ReviewSummary`는 영역에 넘긴 질문이 하나라도 있으면 요약 줄 전체를 주황(`#B54708`)으로 칠한다. 답한 값까지 주황이 되고, 앱의 다른 색과도 어울리지 않는다는 의견이 있었다. 같은 최종 확인 화면이라 이 티켓에 넣는다.

## 할 일 — 파일 단위

- `frontend/src/features/onboarding/components/ExclusiveChoiceList.tsx`
  - '해당 없음' 줄을 위에 둘지 아래에 둘지 고르는 값(`nonePosition: 'first' | 'last'`, 기본 `'last'`)을 더한다.
- `frontend/src/features/onboarding/components/QuestionInput.tsx`
  - 복지(`welfare`)만 `nonePosition="first"`로 그린다. 장애인 세대원(7-2)의 '없음'은 그대로 둔다.
- `frontend/src/features/onboarding/components/OnboardingProgress.tsx`
  - `editingStep`(수정 중인 단계, 없으면 null)을 받는다.
  - 수정 중이면 모든 칸을 남색으로 채우고, 수정 중인 단계 칸만 연파랑으로 그린다(시안 B).
- `frontend/src/features/onboarding/screens/OnboardingScreen.tsx`의 단계 이름 줄
  - 수정 중이면 '· 수정 중'을 붙인다.
- `frontend/src/features/onboarding/hooks/useOnboardingAnswers.ts`
  - 이미 있는 `editingStep`을 화면에 내보낸다.
- `frontend/src/features/onboarding/screens/OnboardingScreen.tsx`
  - 질문 화면의 진행 바에 `editingStep`을 넘긴다.
- Figma `06 최종 Wireframes` · 「온보딩 · 8단계 최종안 v3」(`1180:5881`)
  - `ON 7-1`의 '해당 없음'을 첫 줄로 옮긴다.
  - 수정 중 예시 화면 한 장(최종 확인 → 3단계 수정)을 `ON 9` 아래에 둔다. 진행 바 컴포넌트(`1180:6585`)의 Step 변형은 그대로 둔다.
- 테스트
  - `ExclusiveChoiceList`·`OnboardingProgress`는 컴포넌트 테스트 환경이 없어서 렌더 테스트를 하지 않는다.
  - 수정 중 칸 색을 정하는 부분은 순수 함수로 빼서 테스트한다(`onboarding/progress.ts`, `progress.test.ts`).
- (11/06 추가) `frontend/src/features/onboarding/components/ReviewSummary.tsx`
  - 주황 글자색(`#B54708`)을 없애고 모든 요약을 같은 회색으로 그린다. 넘긴 질문이 있다는 것은 아래 안내 카드로만 알린다.
- (11/06 추가) `frontend/src/features/onboarding/summary.ts`, `summary.test.ts`
  - 넘긴 질문의 '<이름> 확인 전' 조각과 청약통장 빈 칸의 'OO 확인 전'을 요약에 적지 않는다.
  - 영역에 적을 값이 하나도 없으면 '확인 전' 대신 '입력 안 함'을 쓴다.
- (11/06 추가) Figma `ON 9`(`1180:6263`): 청약통장 '확인 전'(주황)을 '입력 안 함'(회색)으로 바꾼다.
  - 비교 시안(`1361:5544` 현재, `1361:5609` A, `1361:5674` B, `1361:5745` C)은 기록으로 남긴다.
- `docs/result/frontend/S15P31A303-477-onboarding-welfare-progress.md` — 결과

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 에뮬레이터
  - 온보딩 7-1에서 '해당 없음'이 첫 줄인지, 고르면 다른 항목이 풀리는지(기존 동작)
  - 최종 확인 → 3단계 '수정' → 진행 바가 전부 채워진 채 3번 칸만 다른 색인지
  - 수정을 마치면 최종 확인으로 돌아가고 진행 바가 8/8로 돌아오는지
  - 처음 온보딩을 할 때 진행 바는 지금처럼 지금 단계까지만 채워지는지

## 하지 않을 것

- 단계 중간 이탈 시 저장(QA 4번): 11/06 결정에 따라 단계 단위 저장을 유지한다.
- 장애인 세대원(7-2) '없음' 위치, 복지 선택지 문구·순서.
- 소득 입력칸 디자인(QA 1번): 별도 티켓.

## 열린 질문

- 없음. 11/06 Figma 시안 구역 「온보딩 · 수정 중 진행 바·복지 해당 없음 시안 (-477 · 11/06)」(`1357:5440`)에서 A(현재)·B(연파랑)·C(회색)를 비교했고, 사용자가 B를 골랐다.
  - 수정 중인 단계 칸은 연파랑(`gaugePending` `#BCD1FA`)으로 칠한다.
  - 단계 이름 줄에 '· 수정 중'을 붙인다. 예: '3 / 8 · 혼인 · 수정 중'.
- Figma 진행 바 컴포넌트에 변형을 더하지 않았다. 대신 수정 중 예시 화면(`1358:5524`)을 `ON 9` 아래에 둔다.
- (11/06 추가) '확인 전' 표시: 시안 A(조각만 주황)·B(회색 + 배지)·C(조각만 남색 굵게)를 비교했다. 사용자는 주황을 빼고, 넘긴 질문 자체를 요약에 적지 않기로 정했다. 영역 전체를 넘겼으면 '입력 안 함'을 쓴다.
