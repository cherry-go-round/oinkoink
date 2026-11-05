import { updateAnswer } from './flow';
import {
  buildStepRequest,
  type ProfileItem,
  type ProfileResponse,
  toOnboardingAnswers,
} from './profileMapping';
import type { Answer, OnboardingAnswers, OnboardingValues, QuestionId } from './types';

function answered<K extends QuestionId>(
  answers: OnboardingAnswers,
  id: K,
  value: OnboardingValues[K],
): OnboardingAnswers {
  return updateAnswer(answers, id, { status: 'answered', value } as Answer<OnboardingValues[K]>);
}

const skipped = { status: 'unknown' } as const;

/** U1 요청을 서버가 저장한 것처럼 U3 응답으로 만든다(왕복 확인용). */
function toProfile(
  requests: ReturnType<typeof buildStepRequest>[],
  childrenOverride?: ProfileResponse['children'],
): ProfileResponse {
  const items: ProfileItem[] = requests.flatMap((request) =>
    request.answers.map((input) => ({
      key: input.key,
      state: input.state,
      value: input.value ?? null,
    })),
  );
  const children =
    childrenOverride ??
    (requests.find((request) => request.children !== null)?.children ?? []).map((child, index) => ({
      personId: index + 1,
      birthDate: child.birthDate,
      fetus: child.residentTogether === undefined,
      residentTogether: child.residentTogether ?? null,
    }));
  return {
    onboardingCompleted: false,
    resumeStep: null,
    categories: [{ step: 0, items }],
    children,
  };
}

describe('U1 단계 저장 요청', () => {
  test('1단계: 거주지는 시·도·시·군·구 코드 두 키, 관계·인원은 서버 코드로 보낸다', () => {
    let answers = answered({}, 'birthDate', '1998-03-15');
    answers = answered(answers, 'residenceRegionCode', '11680');
    answers = updateAnswer(answers, 'moveInDate', skipped);
    answers = answered(answers, 'hasHouseholdMembers', true);
    answers = answered(answers, 'householdRelations', ['spouse', 'parent', 'other']);
    answers = answered(answers, 'householdCounts', { parent: 2 });
    answers = answered(answers, 'householdRole', 'head');

    expect(buildStepRequest(1, answers)).toEqual({
      answers: [
        { key: 'birth_date', state: 'ANSWERED', value: '1998-03-15' },
        { key: 'residence_sido', state: 'ANSWERED', value: '11000' },
        { key: 'residence_sigungu', state: 'ANSWERED', value: '11680' },
        { key: 'residence_move_in_date', state: 'UNKNOWN' },
        { key: 'has_co_registered_members', state: 'ANSWERED', value: true },
        { key: 'co_registered_relations', state: 'ANSWERED', value: ['SPOUSE', 'PARENT', 'OTHER'] },
        { key: 'co_registered_counts', state: 'ANSWERED', value: { PARENT: 2 } },
        { key: 'is_household_head', state: 'ANSWERED', value: true },
      ],
      children: null,
    });
  });

  test('묻지 않은 질문과 넘어간 질문의 후속은 보내지 않는다', () => {
    let answers = answered({}, 'isMarried', true);
    answers = answered(answers, 'marriageRegistration', { kind: 'engaged' });
    answers = updateAnswer(answers, 'spouseHasIncome', skipped);

    expect(buildStepRequest(3, answers).answers).toEqual([
      { key: 'is_married_or_engaged', state: 'ANSWERED', value: true },
      { key: 'is_engaged', state: 'ANSWERED', value: true },
      { key: 'spouse_has_income', state: 'UNKNOWN' },
    ]);
    expect(buildStepRequest(3, answered({}, 'isMarried', false)).answers).toEqual([
      { key: 'is_married_or_engaged', state: 'ANSWERED', value: false },
    ]);
  });

  test('없음 = 0, 해당 없음 = [], 청약통장 빈 칸은 그 키만 UNKNOWN', () => {
    let answers = answered({}, 'monthlyIncome', 0);
    answers = answered(answers, 'welfareStatuses', []);
    answers = answered(answers, 'disabledMembers', ['self']);
    answers = answered(answers, 'hasSubscription', true);
    answers = answered(answers, 'subscription', {
      joinDate: '2021-05-10',
      paymentCount: null,
      paymentAmount: 4800000,
    });

    expect(buildStepRequest(6, answers).answers).toContainEqual({
      key: 'applicant_monthly_income',
      state: 'ANSWERED',
      value: 0,
    });
    expect(buildStepRequest(7, answers).answers).toEqual([
      { key: 'welfare_qualifications', state: 'ANSWERED', value: [] },
      { key: 'registered_disabled_relations', state: 'ANSWERED', value: ['SELF'] },
    ]);
    expect(buildStepRequest(8, answers).answers).toEqual([
      { key: 'has_subscription_account', state: 'ANSWERED', value: true },
      { key: 'subscription_join_date', state: 'ANSWERED', value: '2021-05-10' },
      { key: 'subscription_payment_count', state: 'UNKNOWN' },
      { key: 'subscription_payment_amount', state: 'ANSWERED', value: 4800000 },
    ]);
  });

  test('4단계: 자녀 목록 전체를 보내고, 태아는 같은 세대 여부를 빼며, 자녀 없음이면 빈 목록이다', () => {
    let answers = answered({}, 'hasChildren', true);
    answers = answered(answers, 'children', [
      { id: 'a', date: '2020-03-12', isSameHousehold: true },
      { id: 'b', date: '2027-02-20', isSameHousehold: null },
    ]);

    expect(buildStepRequest(4, answers)).toEqual({
      answers: [{ key: 'has_children', state: 'ANSWERED', value: true }],
      children: [{ birthDate: '2020-03-12', residentTogether: true }, { birthDate: '2027-02-20' }],
    });
    expect(buildStepRequest(4, answered({}, 'hasChildren', false)).children).toEqual([]);
  });
});

describe('U3 → 화면 답', () => {
  test('저장한 답을 그대로 되돌린다(왕복)', () => {
    let answers = answered({}, 'birthDate', '1998-03-15');
    answers = answered(answers, 'residenceRegionCode', '11680');
    answers = updateAnswer(answers, 'moveInDate', skipped);
    answers = answered(answers, 'hasHouseholdMembers', true);
    answers = answered(answers, 'householdRelations', ['spouse', 'parent']);
    answers = answered(answers, 'householdCounts', { parent: 2 });
    answers = answered(answers, 'householdRole', 'member');
    answers = answered(answers, 'isMarried', true);
    answers = answered(answers, 'marriageRegistration', { kind: 'registered', date: '2025-05-20' });
    answers = answered(answers, 'spouseHasIncome', true);
    answers = answered(answers, 'spouseMonthlyIncome', 2000000);
    answers = answered(answers, 'hasChildren', true);
    answers = answered(answers, 'children', [
      { id: 'child-1', date: '2020-03-12', isSameHousehold: true },
      { id: 'child-2', date: '2027-02-20', isSameHousehold: null },
    ]);
    answers = answered(answers, 'monthlyIncome', 0);
    answers = answered(answers, 'welfareStatuses', ['livelihood', 'nearPoverty']);
    answers = answered(answers, 'hasSubscription', true);
    answers = answered(answers, 'subscription', {
      joinDate: null,
      paymentCount: 24,
      paymentAmount: null,
    });
    const requests = [1, 2, 3, 4, 5, 6, 7, 8].map((step) => buildStepRequest(step, answers));

    const restored = toOnboardingAnswers(toProfile(requests));

    for (const id of [
      'birthDate',
      'residenceRegionCode',
      'moveInDate',
      'householdRelations',
      'householdCounts',
      'householdRole',
      'marriageRegistration',
      'spouseMonthlyIncome',
      'children',
      'monthlyIncome',
      'welfareStatuses',
      'subscription',
    ] as const) {
      expect([id, restored[id]]).toEqual([id, answers[id]]);
    }
  });

  test('미입력은 키가 없고, 해당 없음·모름은 그 상태로 남는다', () => {
    const restored = toOnboardingAnswers({
      onboardingCompleted: false,
      resumeStep: 2,
      categories: [
        {
          step: 1,
          items: [
            { key: 'birth_date', state: 'NOT_ANSWERED', value: null },
            { key: 'residence_move_in_date', state: 'UNKNOWN', value: null },
            { key: 'co_registered_counts', state: 'NOT_APPLICABLE', value: null },
          ],
        },
      ],
      children: [],
    });

    expect(restored).not.toHaveProperty('birthDate');
    expect(restored.moveInDate).toEqual({ status: 'unknown' });
    expect(restored.householdCounts).toEqual({ status: 'notApplicable' });
  });
});
