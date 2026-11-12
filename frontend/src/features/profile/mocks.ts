// mock 모드의 내 정보. 앱이 켜져 있는 동안 메모리에 저장한다.
// 온보딩 mock(U3)은 답한 값만 돌려줘 새 회원의 온보딩을 비워 두므로, 내 정보 예시는 여기 따로 둔다.
// 서버의 후속 질문 정리는 흉내 내지 않고, 보내지 않은 답은 해당 없음으로 둔다.

import type { ProfileItem, ProfileItemState } from '@/features/onboarding/profileMapping';

import type { MyProfile, SaveProfileSectionRequest } from './types';

function answered(key: string, value: unknown): ProfileItem {
  return { key, state: 'ANSWERED', value };
}

function emptyItem(key: string, state: ProfileItemState): ProfileItem {
  return { key, state, value: null };
}

let profile: MyProfile = {
  onboardingCompleted: true,
  resumeStep: null,
  categories: [
    {
      step: 1,
      items: [
        answered('birth_date', '1998-03-15'),
        answered('residence_sido', '11000'),
        answered('residence_sigungu', '11680'),
        emptyItem('residence_move_in_date', 'UNKNOWN'),
        answered('has_co_registered_members', true),
        answered('co_registered_relations', ['PARENT']),
        answered('co_registered_counts', { PARENT: 1 }),
        answered('is_household_head', false),
      ],
    },
    {
      step: 2,
      items: [
        answered('is_university_student', false),
        answered('is_job_seeker', false),
        answered('graduation_date', '2025-02-20'),
      ],
    },
    {
      step: 3,
      items: [
        answered('is_married_or_engaged', false),
        emptyItem('is_engaged', 'NOT_APPLICABLE'),
        emptyItem('marriage_date', 'NOT_APPLICABLE'),
        emptyItem('spouse_has_income', 'NOT_APPLICABLE'),
        emptyItem('spouse_monthly_income', 'NOT_APPLICABLE'),
      ],
    },
    { step: 4, items: [answered('has_children', false)] },
    {
      step: 5,
      items: [
        answered('owns_house', false),
        emptyItem('household_member_owns_house', 'NOT_ANSWERED'),
      ],
    },
    {
      step: 6,
      items: [
        answered('applicant_monthly_income', 2500000),
        emptyItem('applicant_total_assets', 'UNKNOWN'),
        answered('owns_car', false),
        emptyItem('applicant_car_value', 'NOT_APPLICABLE'),
      ],
    },
    {
      step: 7,
      items: [
        // 서버는 「해당 없음」을 빈 목록이 아니라 해당 없음 상태로 준다.
        emptyItem('welfare_qualifications', 'NOT_APPLICABLE'),
        answered('registered_disabled_relations', []),
      ],
    },
    {
      step: 8,
      items: [
        answered('has_subscription_account', true),
        answered('subscription_join_date', '2021-03-10'),
        answered('subscription_payment_count', 24),
        emptyItem('subscription_payment_amount', 'UNKNOWN'),
      ],
    },
  ],
  children: [],
  noticeAnswers: [],
  additionalAnswers: [
    answered('workplace_sido', '11000'),
    answered('workplace_sigungu', '11440'),
    answered('is_sme_worker', true),
    answered('last_national_rental_contract_date', '2022-04-01'),
    answered('co_registered_parents_monthly_income', 4200000),
    emptyItem('co_registered_parents_total_assets', 'UNKNOWN'),
    answered('co_registered_parents_car_value', 12000000),
    answered('parents_recipient_status', []),
    answered('is_national_merit', false),
    answered('is_independence_merit', false),
    answered('is_returned_pow', false),
    answered('is_long_term_discharged_veteran', false),
    answered('is_injured_discharged_veteran', false),
  ],
};

export function getMockMyProfile(): MyProfile {
  return profile;
}

export function saveMockProfileSection(step: number, request: SaveProfileSectionRequest) {
  const sentItems = new Map(request.answers.map((input) => [input.key, input]));
  const additionalKeys = new Set(request.additionalAnswers.map((input) => input.key));
  const additionalItems: ProfileItem[] = request.additionalAnswers.map((input) => ({
    key: input.key,
    state: input.state,
    value: input.value ?? null,
  }));
  profile = {
    ...profile,
    categories: profile.categories.map((category) =>
      category.step !== step
        ? category
        : {
            ...category,
            items: category.items.map((item) => {
              const sent = sentItems.get(item.key);
              if (sent !== undefined) {
                return { key: item.key, state: sent.state, value: sent.value ?? null };
              }
              return item.state === 'NOT_ANSWERED' ? item : emptyItem(item.key, 'NOT_APPLICABLE');
            }),
          },
    ),
    children:
      request.children === null
        ? profile.children
        : request.children.map((child, index) => ({
            personId: index + 1,
            birthDate: child.birthDate,
            fetus: child.residentTogether === undefined,
            residentTogether: child.residentTogether ?? null,
          })),
    additionalAnswers: [
      ...(profile.additionalAnswers ?? []).filter((item) => !additionalKeys.has(item.key)),
      ...additionalItems,
    ],
  };
  return profile;
}
