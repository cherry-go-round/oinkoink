import { updateAnswer } from './flow';
import { listSummarySections } from './summary';
import type { Answer, OnboardingAnswers, OnboardingValues, QuestionId } from './types';

const TODAY = '2026-11-04';

function answered<K extends QuestionId>(
  answers: OnboardingAnswers,
  id: K,
  value: OnboardingValues[K],
): OnboardingAnswers {
  return updateAnswer(answers, id, { status: 'answered', value } as Answer<OnboardingValues[K]>);
}

/** Figma `ON 9` 예시와 같은 답 */
function buildExampleAnswers(): OnboardingAnswers {
  let answers: OnboardingAnswers = {};
  answers = answered(answers, 'birthDate', '1998-03-15');
  answers = answered(answers, 'residenceRegionCode', '11680');
  answers = answered(answers, 'moveInDate', '2023-04-01');
  answers = answered(answers, 'hasHouseholdMembers', true);
  answers = answered(answers, 'householdRelations', ['spouse', 'child', 'parent', 'grandparent']);
  answers = answered(answers, 'householdCounts', { parent: 2, grandparent: 1 });
  answers = answered(answers, 'householdRole', 'head');
  answers = answered(answers, 'isCollegeStudent', false);
  answers = answered(answers, 'isJobSeeker', true);
  answers = answered(answers, 'lastSchoolEndDate', '2025-02-20');
  answers = answered(answers, 'isMarried', true);
  answers = answered(answers, 'marriageRegistration', { kind: 'registered', date: '2025-05-20' });
  answers = answered(answers, 'spouseHasIncome', true);
  answers = answered(answers, 'spouseMonthlyIncome', 2000000);
  answers = answered(answers, 'hasChildren', true);
  answers = answered(answers, 'children', [
    { id: 'a', date: '2020-03-12', isSameHousehold: true },
    { id: 'b', date: '2027-02-20', isSameHousehold: null },
  ]);
  answers = answered(answers, 'ownsHouse', false);
  answers = answered(answers, 'householdOwnsHouse', false);
  answers = answered(answers, 'monthlyIncome', 2500000);
  answers = answered(answers, 'totalAssets', 80000000);
  answers = answered(answers, 'hasCar', false);
  answers = answered(answers, 'welfareStatuses', []);
  answers = answered(answers, 'disabledMembers', []);
  answers = updateAnswer(answers, 'hasSubscription', { status: 'unknown' });
  return answers;
}

describe('최종 확인 요약', () => {
  test('Figma 예시와 같은 문구를 만든다', () => {
    const texts = listSummarySections(buildExampleAnswers(), TODAY).map(
      (section) => `${section.title}: ${section.text}`,
    );

    expect(texts).toEqual([
      '기본 정보: 1998.03.15 · 서울 강남구 · 2023.04.01 전입 · 배우자·자녀·부모 2명·조부모 1명과 등록 · 세대주',
      '학업·취업 상태: 대학생 아님 · 취업준비생 · 2025.02 졸업·중퇴',
      '혼인: 기혼 · 2025.05.20 신고 · 배우자 월 200만원',
      '자녀: 자녀 2명 (태아 1명 포함)',
      '주택: 본인 보유 없음 · 세대원 보유 없음',
      '소득·자산: 월 250만원 · 총자산 8,000만원 · 자동차 없음',
      '복지·우선공급: 해당 없음 · 등록 장애인 없음',
      '청약통장: 입력 안 함',
    ]);
  });

  test('넘긴 질문이 있는 영역만 확인 필요로 표시한다', () => {
    const sections = listSummarySections(buildExampleAnswers(), TODAY);

    expect(
      sections.filter((section) => section.hasUnknown).map((section) => section.title),
    ).toEqual(['청약통장']);
  });

  test('넘긴 값과 청약통장 빈 칸은 적지 않고, 소득 없음·예비부부는 구분해 적는다', () => {
    let answers = buildExampleAnswers();
    answers = updateAnswer(answers, 'moveInDate', { status: 'unknown' });
    answers = answered(answers, 'marriageRegistration', { kind: 'engaged' });
    answers = answered(answers, 'monthlyIncome', 0);
    answers = answered(answers, 'hasSubscription', true);
    answers = answered(answers, 'subscription', {
      joinDate: '2021-05-10',
      paymentCount: 24,
      paymentAmount: null,
    });
    const byTitle = Object.fromEntries(
      listSummarySections(answers, TODAY).map((section) => [section.title, section]),
    );

    expect(byTitle['기본 정보'].text).toBe(
      '1998.03.15 · 서울 강남구 · 배우자·자녀·부모 2명·조부모 1명과 등록 · 세대주',
    );
    expect(byTitle['기본 정보'].hasUnknown).toBe(true);
    expect(byTitle['혼인'].text).toBe('예비부부 · 배우자 월 200만원');
    expect(byTitle['소득·자산'].text).toBe('소득 없음 · 총자산 8,000만원 · 자동차 없음');
    expect(byTitle['청약통장'].text).toBe('2021.05.10 가입 · 24회');
    expect(byTitle['청약통장'].hasUnknown).toBe(true);
  });

  test('혼자 등록·미혼이면 그렇게 적고 세대원 주택은 빼고 적는다', () => {
    let answers = buildExampleAnswers();
    answers = answered(answers, 'hasHouseholdMembers', false);
    answers = answered(answers, 'isMarried', false);
    const byTitle = Object.fromEntries(
      listSummarySections(answers, TODAY).map((section) => [section.title, section.text]),
    );

    expect(byTitle['기본 정보']).toBe(
      '1998.03.15 · 서울 강남구 · 2023.04.01 전입 · 혼자 등록 · 세대주',
    );
    expect(byTitle['혼인']).toBe('미혼');
    expect(byTitle['주택']).toBe('본인 보유 없음');
  });
});
