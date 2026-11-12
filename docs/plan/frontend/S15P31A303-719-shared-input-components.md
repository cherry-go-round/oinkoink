# S15P31A303-719 — 여러 기능이 쓰는 입력 칸을 공통 컴포넌트로 옮기기

## 티켓·완료 기준

- 티켓: [S15P31A303-719](https://ssafy.atlassian.net/browse/S15P31A303-719)
- 브랜치: `refactor/S15P31A303-719-shared-input-components` (`origin/develop` 379ba4fc 기준)
- 완료 기준:
  - [ ] 옮기기로 한 입력 칸이 `src/components` 아래에 있고, 쓰는 곳이 새 경로를 import한다.
  - [ ] `dates.ts`·`format.ts`가 공통 폴더(`src/utils`)에 있고 `features/onboarding`에 사본이 남지 않는다.
  - [ ] 온보딩에서만 쓰는 컴포넌트는 그대로 둔다.
  - [ ] `ChildAddSheet`·`QuestionInput`을 옮길지 남길지 정하고 이유를 남긴다.
  - [ ] 화면 동작과 모양이 바뀌지 않는다. `npm run lint -- --no-cache`(경계·순환 규칙 포함)·`npm run typecheck`·`npm run format:check`·`npm test`가 통과한다.
  - [ ] `src/components/README.md`와 `src/features/README.md`를 실제에 맞게 고친다.

## 왜 필요한가

`onboarding/components`의 입력 칸을 `profile`·`additionalQuestions`·`auth`·`applicationRecord`·`announcementDetail`이 가져다 써서, 패키지 구조를 보면 기능끼리 얽혀 보인다(S15P31A303-588 발표 자료). 공통 입력 칸을 `src/components`로 옮기면 다른 기능은 온보딩이 아니라 공통 폴더를 가져온다. -721 lint 때문에 `src/components`는 `src/features`를 가져올 수 없으므로, 입력 칸이 쓰는 날짜·금액 표기 모듈도 `src/utils`로 같이 옮긴다.

## 379ba4fc 기준 다시 확인한 것

점검(82ec70a1) 때와 한 군데가 다르다. **`InfoCard`는 이제 온보딩 밖에서 쓰지 않는다**(`ReviewSummary`·`OnboardingScreen`만 쓴다). 그래서 다른 기능이 쓰는 것은 11개다.

| 컴포넌트 | 온보딩 밖에서 쓰는 곳 | 의존 | 처리(제안) |
| --- | --- | --- | --- |
| `FieldBox` | auth 2, applicationRecord 3 | 없음 | 옮김 |
| `Checkbox`(+`CheckLine`) | announcementDetail, profile 2 | 없음 | 옮김 |
| `YesNoCards` | additionalQuestions 2 | 없음 | 옮김 |
| `BottomSheet` | profile 1 | `@/components/SheetModal` | 옮김 |
| `CountField` | additionalQuestions, profile | `FieldBox` | 옮김 |
| `OptionRow` | additionalQuestions, profile 2 | `Checkbox` | 옮김 |
| `RegionField` | additionalQuestions, profile | `BottomSheet`·`FieldBox`·`OptionRow`, `@/utils/region` | 옮김 |
| `DateField` | additionalQuestions 3, profile | `FieldBox`, `../dates` | 옮김 + `dates.ts` 이동 |
| `AmountField` | additionalQuestions, profile | `../format` | 옮김 + `format.ts` 이동 |
| `ChildAddSheet` | additionalQuestions 1 | `../dates`, `../types`(`ChildEntry`) | **남김** |
| `QuestionInput` | profile 1(`ProfileEditScreen`) | `../questions`, `../types`, 온보딩 전용 `ChildList`·`CountStepperRow`·`ExclusiveChoiceList` | **남김** |
| `InfoCard` | 없음 | `@/components/InfoBox` | 남김 |

옮긴 뒤 `onboarding/components`에는 9개가 남는다: `ChildAddSheet`, `ChildList`, `CountStepperRow`, `ExclusiveChoiceList`, `HouseholdScopeGuide`, `InfoCard`, `OnboardingProgress`, `QuestionInput`, `ReviewSummary`.

`dates.ts`·`format.ts`를 쓰는 곳: `onboarding` 안 7곳(`summary.ts`, `flow.test.ts`, `OnboardingScreen`, `ChildAddSheet`, `ChildList`, `QuestionInput`, 옮길 `DateField`·`AmountField`), `additionalQuestions` 6곳, `profile` 5곳.

## 결정 — 확인받을 것 (추천을 먼저 적음)

1. **`ChildAddSheet`·`QuestionInput`은 남긴다.** 둘 다 온보딩 질문 정의(`questions`)와 답 타입(`types`)을 다루는 온보딩 도메인 컴포넌트다. 옮기려면 `types`·`questions`까지 공통 폴더로 끌고 나가야 하고, `QuestionInput`은 온보딩 전용 컴포넌트 3개도 끌고 나간다. `src/features/README.md`가 「다른 화면 안에 끼워 쓰도록 만든 컴포넌트」의 기능 간 import를 허용하므로, `profile`·`additionalQuestions`는 이 둘을 계속 `onboarding/components`에서 가져온다. README에 이 두 개를 예로 적는다.
2. **배치: 입력 칸 8개는 `src/components/form/` 하위 폴더, `BottomSheet`는 `src/components/` 바로 아래.** 지금 `src/components`는 22개 파일이 한 층에 있다. 9개를 더하면 31개가 되어 입력 칸이 다른 UI와 섞인다. 입력 칸(`AmountField`, `Checkbox`, `CountField`, `DateField`, `FieldBox`, `OptionRow`, `RegionField`, `YesNoCards`)은 서로를 import하는 한 묶음이라 `form/`에 모은다. 시트 틀은 입력 칸이 아니고 `SheetModal` 옆이 찾기 쉽다.
   - 다른 안: 9개 모두 한 층에 둔다(경로가 짧고 기존 관례와 같음).
3. **`BottomSheet`는 이름을 그대로 두고 `src/components/BottomSheet.tsx`로 옮긴다.** `SheetModal`(어두운 막 + 올라오는 애니메이션)을 감싸 손잡이·제목·여백을 붙인 「제목 있는 기본 시트」다. 이름을 바꾸면 쓰는 곳 4곳이 같이 바뀌고 얻는 것이 적다. 주석의 「온보딩 바텀시트 틀」을 「손잡이·제목이 있는 기본 바텀시트」로 고치고, `components/README.md` 바텀시트 절에 `SheetModal`과의 관계를 한 줄 적는다.
   - 다른 안: `TitledSheet`처럼 역할이 드러나는 이름으로 바꾼다.
4. **옮기는 순수 모듈의 이름: `src/utils/dateInput.ts`, `src/utils/amount.ts`.**
   - `dates.ts` → `utils/dateInput.ts`. 이미 있는 `utils/date.ts`(달력·주·월 계산)와 합치지 않는다. 합치면 -720이 정리할 중복 함수(`getTodayDateKey`, `formatDotDate`)가 같은 파일에 들어가 -720의 비교가 어려워진다. 날짜 입력 칸의 표기·검사(`formatDateInput`, `parseDateInput`, `isFutureDate`, `getFullAge` 등)가 중심이라 `dateInput`으로 둔다.
   - `format.ts` → `utils/amount.ts`. 함수가 `formatManWon` 하나라 「무엇의 표기인지」가 드러나는 이름으로 둔다.
   - 함수 본문·이름은 바꾸지 않는다. 맨 위 파일 설명 주석의 「온보딩」만 실제 쓰임에 맞게 고친다.
   - `flow.test.ts`의 `describe('날짜 입력')` 블록(`formatDateInput`·`parseDateInput`·`getFullAge` 시험 2개)은 `src/utils/dateInput.test.ts`로 옮긴다. 나머지 `flow.test.ts`는 그대로 둔다.

## 같이 볼 것 — 범위 제안

| 항목 | 제안 | 이유 |
| --- | --- | --- |
| `auth/components/TermAgreementList.tsx` 안의 `Checkbox` | **넣는다**: 파일 안 함수와 스타일 2개를 지우고 옮긴 `@/components/form/Checkbox`를 쓴다 | 크기 24(`sizes.checkbox`와 같음)·테두리 1.5·반경 6·색·체크 아이콘이 공통 `Checkbox`와 똑같다. 모양 변화 없음 |
| `announcements`의 `FilterChoiceChips`와 `additionalQuestions/components/ChoiceChips` | **넣지 않는다** | 지금 `FilterSheet` 안에 따로 만든 칩은 없고 `FilterChoiceChips`로 나뉘어 있다. 필터 칩은 여러 개 고르기·외곽선 없는 연파랑, `ChoiceChips`는 하나 고르기·`compact`·`disabled`가 있어 모양과 동작이 다르다. `profile` → `additionalQuestions/ChoiceChips` import는 README가 허용하는 형태다 |
| 시트 손잡이 색 `#D9DEE5` | **넣는다**: `theme/colors.ts`에 `sheetHandleStatic: '#D9DEE5'`를 더하고 `BottomSheet`·`NotificationConsentSheet`가 쓴다 | 두 파일에 같은 색이 따로 적혀 있고 theme README 예외(지도·안내 그림)에 해당하지 않는다. 값은 그대로라 모양 변화 없음. 다른 시트 10여 개는 `colors.border`(#E1E5EC)를 쓰는데, 색을 하나로 맞추는 것은 디자인 결정이라 하지 않는다. 이름은 구현 중 바꿨다: `colors.sheetHandle`은 이미 끌어서 닫는 시트용(#D5D9E0, -708)으로 있다 |

## 할 일 — 파일 단위

`git mv`로 옮겨 이력을 남긴다.

- 이동(`src/features/onboarding/components/` → `src/components/form/`): `AmountField`, `Checkbox`, `CountField`, `DateField`, `FieldBox`, `OptionRow`, `RegionField`, `YesNoCards`. 같은 묶음끼리의 `./` import는 그대로 두고, `../dates`·`../format`, `BottomSheet` import만 고친다. 온보딩을 가리키는 주석만 고친다.
- 이동: `src/features/onboarding/components/BottomSheet.tsx` → `src/components/BottomSheet.tsx`. 손잡이 색을 `colors.sheetHandleStatic`으로, 설명 주석을 고친다.
- 이동: `src/features/onboarding/dates.ts` → `src/utils/dateInput.ts`, `src/features/onboarding/format.ts` → `src/utils/amount.ts`. 첫 줄 주석만 고친다.
- 새 파일 `src/utils/dateInput.test.ts`: `flow.test.ts`의 `날짜 입력` 블록을 그대로 옮긴다. `flow.test.ts`에서는 그 블록과 `./dates` import를 지운다.
- import만 고치는 파일:
  - `onboarding`: `ChildAddSheet`, `ChildList`, `QuestionInput`, `ExclusiveChoiceList`, `summary.ts`, `screens/OnboardingScreen.tsx`
  - `additionalQuestions`: `answers.ts`, `labels.ts`, `components/AdditionalQuestionSheet.tsx`, `HouseholdMemberQuestion.tsx`, `PeriodQuestion.tsx`, `QuestionFields.tsx`
  - `profile`: `profileRows.ts`, `components/AdditionalFieldInput.tsx`, `ChecklistInput.tsx`, `ProfileSaveConfirmSheet.tsx`, `screens/ProfileEditScreen.tsx`, `ProfileInfoScreen.tsx`, `ProfileSearchScreen.tsx` (화면 파일은 import 줄만 고친다)
  - `auth/screens/IdSignupScreen.tsx`, `PasswordLoginScreen.tsx`
  - `applicationRecord/components/ManualNoticeSteps.tsx`, `NoticeSearchStep.tsx`, `RecordItemStep.tsx`
  - `announcementDetail/components/eligibility/DirectCheckList.tsx`
- `src/features/auth/components/TermAgreementList.tsx`: 파일 안 `Checkbox`·`CHECKBOX_SIZE`·스타일 2개를 지우고 공통 `Checkbox`를 import한다.
- `src/features/notification/components/NotificationConsentSheet.tsx`: `HANDLE_COLOR` 상수를 지우고 `colors.sheetHandleStatic`을 쓴다.
- `src/theme/colors.ts`: `sheetHandleStatic` 추가.
- `src/components/ChoiceRow.tsx`: 주석 속 `OptionRow` 경로만 고친다.
- `src/components/README.md`: 「입력 칸(`form/`)」 절을 더해 8개와 쓰는 곳을 적고, 바텀시트 절에 `BottomSheet`를, 선택 컴포넌트 절의 `OptionRow` 경로를 고친다.
- `src/features/README.md`: 마지막 문단(「-719에서 `components/`로, `onboarding/dates.ts`는 -720에서 `utils/`로 옮긴다」)을 실제에 맞게 고친다. 기능 간 import 예시의 `onboarding/dates.ts`를 다른 예로 바꾸고, 끼워 쓰는 컴포넌트 예에 `onboarding`의 `QuestionInput`·`ChildAddSheet`를 더한다.
- `src/utils/README.md`: 고치지 않는다(예시만 있는 문서).
- `docs/result/frontend/S15P31A303-719-shared-input-components.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 의존성 설치 → `frontend`에서 `npm ci`.
- 남은 옛 경로 → `features/onboarding/components/(AmountField|BottomSheet|Checkbox|CountField|DateField|FieldBox|OptionRow|RegionField|YesNoCards)`, `onboarding/dates`, `onboarding/format`, `'../dates'`·`'./dates'`·`'../format'`·`'./format'`가 `src`에서 0건인지 grep.
- 경계·순환 → `npm run lint -- --no-cache` 통과.
- 나머지 → `npm run typecheck`, `npm run format:check`, `npm test`(옮긴 날짜 시험 포함).
- 화면 → `EXPO_PUBLIC_USE_MOCK=true`로 로컬 웹을 띄워 입력과 모양을 본다: 온보딩(날짜·금액·지역·예/아니오·자녀 추가 시트), 내 정보 수정(체크 줄·선택 줄·지역 시트·저장 확인 시트), 추가 질문 시트(날짜·금액·세대원), 아이디 가입·로그인(입력 칸), 신청 기록 등록(공고 검색·직접 입력 칸), 공고 상세 직접 확인 체크박스, 약관 동의 체크박스, 알림 동의 시트 손잡이. 확인하지 못한 화면은 결과 문서에 따로 적는다.

## 하지 않을 것

- 함수·컴포넌트 이름 변경, `dates` 안 중복 함수 정리(S15P31A303-720), 기능 폴더·식별자 이름 변경(S15P31A303-730).
- `ProfileEditScreen.tsx` 등 큰 화면 파일의 본문 수정(-720·-723이 다시 고친다).
- `ChoiceChips`·`FilterChoiceChips` 합치기, 다른 시트들의 손잡이 색 통일.
- 다른 세션이 맡은 파일: `src/app/**`, `features/auth/screens/TermScreen.tsx`, 저장 모듈(-722), `MockScenarioSwitcher`·`ScheduleLegend`(-724).

## 열린 질문

- 위 「결정」 1~4와 「같이 볼 것」 범위 제안을 그대로 진행해도 되는지.
