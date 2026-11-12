// 프로필 값을 내 정보 화면의 줄로 바꾼다. 화면과 상관없는 순수 함수다.

import { formatDotDate } from '@/utils/date';
import { isFutureDate } from '@/utils/dateInput';
import { isQuestionVisible } from '@/features/onboarding/flow';
import { formatManWon } from '@/utils/amount';
import { toOnboardingAnswers } from '@/features/onboarding/profileMapping';
import {
  DISABLED_MEMBER_LABELS,
  isCountedRelation,
  type Question,
  QUESTIONS,
  RELATION_LABELS,
  RELATION_ORDER,
  STEP_COUNT,
  STEP_LABELS,
  WELFARE_LABELS,
} from '@/features/onboarding/questions';
import type {
  Answer,
  OnboardingAnswers,
  OnboardingValues,
  QuestionId,
} from '@/features/onboarding/types';
import { findRegionByCode } from '@/utils/region/regionData';

import {
  buildConditionContext,
  type ConditionContext,
  getChecklistId,
  getFieldItem,
  isChecklistGroup,
  isFieldVisible,
  listChecklistItemIds,
  listGroupFieldIds,
} from './additionalAnswers';
import { ADDITIONAL_FIELDS, ADDITIONAL_GROUPS, type AdditionalField } from './additionalFields';
import type {
  AdditionalAnswers,
  MyProfile,
  ProfileChange,
  ProfileGroup,
  ProfileRow,
  ProfileSection,
} from './types';

const UNKNOWN_LABEL = '모름';
const NOT_ANSWERED_LABEL = '미입력';
const NOT_APPLICABLE_LABEL = '해당 없음';
const WELFARE_ROW_LABEL = '복지 자격';

interface RowFormat<K extends QuestionId> {
  label: string;
  /** 표시 글자. 다른 줄이 대신 보여 주는 답이면 null */
  format: (value: OnboardingValues[K], answers: OnboardingAnswers, today: string) => string | null;
}

const hasOrNot = (value: boolean) => (value ? '있어요' : '없어요');
const yesOrNo = (value: boolean) => (value ? '네' : '아니요');

function formatRegion(code: string): string {
  const region = findRegionByCode(code);
  return region ? `${region.province} ${region.district ?? ''}`.trim() : code;
}

function formatRelations(
  relations: OnboardingValues['householdRelations'],
  answers: OnboardingAnswers,
): string {
  const counts =
    answers.householdCounts?.status === 'answered' ? answers.householdCounts.value : {};
  return RELATION_ORDER.filter((relation) => relations.includes(relation))
    .map((relation) => {
      const count = isCountedRelation(relation) ? counts[relation] : undefined;
      return count === undefined
        ? RELATION_LABELS[relation]
        : `${RELATION_LABELS[relation]} ${count}명`;
    })
    .join(' · ');
}

// 인원(1-4-2)은 함께 등록된 사람 줄에, 청약통장 정보(8-1-1)는 칸별 줄로 보여 주므로 여기 없다.
const ROW_FORMATS: { [K in QuestionId]?: RowFormat<K> } = {
  birthDate: { label: '생년월일', format: formatDotDate },
  residenceRegionCode: { label: '거주지', format: formatRegion },
  moveInDate: { label: '전입일', format: formatDotDate },
  hasHouseholdMembers: {
    label: '함께 등록된 사람',
    format: (hasMembers) => (hasMembers ? null : '없어요'),
  },
  householdRelations: { label: '함께 등록된 사람', format: formatRelations },
  householdRole: {
    label: '세대주 여부',
    format: (role) => (role === 'head' ? '세대주' : '세대원'),
  },
  isCollegeStudent: { label: '대학생', format: yesOrNo },
  isJobSeeker: { label: '취업 준비', format: yesOrNo },
  lastSchoolEndDate: { label: '졸업·중퇴', format: (date) => formatDotDate(date).slice(0, 7) },
  isMarried: { label: '결혼', format: yesOrNo },
  marriageRegistration: {
    label: '혼인신고일',
    format: (registration) =>
      registration.kind === 'engaged' ? '예비부부' : formatDotDate(registration.date),
  },
  spouseHasIncome: { label: '배우자 소득', format: hasOrNot },
  spouseMonthlyIncome: { label: '배우자 월평균 소득', format: formatManWon },
  hasChildren: { label: '자녀', format: (hasChildren) => (hasChildren ? null : '없어요') },
  children: {
    label: '자녀',
    format: (children, _answers, today) => {
      const fetusCount = children.filter((child) => isFutureDate(child.date, today)).length;
      return fetusCount > 0
        ? `${children.length}명 (태아 ${fetusCount}명 포함)`
        : `${children.length}명`;
    },
  },
  ownsHouse: { label: '본인 주택', format: hasOrNot },
  householdOwnsHouse: { label: '세대원 주택', format: hasOrNot },
  monthlyIncome: {
    label: '월평균 소득',
    format: (won) => (won === 0 ? '소득 없음' : formatManWon(won)),
  },
  totalAssets: { label: '총자산', format: formatManWon },
  hasCar: { label: '자동차', format: hasOrNot },
  carValue: { label: '자동차가액', format: formatManWon },
  welfareStatuses: {
    label: WELFARE_ROW_LABEL,
    format: (statuses) =>
      statuses.length === 0
        ? NOT_APPLICABLE_LABEL
        : statuses.map((status) => WELFARE_LABELS[status]).join(' · '),
  },
  disabledMembers: {
    label: '등록 장애인',
    format: (members) =>
      members.length === 0
        ? '없어요'
        : members.map((member) => DISABLED_MEMBER_LABELS[member]).join(' · '),
  },
  hasSubscription: { label: '청약통장', format: hasOrNot },
};

function createRow(id: string, label: string, value: string | null): ProfileRow {
  return { id, label, value, status: value === null ? 'unknown' : 'answered' };
}

function listSubscriptionRows(answer: Answer<OnboardingValues['subscription']>): ProfileRow[] {
  const account =
    answer.status === 'answered'
      ? answer.value
      : { joinDate: null, paymentCount: null, paymentAmount: null };
  return [
    createRow(
      'subscription/joinDate',
      '가입일',
      account.joinDate === null ? null : formatDotDate(account.joinDate),
    ),
    createRow(
      'subscription/paymentCount',
      '납입 횟수',
      account.paymentCount === null ? null : `${account.paymentCount}회`,
    ),
    createRow(
      'subscription/paymentAmount',
      '납입금액',
      account.paymentAmount === null ? null : formatManWon(account.paymentAmount),
    ),
  ];
}

function listQuestionRows(
  question: Question,
  answers: OnboardingAnswers,
  today: string,
): ProfileRow[] {
  if (!isQuestionVisible(question, answers)) {
    return [];
  }
  const answer = answers[question.id] as Answer<OnboardingValues[QuestionId]> | undefined;
  if (answer?.status === 'notApplicable') {
    // 복지 자격은 「해당 없음」을 고르면 서버가 해당 없음 상태로 저장한다. 고른 답이라 줄을 보인다.
    return question.id === 'welfareStatuses'
      ? [createRow(question.id, WELFARE_ROW_LABEL, NOT_APPLICABLE_LABEL)]
      : [];
  }
  if (question.id === 'subscription' && answer !== undefined) {
    return listSubscriptionRows(answer as Answer<OnboardingValues['subscription']>);
  }
  const format = ROW_FORMATS[question.id] as RowFormat<QuestionId> | undefined;
  if (format === undefined) {
    return [];
  }
  if (answer === undefined) {
    return [{ id: question.id, label: format.label, value: null, status: 'notAnswered' }];
  }
  if (answer.status === 'unknown') {
    return [createRow(question.id, format.label, null)];
  }
  const value = format.format(answer.value, answers, today);
  return value === null ? [] : [createRow(question.id, format.label, value)];
}

/** 온보딩 단계 하나의 줄 */
export function listStepRows(
  step: number,
  answers: OnboardingAnswers,
  today: string,
): ProfileRow[] {
  return QUESTIONS.filter((question) => question.step === step).flatMap((question) =>
    listQuestionRows(question, answers, today),
  );
}

function formatAdditionalValue(field: AdditionalField, value: unknown): string {
  switch (field.type) {
    case 'DATE':
      return formatDotDate(value as string);
    case 'AMOUNT':
      return formatManWon(value as number);
    case 'NUMBER':
      return `${value as number}${field.unit ?? ''}`;
    case 'YES_NO':
      return yesOrNo(value as boolean);
    case 'REGION':
      return formatRegion(value as string);
    case 'SINGLE_CHOICE':
      return findOptionLabel(field, value as string);
    case 'MULTI_CHOICE': {
      const codes = value as string[];
      return codes.length === 0
        ? NOT_APPLICABLE_LABEL
        : codes.map((code) => findOptionLabel(field, code)).join(' · ');
    }
  }
}

function findOptionLabel(field: AdditionalField, code: string): string {
  return field.options?.find((option) => option.code === code)?.label ?? code;
}

/** 추가 질문 칸 하나의 줄. 답하지 않았으면 「입력하기」(empty)다. */
export function toAdditionalRow(id: string, answers: AdditionalAnswers): ProfileRow {
  const field = ADDITIONAL_FIELDS[id];
  const item = getFieldItem(id, answers);
  switch (item?.state) {
    case 'ANSWERED':
      return createRow(id, field.label, formatAdditionalValue(field, item.value));
    case 'UNKNOWN':
      return createRow(id, field.label, null);
    case 'NOT_APPLICABLE':
      return createRow(id, field.label, NOT_APPLICABLE_LABEL);
    default:
      return { id, label: field.label, value: null, status: 'empty' };
  }
}

/** 체크 목록 묶음의 요약 줄. 고른 항목들, 모두 아니요면 「해당 없음」, 아직 안 골랐으면 「입력하기」 */
function toChecklistRow(
  group: { code: string; title: string },
  answers: AdditionalAnswers,
  context: ConditionContext,
): ProfileRow {
  const items = listChecklistItemIds(group.code, answers, context).map((id) => ({
    id,
    item: getFieldItem(id, answers),
  }));
  const checked = items.filter(({ item }) => item?.state === 'ANSWERED' && item.value === true);
  const id = getChecklistId(group.code);
  if (checked.length > 0) {
    return createRow(
      id,
      group.title,
      checked.map(({ id: itemId }) => ADDITIONAL_FIELDS[itemId].label).join(' · '),
    );
  }
  if (items.length > 0 && items.every(({ item }) => item?.state === 'ANSWERED')) {
    return createRow(id, group.title, NOT_APPLICABLE_LABEL);
  }
  return { id, label: group.title, value: null, status: 'empty' };
}

const CHECKLIST_SECTION_CODE = 'checklists';
const CHECKLIST_SECTION_TITLE = '대상 확인';

/**
 * 단계에 붙는 추가 질문 묶음. 나에게 해당하는 칸은 답하지 않았어도 보인다.
 * 체크 목록 묶음은 묶음 하나가 한 줄이고, 단계의 「대상 확인」 묶음에 모은다.
 */
export function listStepGroups(
  step: number,
  answers: AdditionalAnswers,
  context: ConditionContext,
): ProfileGroup[] {
  const groups: ProfileGroup[] = [];
  const checklistRows: ProfileRow[] = [];
  for (const group of ADDITIONAL_GROUPS.filter((item) => item.step === step)) {
    const visibleIds = listGroupFieldIds(group.code).filter((id) =>
      isFieldVisible(id, answers, context),
    );
    if (visibleIds.length === 0) {
      continue;
    }
    if (isChecklistGroup(group.code)) {
      const itemIds = new Set(listChecklistItemIds(group.code, answers, context));
      checklistRows.push(
        toChecklistRow(group, answers, context),
        ...visibleIds.filter((id) => !itemIds.has(id)).map((id) => toAdditionalRow(id, answers)),
      );
    } else {
      groups.push({
        code: group.code,
        title: group.title,
        rows: visibleIds.map((id) => toAdditionalRow(id, answers)),
      });
    }
  }
  return checklistRows.length > 0
    ? [
        ...groups,
        { code: CHECKLIST_SECTION_CODE, title: CHECKLIST_SECTION_TITLE, rows: checklistRows },
      ]
    : groups;
}

/**
 * U3 additionalAnswers. 서버는 온보딩 칸을 넣지 않지만, 혹시 섞여 와도 온보딩 칸은 뺀다.
 * 이 칸이 없는 서버(-517 배포 전)면 공고에서 답한 항목만 보인다.
 */
export function toAdditionalAnswers(profile: MyProfile): AdditionalAnswers {
  const onboardingKeys = new Set(
    profile.categories.flatMap((category) => category.items.map((item) => item.key)),
  );
  return Object.fromEntries(
    (profile.additionalAnswers ?? profile.noticeAnswers)
      .filter((item) => !onboardingKeys.has(item.key))
      .map((item) => [item.key, item]),
  );
}

/** 내 정보 영역 8개. 순서는 온보딩 단계 순서다. */
export function listProfileSections(profile: MyProfile, today: string): ProfileSection[] {
  const answers = toOnboardingAnswers(profile);
  const additionalAnswers = toAdditionalAnswers(profile);
  const context = buildConditionContext(answers, additionalAnswers);
  return Array.from({ length: STEP_COUNT }, (_, index) => index + 1).map((step) => ({
    step,
    title: STEP_LABELS[step],
    rows: listStepRows(step, answers, today),
    groups: listStepGroups(step, additionalAnswers, context),
  }));
}

function getRowText(row: ProfileRow | undefined): string {
  if (row === undefined) {
    return NOT_APPLICABLE_LABEL;
  }
  if (row.status === 'notAnswered' || row.status === 'empty') {
    return NOT_ANSWERED_LABEL;
  }
  return row.value ?? UNKNOWN_LABEL;
}

function isEmptyRow(row: ProfileRow | undefined): boolean {
  return row === undefined || row.status === 'empty' || row.status === 'notAnswered';
}

function listStepAllRows(
  step: number,
  answers: OnboardingAnswers,
  additionalAnswers: AdditionalAnswers,
  today: string,
): ProfileRow[] {
  const context = buildConditionContext(answers, additionalAnswers);
  return [
    ...listStepRows(step, answers, today),
    ...listStepGroups(step, additionalAnswers, context).flatMap((group) => group.rows),
  ];
}

interface ProfileDraft {
  answers: OnboardingAnswers;
  additionalAnswers: AdditionalAnswers;
}

/** 영역 하나에서 바뀐 값. 저장 전 확인 시트와 칸 아래 이전 값에 쓴다. */
export function listProfileChanges(
  step: number,
  before: ProfileDraft,
  after: ProfileDraft,
  today: string,
): ProfileChange[] {
  const beforeRows = listStepAllRows(step, before.answers, before.additionalAnswers, today);
  const afterRows = listStepAllRows(step, after.answers, after.additionalAnswers, today);
  const ids = [...new Set([...beforeRows, ...afterRows].map((row) => row.id))];
  return ids.flatMap((id) => {
    const beforeRow = beforeRows.find((row) => row.id === id);
    const afterRow = afterRows.find((row) => row.id === id);
    // 앞 답 때문에 새로 나타나거나 사라진 빈 칸은 바뀐 값으로 세지 않는다.
    if (isEmptyRow(beforeRow) && isEmptyRow(afterRow)) {
      return [];
    }
    const beforeText = getRowText(beforeRow);
    const afterText = getRowText(afterRow);
    const label = (afterRow ?? beforeRow)?.label ?? '';
    return beforeText === afterText ? [] : [{ id, label, before: beforeText, after: afterText }];
  });
}
