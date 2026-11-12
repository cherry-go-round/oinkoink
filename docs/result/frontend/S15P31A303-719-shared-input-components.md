# S15P31A303-719 — 여러 기능이 쓰는 입력 칸을 공통 컴포넌트로 옮기기

## 1. 머리말

- 티켓: [S15P31A303-719](https://ssafy.atlassian.net/browse/S15P31A303-719)
- 브랜치: `refactor/S15P31A303-719-shared-input-components`
- 계획서: [S15P31A303-719-shared-input-components.md](../../plan/frontend/S15P31A303-719-shared-input-components.md)
- 한 줄 요약: `onboarding/components`에서 다른 기능이 쓰던 입력 칸 8개와 바텀시트를 `src/components`로, 그 칸이 쓰던 날짜·금액 표기 모듈을 `src/utils`로 옮겼다. 화면 동작과 모양은 그대로다.

## 2. 구조

| 전 | 후 |
| --- | --- |
| `features/onboarding/components/{AmountField,Checkbox,CountField,DateField,FieldBox,OptionRow,RegionField,YesNoCards}.tsx` | `components/form/` 같은 이름 |
| `features/onboarding/components/BottomSheet.tsx` | `components/BottomSheet.tsx` |
| `features/onboarding/dates.ts` | `utils/dateInput.ts` |
| `features/onboarding/format.ts` | `utils/amount.ts` |
| `features/onboarding/flow.test.ts`의 「날짜 입력」 블록 | `utils/dateInput.test.ts` |

- `onboarding/components`에 남은 것(9개): `ChildAddSheet`, `ChildList`, `CountStepperRow`, `ExclusiveChoiceList`, `HouseholdScopeGuide`, `InfoCard`, `OnboardingProgress`, `QuestionInput`, `ReviewSummary`.
- `profile`·`additionalQuestions`·`auth`·`applicationRecord`·`announcementDetail`이 `onboarding/components`에서 가져오는 것은 `QuestionInput`(profile 1곳)·`ChildAddSheet`(additionalQuestions 1곳)만 남았다.
- import 경로만 바꾼 파일: `onboarding` 6개, `additionalQuestions` 6개, `profile` 7개, `auth/screens` 2개, `applicationRecord` 3개, `announcementDetail` 1개.
- 같이 정리한 것: `auth/components/TermAgreementList.tsx`(파일 안 `Checkbox` 삭제), `theme/colors.ts`(`sheetHandleStatic` 추가), `notification/components/NotificationConsentSheet.tsx`(손잡이 색 상수 삭제), `components/ChoiceRow.tsx`(주석 경로).
- 문서: `components/README.md`(입력 칸 `form/` 절, `BottomSheet` 설명, `OptionRow` 경로), `features/README.md`(기능 간 import 예시와 옮긴 것 안내).

## 3. 코드

- **옮긴 것과 남긴 것(사용자 결정 11/12):**
  - 다른 기능이 쓰는 것을 379ba4fc 기준으로 다시 세니 11개였다. 점검(82ec70a1) 때 목록에 있던 `InfoCard`는 이제 온보딩 안에서만 쓴다. 그래서 `InfoCard`는 남겼다.
  - `ChildAddSheet`·`QuestionInput`은 남겼다. 온보딩 질문 정의(`questions`)·답 타입(`types`)을 쓰고, `QuestionInput`은 온보딩 전용 `ChildList`·`CountStepperRow`·`ExclusiveChoiceList`도 쓴다. 옮기면 이것들까지 공통 폴더로 나와야 한다. `features/README.md`의 「다른 화면 안에 끼워 쓰도록 만든 컴포넌트」 예에 둘을 더했다.
- **배치:** 서로를 부품으로 쓰는 입력 칸 8개는 `components/form/`에 모았다. 같은 묶음끼리는 `./FieldBox`처럼 상대 경로를 그대로 쓴다. 시트 틀 `BottomSheet`는 입력 칸이 아니라서 `SheetModal` 옆(`components/`)에 두었다.
- **`BottomSheet` 이름:** 바꾸지 않았다. 주석을 「손잡이·제목이 있는 기본 바텀시트. 뒤 막과 움직임은 `SheetModal`이 맡는다」로 고쳤다.
- **날짜·금액 모듈:** 함수 이름·본문은 그대로 옮겼다. 맨 위 파일 설명 주석의 「온보딩」만 실제 쓰임에 맞게 고쳤다. `utils/date.ts`와 합치지 않은 이유는 -720이 정리할 중복 함수(`getTodayDateKey`, `formatDotDate`)가 한 파일에 섞이지 않게 하기 위해서다. `getTodayDateKey` 주석의 「온보딩 값 검사에만 쓴다」는 이미 사실과 다르지만, 이 함수는 -720에서 정리하므로 손대지 않았다.
- **시트 손잡이 색:** 계획서에서는 `colors.sheetHandle`이라는 이름을 제안했다. 그런데 이 이름은 이미 끌어서 닫는 시트용(`#D5D9E0`, -708, `SheetModal`이 사용)으로 있었다. 그래서 `sheetHandleStatic: '#D9DEE5'`(끌지 않는 시트의 손잡이)로 더했다. 값이 같아 화면은 그대로다. 계획서도 이 이름으로 고쳤다.
- **약관 체크박스:** `TermAgreementList` 안의 체크박스는 크기 24(`sizes.checkbox`)·테두리 1.5·반경 6·색·체크 아이콘(16)이 공통 `Checkbox`와 같았다. 파일 안 함수·스타일 2개·상수, 쓰지 않게 된 `Icon`·`radius` import를 지우고 `@/components/form/Checkbox`를 쓴다. 차이는 체크 안 됐을 때 `null` 대신 `false`를 그리는 것뿐이라 화면에는 같다.
- **import 순서:** 바뀐 import는 기존 묶음 순서(패키지 → `@/` 알파벳 순 → 상대 경로)에 맞춰 옮겼다. 화면 파일(`ProfileEditScreen` 등)은 import 줄만 바뀌었다.

## 4. 검증 결과

`frontend/`에서 `origin/develop` 379ba4fc 기준으로 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` | 성공 |
| 옛 경로 grep(`onboarding/components/<옮긴 9개>`, `onboarding/dates`, `onboarding/format`, `'./dates'`·`'../dates'`·`'./format'`·`'../format'`) | 코드 0건. `features/README.md`에서 「옮겼다」는 안내 문장에만 남음 |
| `npm run lint -- --no-cache` | 성공(오류·경고 0). `components/form`이 `features`를 가져오지 않는지 경계 규칙 포함 |
| `npm run typecheck` | 성공 |
| `npm run format:check` | 성공(처음엔 경로가 짧아진 4개 파일이 걸려 `prettier --write`로 맞춤) |
| `npm test` | 75개 스위트, 893개 테스트 통과(`utils/dateInput.test.ts` 포함. 옮기기 전과 개수 같음) |

로컬 웹(`npm run start -- --web --port 8719`, `EXPO_PUBLIC_USE_MOCK=true`, 375×812)에서 본 것:

| 화면 | 확인한 것 | 결과 |
| --- | --- | --- |
| 아이디 로그인 | `FieldBox` 아이디·비밀번호 칸 입력 | 정상 |
| 약관 동의 | 공통 `Checkbox`로 바꾼 체크박스 그리기·체크(남색 + 흰 체크)·전체 동의 | 정상 |
| 아이디 가입 | 아이디·비밀번호·확인 칸 입력, 「사용할 수 있는 아이디예요」 | 정상 |
| 온보딩 | 생년월일 `19980315` → `1998.03.15`, 지역 칸 → 시·도 시트(`BottomSheet`, 손잡이 rgb(217,222,229)=#D9DEE5) → 서울·강남구 선택, 예/아니오 카드(마스코트·체크 아이콘), 선택 줄 복수 선택(체크박스), 금액 `2500000` → `2,500,000`·「250만원」, 자녀 추가 시트(날짜 `2020.03.12`·같은 세대) → 목록 「만 6세」, 최종 확인 「1998.03.15」「월 250만원」, 저장 뒤 홈 이동 | 정상 |
| 내 정보 수정 1단계 | 날짜·지역 칸, 「잘 모르겠어요」 체크 줄, 예/아니오 칩, 저장 → 저장 확인 시트(`BottomSheet`) | 정상 |
| 내 정보 수정 6단계 | 금액 칸 3개(「250만원」「420만원」「1,200만원」) | 정상 |
| 신청 기록 등록 | 공고 검색 칸·검색 결과, 직접 입력 칸 4개·상태 선택 시트, 검색 경로 2단계 항목 칸 | 정상 |
| 알림 동의 시트 | 직접 입력 기록 등록 뒤 뜸. 손잡이 36×4 rgb(217,222,229) | 정상(색 그대로) |
| 공고 상세 내 분석 | 결격 사유 직접 확인 체크박스 누름 → 체크 표시 | 정상 |
| 추가 질문 시트 | 전입일 날짜 칸 `2020.01.01`, 납입 횟수 칸, 근무지 지역 칸 | 정상 |

- 콘솔 오류: 없음.
- 한글은 브라우저 도구로 입력이 들어가지 않아(도구 IME 문제) 검색어는 영문 「LH」로 확인했다.
- 생략·실행 불가 항목과 이유:
  - 추가 질문 시트의 세대원 질문(`HouseholdMemberQuestion`)과 기간 질문(`PeriodQuestion`), 내 정보 수정의 체크리스트 입력(`ChecklistInput`)은 해당 질문이 나오는 mock 경로를 찾지 못해 화면으로 보지 못했다. import 경로만 바뀌었고 typecheck·lint로 확인했다.
  - Android 기기·에뮬레이터 확인과 CI의 `npx expo export --platform android`는 하지 않았다. 바뀐 것은 파일 위치와 import 경로이고 웹 번들과 typecheck로 확인했다.
- 최신 기준 브랜치 반영 여부: 코드 커밋 뒤 `origin/develop` eae982df(-545 AI 평가, -710 공고 모션, -716 일정 탭)로 rebase했다.
  - `theme/colors.ts`에서 충돌이 났다. 두 쪽 모두 `sheetHandle` 줄 바로 아래에 한 줄씩 더했기 때문이다(-710의 `skeleton`, 이 티켓의 `sheetHandleStatic`). 두 줄을 모두 남겼다.
  - 새로 들어온 코드에 옛 경로 import는 없다(grep 0건). 의존성 변경도 없다.
  - rebase 뒤 다시 돌린 결과는 아래 표와 같다. 화면 확인은 rebase 전 상태에서 했다. rebase로 바뀐 것은 다른 티켓 파일과 `colors.ts` 한 줄뿐이다.

| rebase 뒤 명령 | 결과 |
| --- | --- |
| `npm run lint -- --no-cache` | 성공 |
| `npm run typecheck` | 성공 |
| `npm run format:check` | 성공 |
| `npm test` | 77개 스위트, 896개 테스트 통과(develop에서 시험이 늘어남) |

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 다른 세션 티켓과 겹칠 수 있는 파일:
    - -720(중복 함수 정리)은 `onboarding/dates`가 아니라 `utils/dateInput.ts`를 고쳐야 한다. `getTodayDateKey`·`formatDotDate`를 쓰는 곳도 이제 `@/utils/dateInput`을 import한다.
    - -720·-723이 고칠 `ProfileEditScreen.tsx`에서는 import 3줄이 바뀌었다.
    - `NotificationConsentSheet.tsx`에서는 상수 한 줄과 스타일 한 줄이 바뀌었다(-722는 저장 모듈과 훅만 고친다).
  - `features/README.md`의 「`announcements/receipt.ts`는 -720에서 `utils/`로 옮긴다」는 -720 범위 그대로 두었다.
  - `ChoiceChips`·`FilterChoiceChips`는 합치지 않았다(하나 고르기·여러 개 고르기로 모양과 동작이 다르다). 다른 시트 10여 개의 손잡이 색(`colors.border`)도 그대로다.
- 전달 상태: 커밋 2개(코드, 문서)를 `origin/develop` eae982df 위에 올려 push했다. MR 생성과 머지는 사람이 한다. 로컬 `.claude/launch.json`(웹 확인용)은 커밋하지 않았다.
