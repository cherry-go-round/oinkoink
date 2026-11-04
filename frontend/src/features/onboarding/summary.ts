// 최종 확인(Figma `ON 9`) 영역별 요약 문구. 답에서만 만들고 화면 상태는 보지 않는다.

import { findRegionByCode } from '@/features/home/regionData';

import { formatDotDate, isFutureDate } from './dates';
import { formatManWon } from './format';
import {
  DISABLED_MEMBER_LABELS,
  isCountedRelation,
  RELATION_LABELS,
  RELATION_ORDER,
  WELFARE_LABELS,
} from './questions';
import type { Answer, OnboardingAnswers, OnboardingValues, QuestionId } from './types';

export interface SummarySection {
  step: number;
  title: string;
  text: string;
  /** '잘 모르겠어요'로 넘긴 값이 있다 */
  hasUnknown: boolean;
}

/** 넘긴 질문을 요약에 적을 때 쓰는 이름. 예: '전입일 확인 전' */
const UNKNOWN_LABELS: Partial<Record<QuestionId, string>> = {
  moveInDate: '전입일',
  hasHouseholdMembers: '함께 등록된 사람',
  householdRelations: '함께 등록된 사람',
  householdCounts: '인원',
  householdRole: '세대주 여부',
  lastSchoolEndDate: '졸업·중퇴일',
  marriageRegistration: '혼인신고일',
  spouseHasIncome: '배우자 소득',
  spouseMonthlyIncome: '배우자 소득',
  householdOwnsHouse: '세대원 주택',
  monthlyIncome: '소득',
  totalAssets: '총자산',
  carValue: '자동차가액',
  welfareStatuses: '복지 자격',
  disabledMembers: '등록 장애인',
  // 청약통장 영역은 넘기면 영역 전체가 '확인 전'이라 이름을 붙이지 않는다.
};

const UNKNOWN_TEXT = '확인 전';

/** 받침이 있으면 '과', 없으면 '와'. 예: '부모 2명과', '배우자와' */
function withAnd(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? '과' : '와'}`;
}

/** 요약을 만드는 동안 '확인 전' 여부를 함께 모은다. */
class SectionBuilder {
  parts: string[] = [];
  hasUnknown = false;

  constructor(private readonly answers: OnboardingAnswers) {}

  /** 답한 값이면 format으로 한 조각을 더하고, 넘긴 값이면 '<이름> 확인 전'을 더한다. 묻지 않은 값은 건너뛴다. */
  add<K extends QuestionId>(id: K, format: (value: OnboardingValues[K]) => string | null) {
    const answer = this.answers[id] as Answer<OnboardingValues[K]> | undefined;
    if (answer?.status === 'answered') {
      const text = format(answer.value);
      if (text !== null) {
        this.parts.push(text);
      }
    } else if (answer?.status === 'unknown') {
      this.hasUnknown = true;
      const label = UNKNOWN_LABELS[id];
      if (label !== undefined && !this.parts.includes(`${label} ${UNKNOWN_TEXT}`)) {
        this.parts.push(`${label} ${UNKNOWN_TEXT}`);
      }
    }
  }

  build(step: number, title: string): SummarySection {
    return {
      step,
      title,
      text: this.parts.length > 0 ? this.parts.join(' · ') : UNKNOWN_TEXT,
      hasUnknown: this.hasUnknown || this.parts.length === 0,
    };
  }
}

function summarizeBasics(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('birthDate', formatDotDate);
  section.add('residenceRegionCode', (code) => {
    const region = findRegionByCode(code);
    return region ? `${region.province} ${region.district ?? ''}`.trim() : null;
  });
  section.add('moveInDate', (date) => `${formatDotDate(date)} 전입`);
  section.add('hasHouseholdMembers', (hasMembers) => (hasMembers ? null : '혼자 등록'));
  section.add('householdRelations', (relations) => {
    const counts =
      answers.householdCounts?.status === 'answered' ? answers.householdCounts.value : {};
    const names = RELATION_ORDER.filter((relation) => relations.includes(relation)).map(
      (relation) => {
        const count = isCountedRelation(relation) ? counts[relation] : undefined;
        return count === undefined
          ? RELATION_LABELS[relation]
          : `${RELATION_LABELS[relation]} ${count}명`;
      },
    );
    return names.length > 0 ? `${withAnd(names.join('·'))} 등록` : null;
  });
  section.add('householdCounts', () => null);
  section.add('householdRole', (role) => (role === 'head' ? '세대주' : '세대원'));
  return section.build(1, '기본 정보');
}

function summarizeStudy(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('isCollegeStudent', (isStudent) => (isStudent ? '대학생' : '대학생 아님'));
  section.add('isJobSeeker', (isSeeking) => (isSeeking ? '취업준비생' : '취업준비생 아님'));
  section.add('lastSchoolEndDate', (date) => `${formatDotDate(date).slice(0, 7)} 졸업·중퇴`);
  return section.build(2, '학업·취업 상태');
}

function summarizeMarriage(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('isMarried', (isMarried) => (isMarried ? null : '미혼'));
  section.add('marriageRegistration', (registration) =>
    registration.kind === 'engaged'
      ? '예비부부'
      : `기혼 · ${formatDotDate(registration.date)} 신고`,
  );
  section.add('spouseHasIncome', (hasIncome) => (hasIncome ? null : '배우자 소득 없음'));
  section.add('spouseMonthlyIncome', (won) => `배우자 월 ${formatManWon(won)}`);
  return section.build(3, '혼인');
}

function summarizeChildren(answers: OnboardingAnswers, today: string): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('hasChildren', (hasChildren) => (hasChildren ? null : '자녀 없음'));
  section.add('children', (children) => {
    const fetusCount = children.filter((child) => isFutureDate(child.date, today)).length;
    return fetusCount > 0
      ? `자녀 ${children.length}명 (태아 ${fetusCount}명 포함)`
      : `자녀 ${children.length}명`;
  });
  return section.build(4, '자녀');
}

function summarizeHousing(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('ownsHouse', (owns) => (owns ? '본인 보유 있음' : '본인 보유 없음'));
  section.add('householdOwnsHouse', (owns) => (owns ? '세대원 보유 있음' : '세대원 보유 없음'));
  return section.build(5, '주택');
}

function summarizeIncome(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('monthlyIncome', (won) => (won === 0 ? '소득 없음' : `월 ${formatManWon(won)}`));
  section.add('totalAssets', (won) => `총자산 ${formatManWon(won)}`);
  section.add('hasCar', (hasCar) => (hasCar ? null : '자동차 없음'));
  section.add('carValue', (won) => `자동차 ${formatManWon(won)}`);
  return section.build(6, '소득·자산');
}

function summarizeWelfare(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('welfareStatuses', (statuses) =>
    statuses.length === 0
      ? '해당 없음'
      : statuses.map((status) => WELFARE_LABELS[status]).join('·'),
  );
  section.add('disabledMembers', (members) =>
    members.length === 0
      ? '등록 장애인 없음'
      : `등록 장애인 ${members.map((member) => DISABLED_MEMBER_LABELS[member]).join('·')}`,
  );
  return section.build(7, '복지·우선공급');
}

function summarizeSubscription(answers: OnboardingAnswers): SummarySection {
  const section = new SectionBuilder(answers);
  section.add('hasSubscription', (hasAccount) => (hasAccount ? null : '없음'));
  section.add('subscription', (account) => {
    const parts = [
      account.joinDate === null
        ? `가입일 ${UNKNOWN_TEXT}`
        : `${formatDotDate(account.joinDate)} 가입`,
      account.paymentCount === null ? `납입 횟수 ${UNKNOWN_TEXT}` : `${account.paymentCount}회`,
      account.paymentAmount === null
        ? `납입금액 ${UNKNOWN_TEXT}`
        : formatManWon(account.paymentAmount),
    ];
    if (Object.values(account).some((value) => value === null)) {
      section.hasUnknown = true;
    }
    return Object.values(account).every((value) => value === null)
      ? UNKNOWN_TEXT
      : parts.join(' · ');
  });
  return section.build(8, '청약통장');
}

/** 최종 확인 영역 8개. 순서는 단계 순서다. */
export function listSummarySections(answers: OnboardingAnswers, today: string): SummarySection[] {
  return [
    summarizeBasics(answers),
    summarizeStudy(answers),
    summarizeMarriage(answers),
    summarizeChildren(answers, today),
    summarizeHousing(answers),
    summarizeIncome(answers),
    summarizeWelfare(answers),
    summarizeSubscription(answers),
  ];
}
