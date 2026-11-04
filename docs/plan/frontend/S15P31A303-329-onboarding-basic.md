# S15P31A303-329 — 온보딩 기본 조건 입력 (1~4단계)

## 티켓·완료 기준

- 티켓: [S15P31A303-329](https://ssafy.atlassian.net/browse/S15P31A303-329)
- 브랜치: `feat/S15P31A303-329-onboarding-basic`
- 기준 화면: Figma `06 최종 Wireframes` › v3 섹션(`1180:5881`)의 `ON 1-1` ~ `ON 4-1-1a`
- 완료 기준:
  - [ ] 1~4단계 화면이 동작하고 답에 따라 질문이 바뀐다 (예: 자녀 없음 → 자녀 정보 건너뜀, 결혼 아니요 → 혼인 질문 건너뜀)
  - [ ] 없음·모름·건너뛰기가 서로 다른 값으로 상태에 남는다
  - [ ] 목 데이터를 같은 타입의 실제 API 호출로 바꿀 수 있는 구조다

## 왜 필요한가

지금 온보딩은 '홈으로' 버튼만 있는 자리(`OnboardingEntryScreen`)다. 판정에 쓸 사실값을 받으려면 확정된 v3 화면대로 질문을 하나씩 보여 주고, 답에 따라 필요한 질문만 이어야 한다.

티켓의 단계 묶음(기본·가족·학업·자녀)은 v3의 1/8 기본 정보(세대 구성 포함) · 2/8 학업·취업 · 3/8 혼인 · 4/8 자녀에 맞춘다. 5~8단계·최종 확인·완료 처리는 S15P31A303-330, 서버 저장은 S15P31A303-331에서 한다.

## 할 일 — 파일 단위

### 질문 정의와 흐름 (화면과 분리)

- `src/features/onboarding/types.ts`: 질문 ID, 답 타입, 값 상태를 정의한다.
  - 값 상태 4가지: 답함(`answered`, 아니요·0 포함) / 잘 모르겠어요(`unknown`) / 해당 없음(`notApplicable`, 분기로 묻지 않음) / 미입력(키 없음)
  - 자녀 항목: 생년월일(또는 출산 예정일), 같은 세대 여부. 태아 여부는 저장하지 않고 날짜로 계산한다.
- `src/features/onboarding/questions.ts`: v3 질문 16개(1-1~1-5, 2-1~2-2-1, 3-1~3-1-3, 4-1~4-1-1)의 단계, 제목, 부제, 입력 형식, 넘어가기 링크 여부, 노출 조건을 표로 둔다.
- `src/features/onboarding/flow.ts`: 현재 답으로 다음·이전 질문을 고른다.
  - 1-4 아니요 → 1-5. 1-4-1에서 인원을 셀 관계(부모·조부모·배우자의 부모·조부모·손자녀)를 하나도 고르지 않으면 1-4-2를 건너뛴다. '그 외 사람'만 고른 경우와 배우자·자녀만 고른 경우가 여기에 들어간다.
  - 2-2 아니요 → 3-1. 3-1 아니요 → 4-1. 3-1-2 아니요 → 4-1. 4-1 아니요 → 4단계 끝.
  - 넘어가기 링크를 누르면 그 질문과 이어지는 세부 질문을 `unknown`으로 둔다.
  - 분기로 건너뛴 질문은 `notApplicable`로 둔다. 이전 답을 바꿔 다시 노출되면 지운다.
- `src/features/onboarding/flow.test.ts`: 위 분기, 값 상태 구분, 뒤로 가기 시 값 유지를 테스트한다.

### 상태와 API 경계

- `src/features/onboarding/hooks/useOnboardingAnswers.ts`: 화면 상태(현재 질문, 답, 방문 기록)를 `useReducer`로 관리한다. 뒤로 가기는 방문 기록으로 돌아가고 답은 그대로 둔다.
- `src/features/onboarding/api.ts`: `getOnboardingDraft()`·`saveOnboardingDraft(draft)` 두 함수를 둔다. 지금은 메모리에 두는 목 구현이다. S15P31A303-331에서 같은 타입으로 실제 API 호출로 바꾼다.

### 화면과 컴포넌트 (Figma v3 기준)

- `src/features/onboarding/screens/OnboardingScreen.tsx`: 상단 바(뒤로 + `n / 8 · 단계 이름`) + 8칸 진행 막대 + 질문 영역 + 하단 '다음'과 넘어가기 링크.
- `src/features/onboarding/components/`
  - `OnboardingProgress.tsx`: 8칸 진행 막대 (Figma Onboarding Progress)
  - `YesNoCards.tsx`: 예/아니요 카드 2개와 마스코트 (Figma Choice Card + Answer Mascot). 누르면 선택만 하고 '다음'으로 넘어간다.
  - `DateField.tsx`: `YYYY.MM.DD` 숫자 입력, 자동 점 찍기, 날짜 검사 (1-1, 1-3, 2-2-1, 3-1-1, 자녀 추가)
  - `RegionField.tsx`: 시·도, 시·군·구 선택칸. 누르면 바텀시트 목록이 열린다. 지역 목록은 `features/home/regionData.ts`를 그대로 쓴다.
  - `CheckRow.tsx`: 복수 선택 줄 (1-4-1 관계), 체크 한 줄 (3-1-1 '아직 혼인신고 전이에요')
  - `CountStepperRow.tsx`: 관계별 인원 − n명 + (1-4-2)
  - `AmountField.tsx`: 원 단위 밑줄형 금액 입력과 만원 환산 표시 (3-1-3)
  - `ChildList.tsx`·`ChildAddSheet.tsx`: 자녀 목록 카드와 추가 시트. 오늘 이후 날짜면 태아로 보고 '같은 세대' 질문을 숨긴다. 잘못 넣은 자녀를 뺄 수 있게 카드 오른쪽에 '삭제'를 둔다(Figma에 없음).
  - `OptionRow.tsx`: 56px 선택 줄(단일·복수). 기존 `components/ChoiceRow.tsx`는 시트용 46px라 그대로 두고 온보딩 크기를 따로 만든다.
  - `FieldBox.tsx`·`BottomSheet.tsx`·`Checkbox.tsx`·`QuestionInput.tsx`: 입력칸 틀, 시트 틀, 체크박스, 질문 형식별 입력 연결
- `assets/images/mascot/pig-yes-o.png`, `pig-no-x.png`: Figma Brand/Mascot `Pose=YesSign`·`Pose=NoSign`을 내보내 추가한다.
- `src/theme/spacing.ts`·`typography.ts`·`colors.ts`: 새 컴포넌트 고정 크기, 15·13·24px 글자 스타일, 선택 카드 테두리 색만 더한다.
- `src/app/onboarding/index.tsx`: `OnboardingScreen`으로 바꾼다. `features/auth/screens/OnboardingEntryScreen.tsx`는 지운다.
- 4단계 마지막 질문에서 '다음'을 누르면 지금은 기존 `finishOnboarding`으로 Home에 간다. 5단계 연결은 S15P31A303-330에서 한다.

## 검증 — 단계 → 확인 방법

- 흐름 단위 테스트 → `npm test` 통과
- 타입·린트·형식 → `npm run typecheck`, `npm run lint`, `npm run format:check` 통과
- 화면 → mock 모드 웹(`npx expo start --web`)에서 아래 경로를 직접 눌러 보고 Figma v3와 비교한다.
  - 함께 등록된 사람 없음 → 1-4-1·1-4-2 건너뜀
  - '그 외 사람'만 선택 → 1-4-2 건너뜀
  - 결혼 네 → 예비부부 체크 → 배우자 소득 아니요 → 3-1-3 건너뜀
  - 자녀 네 → 출생 자녀 1명·태아 1명 추가, 태아일 때 '같은 세대' 질문 숨김
  - 넘어가기 링크 → 그 질문이 `unknown`으로 남음
  - 뒤로 가기 → 앞 답이 그대로 보임

## 하지 않을 것

- 5~8단계·최종 확인·온보딩 완료 처리 (S15P31A303-330)
- 서버 저장·이어하기 (S15P31A303-331)
- 날짜 선택 라이브러리 등 새 의존성 추가
- 공용 컴포넌트(`Button`, `ChoiceRow`)의 동작 변경

## 열린 질문

- 없음. 단계 묶음은 v3 Figma를 따르고, 4단계 끝에서는 임시로 Home에 간다.
