# S15P31A303-331 — 온보딩 프로필 저장 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-331](https://ssafy.atlassian.net/browse/S15P31A303-331)
- 브랜치: `feat/S15P31A303-331-onboarding-save-api`
- 기준: [FE-BE API 명세](../../api/notice-analysis-api.md) U1 단계 저장·U2 완료·U3 내 프로필(S15P31A303-281, develop 머지)
- 완료 기준:
  - [ ] 단계마다 서버에 저장되고, 앱을 다시 열면 마지막 단계부터 이어진다
  - [ ] 없음 = 0, 모름 = 모름 상태값, 건너뛰기 = 저장 안 함으로 전달된다
  - [ ] 저장 실패를 저장 완료로 표시하지 않는다(COM-04)
  - [ ] 완료 처리 후 판정 상태 '프로필 없음'이 풀린다

## 왜 필요한가

온보딩 화면(S15P31A303-329·-330)은 답을 앱 메모리에만 둔다. 앱을 껐다 켜면 사라지고 서버에는 프로필이 없다. 서버 U1~U3가 생겼으니 같은 함수 이름(`getOnboardingDraft`·`saveOnboardingDraft`·`completeOnboarding`)의 본문을 실제 호출로 바꾼다.

## 할 일 — 파일 단위

- `src/features/onboarding/profileMapping.ts`(+ 테스트): 화면 답 ↔ 서버 키·값 변환
  - 단계마다 보낼 답 목록을 만든다. `answered` → `ANSWERED` + 값, `unknown` → `UNKNOWN`. `notApplicable`·미입력은 보내지 않는다(서버가 정한다).
  - 키 대응(아래 표). 코드는 서버 대문자 코드(`SPOUSE`, `LIVELIHOOD`, `NEAR_POOR` 등)로 바꾼다.
  - U3 응답(`categories[].items`·`children`)을 화면 답으로 되돌린다. `NOT_ANSWERED`는 미입력, `NOT_APPLICABLE`은 해당 없음.

| 화면 질문 | 서버 키 |
| --- | --- |
| 1-1·1-2·1-3 | `birth_date`, `residence_sido`·`residence_sigungu`(한 질문 → 두 키), `residence_move_in_date` |
| 1-4·1-4-1·1-4-2·1-5 | `has_co_registered_members`, `co_registered_relations`, `co_registered_counts`(`{"PARENT": 2}`), `is_household_head`(세대주 = true) |
| 2단계 | `is_university_student`, `is_job_seeker`, `graduation_date` |
| 3단계 | `is_married_or_engaged`, `is_engaged` + `marriage_date`(예비부부면 `is_engaged: true`만), `spouse_has_income`, `spouse_monthly_income` |
| 4단계 | `has_children` + `children[]`(`birthDate`, 출생한 자녀만 `residentTogether`) |
| 5단계 | `owns_house`, `household_member_owns_house` |
| 6단계 | `applicant_monthly_income`(소득 없음 = 0), `applicant_total_assets`, `owns_car`, `applicant_car_value` |
| 7단계 | `welfare_qualifications`, `registered_disabled_relations`(해당 없음·없음 = `[]`) |
| 8단계 | `has_subscription_account`, `subscription_join_date`·`subscription_payment_count`·`subscription_payment_amount`(비운 칸은 그 키만 `UNKNOWN`) |

- `src/features/onboarding/api.ts`: 함수 이름·타입은 두고 본문을 바꾼다.
  - `saveOnboardingStep(step, answers)` → U1 `PUT /members/me/onboarding/steps/{step}`
  - `getOnboardingDraft()` → U3 `GET /members/me/profile`에서 답과 이어갈 화면(`resumeStep`의 첫 미입력 질문, `null`이면 최종 확인)을 만든다.
  - `completeOnboarding()` → U2 `POST /members/me/onboarding/complete`
- `src/features/onboarding/hooks/useOnboardingAnswers.ts`: 질문마다 메모리에 저장하던 것을 **단계를 마칠 때 서버 저장**으로 바꾼다.
  - 다음 화면이 다른 단계(또는 최종 확인)면 그 단계 답을 U1으로 보낸다. 성공해야 다음 화면으로 간다.
  - 같은 단계 안에서는 화면 상태에만 둔다.
  - 처음 열 때 U3로 불러와 이어간다. 불러오는 동안은 화면을 그리지 않고, 실패하면 다시 시도할 수 있게 한다.
- `src/features/onboarding/screens/OnboardingScreen.tsx`: 저장 중엔 '다음'을 막고, 실패하면 화면에 머물며 원인별 안내를 보여 준다. U2가 409(`ONBOARDING_INCOMPLETE`)면 이어서 답할 단계로 보낸다.
- `src/features/onboarding/saveErrors.ts`(+ 테스트): 실패 원인별 안내(사용자 결정으로 추가)
  - 서버에 닿지 못함 → "인터넷 연결을 확인하고 다시 눌러 주세요."
  - 값 거부(400) → "입력한 값을 저장할 수 없어요. 값을 확인해 주세요."
  - 그 밖 → "저장하지 못했어요. 다시 시도해 주세요."
  - 연속 2번 실패하면 '나중에 이어서 하기'를 보여 주고, 누르면 Home으로 간다. 저장된 단계까지는 다음 온보딩에서 이어진다.
- `src/api/mocks/index.ts`·`src/features/onboarding/mocks.ts`: mock 모드용 U1~U3 응답(메모리에 저장하고 U3 모양으로 돌려준다).
- `src/features/auth/AuthProvider.tsx`·`api.ts`: 앱을 다시 켤 때 U3 `onboardingCompleted`로 온보딩을 이어 보낸다(실서버 확인 중 추가).

## 검증 — 단계 → 확인 방법

- 변환 테스트 → `npm test` (키 대응, 소득 없음 0, 해당 없음 `[]`, 예비부부, 청약통장 빈 칸, U3 → 화면 답 왕복)
- `npm run typecheck`, `npm run lint`, `npm run format:check`
- mock 웹: 단계 이동·저장 실패 흉내·이어하기·완료
- 실서버(개발 서버, QA 테스트 계정): 단계 저장 → 앱 다시 열기 → 이어짐, 완료 → U3 `onboardingCompleted: true`
  - '프로필 없음' 해제는 판정 입력 전환(S15P31A303-402)이 끝나야 화면에서 보인다. 이번에는 U2 성공과 U3 `onboardingCompleted`까지 확인하고, 판정 화면 확인은 -402 이후로 남긴다.

## 하지 않을 것

- 11 내 정보 화면(프로필 조회·수정, S15P31A303-244)
- 공고 추가 질문 저장(S15P31A303-309)
- 온보딩 문구·디자인 점검(사용자가 따로 수정 티켓으로 진행)

## 열린 질문

- 없음. 거주지(1-2)는 **지역 코드**로 보낸다(사용자 결정): `residence_sido` = 시·도 코드(예: `11000`), `residence_sigungu` = 시·군·구 코드(예: `11680`). 코드는 홈 지역 사전(`regions.json`)과 같다.
