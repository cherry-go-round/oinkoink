// 판정 코드를 화면 문구로 바꾼다. API는 코드만 주고 문장은 FE가 만든다(명세 v0.3).

import { AGENCY_LABELS } from '@/features/notice/labels';
import { ADDITIONAL_FIELDS } from '@/features/profile/additionalFields';
import type { AgencyCode, ReceiptStatus } from '@/features/notice/types';
import {
  formatDotDate,
  formatMonthDotDay,
  getDayDiff,
  getWeekday,
  type DateKey,
} from '@/utils/date';

import { BOOLEAN_FIELD_COPY, FIELD_LABELS } from './conditionFields';
import type { DirectCheckProgress, DirectCheckState } from './directChecks';
import type {
  AssessmentResponse,
  AssessmentTrack,
  ApplicantType,
  Comparison,
  ComparisonPart,
  ComparisonValue,
  ConditionResult,
  LinkAction,
  DepositConversionResponse,
  EligibilityCondition,
  MissingField,
  NoticeFile,
  NoticeFileFormat,
  RankingResponse,
  RentConditionRow,
  RentValueStatus,
  ScheduleEvent,
  ScheduleEventCode,
  SelectionMethodTrack,
  SelectionStepCode,
  SupplyClass,
  TrackResult,
} from './types';

const APPLICANT_TYPE_LABELS: Record<ApplicantType, string> = {
  YOUTH: '청년',
  STUDENT: '대학생',
  JOB_SEEKER: '취업준비생',
  NEWLYWED: '신혼부부',
  SINGLE_PARENT: '한부모가족',
  ELDERLY: '고령자',
  GENERAL: '일반',
  OTHER: '기타',
};

const SUPPLY_CLASS_LABELS: Record<SupplyClass, string | null> = {
  PRIORITY: '우선공급',
  GENERAL: '일반공급',
  VULNERABLE: '취약계층',
  OTHER: null,
};

/** 공급구분 이름. 예: '일반공급'. 기타(OTHER)는 원문 이름이 없어 null */
export function getSupplyClassLabel(supplyClass: SupplyClass): string | null {
  return SUPPLY_CLASS_LABELS[supplyClass];
}

/** 경로 이름. '우선공급 · 청년'. 유형 코드가 OTHER면 원문 이름이 없어 '기타 유형'으로 쓴다. */
export function getTrackName(track: AssessmentTrack): string {
  if (track.applicantType === 'OTHER') {
    return '기타 유형';
  }
  const supplyLabel = SUPPLY_CLASS_LABELS[track.supplyClass];
  const applicantLabel = APPLICANT_TYPE_LABELS[track.applicantType];
  return supplyLabel ? `${supplyLabel} · ${applicantLabel}` : applicantLabel;
}

/** 경로 한 줄 요약. '신청 가능 · 예상 1순위' */
export function getTrackSummary(track: AssessmentTrack): string {
  switch (track.result) {
    case 'ELIGIBLE':
      if (track.rank?.state === 'RANKED' && track.rank.value !== null) {
        return `신청 가능 · 예상 ${track.rank.value}순위`;
      }
      return '신청 가능';
    case 'NEEDS_INPUT':
      return '정보 입력 필요';
    case 'NEEDS_REVIEW':
      return '공고 확인 필요';
    case 'INELIGIBLE':
      return '신청 불가';
  }
}

/**
 * 시트 행 한 줄 요약. 유형끼리 비교할 수 있게 결과만 쓰고 점수 유불리는 넣지 않는다.
 * 해당 아님이면 걸린 조건 이름을 붙인다. '학업 상태 미충족 · 신청 불가'
 */
export function getTrackRowSummary(track: AssessmentTrack): string {
  if (track.result === 'INELIGIBLE') {
    const blocking = track.trackResult.blockingConditions[0];
    return blocking ? `${getConditionName(blocking)} 미충족 · 신청 불가` : '신청 불가';
  }
  if (track.result === 'NEEDS_REVIEW') {
    return '공고 확인이 필요해요';
  }
  if (track.result === 'NEEDS_INPUT') {
    return '정보를 입력하면 알 수 있어요';
  }
  return getTrackSummary(track);
}

/** 떨어지면 함께 신청되는 경로 안내. 없거나 이 경로로 신청할 수 없으면 null. */
export function getAutoTransferText(
  track: AssessmentTrack,
  tracks: AssessmentTrack[],
): string | null {
  if (track.result === 'INELIGIBLE') {
    return null;
  }
  const transferTrack = tracks.find(
    (candidate) => candidate.trackId === track.trackResult.autoTransferTrackId,
  );
  return transferTrack ? `떨어지면 ${getTrackName(transferTrack)}으로 함께 신청돼요` : null;
}

// 코드 값 → 화면 표기. 프로필 질문 선택지에 없는 칸의 코드만 둔다(-808)
const VALUE_LABELS: Record<string, string> = {
  UNIVERSITY: '대학 재학',
  UNIVERSITY_LEAVE: '대학 휴학',
  EMPLOYED: '직장인',
  JOB_SEEKING: '구직 중',
  JOB_SEEKER: '구직 중',
  FOREIGNER: '외국인',
  OVERSEAS_KOREAN: '재외국민',
  NONE: '해당 없음',
};

/** 영문 대문자 코드(`JUNIOR_COLLEGE`). 이름을 못 찾으면 코드 대신 이 말을 보인다 */
const CODE_VALUE = /^[A-Z][A-Z0-9_]*$/;
const UNKNOWN_CODE_VALUE = '기타';

// 조건 항목 코드 → 화면 이름(명세 A3 itemCode 목록).
const ITEM_CODE_LABELS: Record<string, string> = {
  HOUSING: '무주택',
  HOUSING_PARENT: '부모 무주택',
  MARITAL: '혼인 여부',
  AGE: '나이',
  STUDENT: '학업 상태',
  JOB_SEEKER: '구직 상태',
  FOREIGNER: '국적',
  RESIDENCE: '거주 지역',
  INCOME: '소득',
  ASSET: '자산',
  CAR: '자동차',
  WELFARE_BASIC: '기초생활수급',
  WELFARE_SINGLE_PARENT: '한부모가족 지원 대상',
  WELFARE_NEAR_POVERTY: '차상위계층',
  DISABLED: '장애인',
  CHILDREN: '자녀',
  CONTRACT_HISTORY: '공공임대 계약 이력',
  SUBSCRIPTION: '청약통장',
  INCOME_ASSET: '소득·자산',
};

const RELATION_LABELS: Record<string, string> = {
  SELF: '본인',
  SPOUSE: '배우자',
  PARENT: '부모',
  STEP_PARENT: '계부모',
  CHILD: '자녀',
  HOUSEHOLD_MEMBER: '세대원',
  OTHER: '가족',
};

// 사람마다 값을 받는 항목. 가족 칸이 비면 본인 정보를 다시 묻는 것처럼 보여 대상을 줄 이름에 쓴다.
const PERSON_VALUE_ITEM_CODES = ['INCOME', 'ASSET', 'CAR', 'INCOME_ASSET'];
// 배우자·같은 등본 가족은 관계 없이 본인 칸 이름으로 온다.
const FAMILY_FIELD_PREFIXES = ['spouse_', 'co_registered_'];

interface NamedCondition {
  itemCode?: string | null;
  subjectLabel: string;
  comparison: Comparison | null;
  missingFields?: MissingField[];
  reasonCode?: string | null;
}

function isFamilyField({ field, relation }: MissingField): boolean {
  return (
    (Boolean(relation) && relation !== 'SELF') ||
    FAMILY_FIELD_PREFIXES.some((prefix) => field.startsWith(prefix))
  );
}

// 빠진 칸의 화면 이름. 모르는 칸은 '필요한 정보'로 쓴다.
function listMissingFieldNames(missingFields: MissingField[]): string[] {
  const names = missingFields.map((missing) => {
    const fieldLabel = FIELD_LABELS[missing.field] ?? '필요한 정보';
    const relationLabel =
      missing.relation && missing.relation !== 'SELF' ? RELATION_LABELS[missing.relation] : null;
    return relationLabel ? `${relationLabel} ${fieldLabel}` : fieldLabel;
  });
  return [...new Set(names)];
}

/**
 * 조건 이름. 항목 코드 → 비교 칸 → 원문 대상 순서로 고른다. OTHER_…는 '기타 ' + 원문 대상.
 * 소득·자산·자동차 줄에 가족 칸이 비었으면 '배우자 자동차'처럼 빠진 칸 이름을 쓴다.
 * 직접 확인 줄은 원문 대상을 그대로 쓴다. 항목 이름으로 쓰면 외국인·배우자 줄이 둘 다 '국적'이 된다(-661).
 */
export function getConditionName(condition: NamedCondition): string {
  const { itemCode, comparison, subjectLabel, missingFields = [] } = condition;
  const directCheckName = subjectLabel.trim();
  if (isDirectCheckCondition(condition) && directCheckName) {
    return directCheckName;
  }
  if (itemCode?.startsWith('OTHER_')) {
    return `기타 ${subjectLabel}`;
  }
  const familyFields = missingFields.filter(
    (missing) => isFamilyField(missing) && FIELD_LABELS[missing.field],
  );
  if (itemCode && PERSON_VALUE_ITEM_CODES.includes(itemCode) && familyFields.length > 0) {
    return listMissingFieldNames(familyFields).join('·');
  }
  const itemLabel = itemCode ? ITEM_CODE_LABELS[itemCode] : undefined;
  const fieldLabel = comparison ? FIELD_LABELS[comparison.field] : undefined;
  return itemLabel ?? fieldLabel ?? subjectLabel;
}

/**
 * 순위 조건 줄 이름. 순위마다 같은 항목(예: 거주 지역)이 조건이면 이름만으로 구분되지 않아 순위를 앞에 붙인다(-479).
 * 예: '1순위 · 거주 지역'. 순위가 없는 조건은 조건 이름만 쓴다.
 */
export function getRankConditionName(
  condition: NamedCondition & Pick<EligibilityCondition, 'scope'>,
): string {
  const name = getConditionName(condition);
  return condition.scope.rank !== null ? `${condition.scope.rank}순위 · ${name}` : name;
}

export interface ConditionComparisonText {
  noticeText: string;
  userText: string | null;
  /** 미충족일 때 기준과의 차이. '기준보다 월 120만 원 많아요' */
  gapText: string | null;
}

/** 공고 기준·내 정보 문구. 비교 재료가 없으면 원문 조건을 그대로 쓴다. */
export function getComparisonText(
  comparison: Comparison | null,
  sourceLabel: string,
): ConditionComparisonText {
  if (!comparison) {
    return { noticeText: sourceLabel, userText: null, gapText: null };
  }
  return {
    noticeText: formatThreshold(comparison, sourceLabel),
    userText: comparison.userValue === null ? null : formatValue(comparison.userValue, comparison),
    gapText: getGapText(comparison),
  };
}

export interface ComparisonPartLine {
  label: string;
  value: string;
}

/** 여러 비교를 묶은 규칙의 한 줄. 이름표가 없는 칸은 칸 키 대신 '기타 기준'으로 쓴다. */
export function getComparisonPartLine(
  part: ComparisonPart,
  sourceLabel: string,
): ComparisonPartLine {
  const { noticeText, userText } = getComparisonText(part, sourceLabel);
  const isBoolean = getRequiredBoolean(part) !== null;
  const notice =
    isBoolean && !BOOLEAN_FIELD_COPY[part.field] ? `공고 기준 ${noticeText}` : noticeText;
  const userPrefix = isBoolean ? '내 답변' : '내 정보';
  return {
    label: FIELD_LABELS[part.field] ?? '기타 기준',
    value: userText ? `${notice} · ${userPrefix} ${userText}` : notice,
  };
}

// 공고가 요구하는 예·아니요. 예·아니요 비교가 아니면 null
function getRequiredBoolean(comparison: Comparison): boolean | null {
  const { op, value } = comparison.threshold;
  if (typeof value !== 'boolean') {
    return null;
  }
  if (op === '==') {
    return value;
  }
  return op === '!=' ? !value : null;
}

// 숫자 상한·하한을 넘었을 때만 차이를 만든다.
function getGapText(comparison: Comparison): string | null {
  const { op, value, unit } = comparison.threshold;
  const userValue = comparison.userValue;
  if (typeof value !== 'number' || typeof userValue !== 'number') {
    return null;
  }
  const difference = userValue - value;
  if ((op === '<=' || op === '<') && difference > 0) {
    return `기준보다 ${formatNumber(difference, unit)} 많아요`;
  }
  if ((op === '>=' || op === '>') && difference < 0) {
    return `기준보다 ${formatNumber(-difference, unit)} 적어요`;
  }
  return null;
}

/** 빠진 정보 문장. '부모 소득을 입력하면' — 모르는 칸은 '필요한 정보'로 쓴다. */
export function getMissingFieldsPhrase(missingFields: MissingField[]): string {
  const names = listMissingFieldNames(missingFields);
  const last = names[names.length - 1] ?? '필요한 정보';
  return `${names.join('·')}${hasFinalConsonant(last) ? '을' : '를'} 입력하면`;
}

// 받침이 있으면 '으로', 없거나 ㄹ 받침이면 '로'
function getDirectionalParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const isHangul = code >= 0 && code <= 11171;
  return isHangul && code % 28 !== 0 && code % 28 !== 8 ? '으로' : '로';
}

// 받침이 있으면 '을', 없으면 '를'
function hasFinalConsonant(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

const DIRECT_CHECK_REASON_CODE = 'DIRECT_CHECK';

// 사유 코드 → 안내 문구(명세 `reasonCode` 표). `DIRECT_CHECK`는 표에 문구가 없어 FE가 정한다.
const REVIEW_REASON_TEXTS: Record<string, string> = {
  [DIRECT_CHECK_REASON_CODE]:
    '해당하면 신청이 제한될 수 있어요. 앱에서는 판정하지 않으니 공고문에서 확인해 주세요.',
  FIELD_MISSING: '정보를 입력하면 확인할 수 있어요',
  HISTORY_NOT_SET: '신청 이력이 있는지 알려 주세요',
  USER_UNKNOWN: '확인 후 입력해 주세요',
  CLAUSE_CONFLICT: '공고문에 서로 다른 기준이 있어요',
  CLAUSE_UNCERTAIN: '공고문 해석이 확실하지 않아 원문 확인이 필요해요',
  REF_UNRESOLVED: '공고문의 별표·Q&A를 직접 확인해 주세요',
  NO_EVIDENCE: '공고문에서 이 기준을 찾지 못했어요',
  BASE_DATE_UNKNOWN: '공고문에 기준일이 나와 있지 않아요',
  SCHEMA_INVALID: '이 조건은 자동으로 확인하지 못했어요',
  UNSUPPORTED: '이 조건은 자동으로 확인하지 못했어요',
  EXTERNAL_DEPENDENCY: 'LH 심사 단계에서 확인되는 조건이에요',
  MEMBER_UNLISTED: '판정에 들어가는 가족 중 앱에 정보가 없는 사람이 있어요',
};

const UNKNOWN_REVIEW_REASON_TEXT = '공고문 또는 기관 확인이 필요해요';

/** 자동 판정에서 빠져 사용자가 직접 확인할 조건인지. 경로 결과에 영향이 없어 할 일로 세지 않는다. */
export function isDirectCheckCondition(condition: Pick<NamedCondition, 'reasonCode'>): boolean {
  return condition.reasonCode === DIRECT_CHECK_REASON_CODE;
}

/**
 * 펼친 줄에 보여 줄 비교. 없으면 null이라 공고 원문을 쓴다.
 * 직접 확인 조건은 「해당하면 신청 불가」 규칙이 많아 비교값을 그대로 쓰면 요건이 반대로 읽힌다.
 * 비교 칸이 없는 줄(서버가 `field` null로 준다)도 값의 뜻을 알 수 없어 원문을 쓴다.
 */
export function getDisplayComparison(condition: EligibilityCondition): Comparison | null {
  if (isDirectCheckCondition(condition) || !condition.comparison?.field) {
    return null;
  }
  return condition.comparison;
}

/** 조건 줄을 펼쳤을 때 사유 한 줄. 없으면 null */
export function getConditionReason(condition: EligibilityCondition): string | null {
  switch (condition.result) {
    case 'NEEDS_REVIEW':
      return (
        condition.checkGuide?.text ??
        REVIEW_REASON_TEXTS[condition.reasonCode ?? ''] ??
        UNKNOWN_REVIEW_REASON_TEXT
      );
    case 'NEEDS_INPUT':
      return hasInputQuestions(condition.linkAction)
        ? `${getMissingFieldsPhrase(condition.missingFields)} 확인할 수 있어요.`
        : '앱에서 따로 묻지 않는 정보예요.';
    case 'NOT_APPLICABLE':
      return '이 유형에는 적용되지 않아요.';
    default:
      return null;
  }
}

/** 추가 질문으로 이어지는 줄인지. 질문이 없어 `questionIds`가 비면 [입력하기] 없이 「미확인」으로 둔다. */
export function hasInputQuestions(linkAction: LinkAction | null): boolean {
  return linkAction?.type === 'INPUT' && linkAction.questionIds.length > 0;
}

/** 조건 결과 배지. 답할 질문이 있으면 배지 대신 [입력하기] 버튼을 쓴다. */
export const CONDITION_BADGES: Record<
  ConditionResult,
  { label: string; tone: 'info' | 'error' | 'success' | 'neutral' }
> = {
  NEEDS_INPUT: { label: '정보 필요', tone: 'info' },
  NEEDS_REVIEW: { label: '확인 필요', tone: 'info' },
  NOT_MET: { label: '미충족', tone: 'error' },
  NOT_APPLICABLE: { label: '해당 없음', tone: 'neutral' },
  MET: { label: '충족', tone: 'success' },
};

/** 조건 줄의 배지. 입력 필요인데 물을 질문이 없으면 입력할 곳이 없어 「미확인」으로 쓴다. */
export function getConditionBadge(
  condition: EligibilityCondition,
): (typeof CONDITION_BADGES)[ConditionResult] {
  if (condition.result === 'NEEDS_INPUT' && !hasInputQuestions(condition.linkAction)) {
    return { label: '미확인', tone: 'neutral' };
  }
  return CONDITION_BADGES[condition.result];
}

/** 「결격 사유에 해당하는지 확인해요」 목록을 펼치면 맨 위에 한 번 보이는 안내(-485). 줄마다 쓰지 않는다 */
export const DIRECT_CHECK_GUIDE_TEXT =
  '아래 항목에 하나라도 해당하면 이 공고에 신청할 수 없어요. 공고문을 확인하고 해당하지 않는 항목에 체크해 주세요.';

const DIRECT_CHECK_BADGES: Record<
  DirectCheckState,
  { label: string; tone: 'info' | 'error' | 'success' | 'neutral' }
> = {
  BEFORE: { label: '확인 전', tone: 'neutral' },
  IN_PROGRESS: { label: '확인 중', tone: 'info' },
  DONE: { label: '확인 완료', tone: 'success' },
};

/** 직접 확인 목록 머리의 상태 배지(-485). 다 확인하기 전에는 개수를 붙인다. 예: '확인 중 1/3' */
export function getDirectCheckBadge(
  progress: DirectCheckProgress,
): (typeof DIRECT_CHECK_BADGES)[DirectCheckState] {
  const badge = DIRECT_CHECK_BADGES[progress.state];
  return progress.state === 'DONE'
    ? badge
    : { ...badge, label: `${badge.label} ${progress.checkedCount}/${progress.totalCount}` };
}

export type StepState = 'done' | 'need' | 'fail' | 'off';

export interface EligibilityStepCopy {
  state: StepState;
  result: string;
  isResultError: boolean;
  description: string;
}

// 할 일로 볼 조건 결과
const TODO_RESULTS: ConditionResult[] = ['NEEDS_REVIEW', 'NEEDS_INPUT'];

const DIRECT_CHECK_DONE_TEXT = '자동으로 확인한 조건은 모두 충족했어요';

/**
 * 1단계 신청 자격의 점·결과·설명. 경로 결과는 엔진이 정한 값을 그대로 쓰고 다시 계산하지 않는다.
 * 더 높은 순위 안내는 2단계 순위(`getRankStepCopy`)가 보여 준다.
 * 직접 확인 조건은 할 일로 세지 않지만, 남아 있으면 모두 충족했다고 말하지 않는다.
 */
export function getEligibilityStepCopy(
  trackResult: TrackResult,
  conditions: EligibilityCondition[],
): EligibilityStepCopy {
  const hasDirectChecks = conditions.some(isDirectCheckCondition);
  const todoCount = conditions.filter(
    (condition) => TODO_RESULTS.includes(condition.result) && !isDirectCheckCondition(condition),
  ).length;
  const hasNotMet = conditions.some((condition) => condition.result === 'NOT_MET');
  const todoCountText = `확인할 조건이 ${todoCount}개 있어요`;

  // 순위 조건에서만 막힌 경우(순위 없음)는 1단계를 통과로 보여 주고 2단계에서 빨강으로 알린다.
  if (trackResult === 'INELIGIBLE' && !hasNotMet) {
    return {
      state: todoCount > 0 ? 'need' : 'done',
      result: '신청 자격은 충족해요',
      isResultError: false,
      description:
        todoCount > 0
          ? todoCountText
          : hasDirectChecks
            ? DIRECT_CHECK_DONE_TEXT
            : '모든 공통 조건을 충족했어요',
    };
  }
  if (trackResult === 'INELIGIBLE') {
    return {
      state: 'fail',
      result: '이 유형으로는 신청할 수 없어요',
      isResultError: true,
      description: '충족하지 않은 조건이 있어요.',
    };
  }
  const result =
    trackResult === 'ELIGIBLE'
      ? '신청할 수 있어요'
      : trackResult === 'NEEDS_INPUT'
        ? '정보를 더 입력하면 알 수 있어요'
        : '공고문 확인이 필요해요';
  const todoText =
    todoCount > 0
      ? todoCountText
      : hasDirectChecks
        ? DIRECT_CHECK_DONE_TEXT
        : '모든 조건을 충족했어요';
  return {
    state: todoCount > 0 || trackResult !== 'ELIGIBLE' ? 'need' : 'done',
    result,
    isResultError: false,
    description: todoText,
  };
}

const OP_SUFFIX: Partial<Record<Comparison['threshold']['op'], string>> = {
  '<=': ' 이하',
  '<': ' 미만',
  '>=': ' 이상',
  '>': ' 초과',
  '!=': ' 아님',
};

function formatThreshold(comparison: Comparison, sourceLabel: string): string {
  const { op, value, ref } = comparison.threshold;
  // 기준표에서 금액을 찾지 못하면 값이 null로 온다(-822). 금액 없이 기준 이름, 이름도 없으면 원문 조건을 쓴다.
  if (value === null) {
    return ref ? `${ref.sourceLabel}${OP_SUFFIX[op] ?? ''}` : sourceLabel;
  }
  const requiredBoolean = getRequiredBoolean(comparison);
  if (requiredBoolean !== null) {
    const copy = BOOLEAN_FIELD_COPY[comparison.field];
    if (copy) {
      return requiredBoolean ? copy.requiredYes : copy.requiredNo;
    }
    return formatValue(requiredBoolean, comparison);
  }
  // 기준표에서 찾은 값이면 원래 기준 이름을 앞에 쓴다. '소득기준(…100%) 이하 (348만 원)'
  if (ref && typeof value === 'number') {
    return `${ref.sourceLabel}${OP_SUFFIX[op] ?? ''} (${formatValue(value, comparison)})`;
  }
  if (op === 'in' && Array.isArray(value)) {
    return value.map((item) => formatValue(item, comparison)).join(' 또는 ');
  }
  if (op === 'between' && Array.isArray(value) && value.length === 2) {
    return `${formatValue(value[0], comparison)}~${formatValue(value[1], comparison)}`;
  }
  return `${formatValue(value, comparison)}${OP_SUFFIX[op] ?? ''}`;
}

function formatValue(value: ComparisonValue, comparison: Comparison): string {
  if (Array.isArray(value)) {
    return value.map((item) => formatValue(item, comparison)).join(', ');
  }
  if (typeof value === 'number') {
    return formatNumber(value, comparison.threshold.unit);
  }
  if (typeof value === 'boolean') {
    const copy = BOOLEAN_FIELD_COPY[comparison.field];
    if (copy) {
      return value ? copy.answerYes : copy.answerNo;
    }
    return value ? '예' : '아니요';
  }
  return getCodeValueLabel(value, comparison.field);
}

/**
 * 판정 비교 값 코드의 이름(-808). 그 칸의 프로필 질문 선택지 이름(`JUNIOR_COLLEGE` → 「전문대학」)을 먼저 쓰고, 없으면
 * 화면 표, 그래도 없으면 코드 대신 「기타」다(화면에 영문 코드를 보이지 않는다). 코드가 아닌 값(「경기도」)은 그대로다.
 */
function getCodeValueLabel(value: string, field: string): string {
  const option = ADDITIONAL_FIELDS[field]?.options?.find((item) => item.code === value);
  if (option) {
    return option.label;
  }
  return VALUE_LABELS[value] ?? (CODE_VALUE.test(value) ? UNKNOWN_CODE_VALUE : value);
}

function formatNumber(value: number, unit: Comparison['threshold']['unit']): string {
  switch (unit) {
    case 'KRW':
      return `${formatManwon(value)}`;
    case 'KRW/month':
      return `월 ${formatManwon(value)}`;
    case 'percent':
      return `${value}%`;
    case 'years':
      return `${value}년`;
    case 'months':
      return `${value}개월`;
    case 'days':
      return `${value}일`;
    default:
      return value.toLocaleString();
  }
}

// 원 단위를 '348만 원'처럼 만 원 단위로 줄인다.
function formatManwon(won: number): string {
  return `${Math.round(won / 10000).toLocaleString()}만 원`;
}

const RESULT_ORDER: TrackResult[] = ['ELIGIBLE', 'NEEDS_INPUT', 'NEEDS_REVIEW', 'INELIGIBLE'];

export interface HeroCopy {
  title: string;
  description: string;
}

/**
 * 공고 상단 히어로 카드 문구(Figma `792:1195`·`773:1103`).
 * 판정이 끝나지 않은 상태에서는 '신청 불가'류 문구를 만들지 않는다.
 */
export function getHeroCopy(analysis: AssessmentResponse): HeroCopy {
  switch (analysis.assessmentState) {
    case 'UPDATING':
      return hasPreviousResult(analysis)
        ? {
            title: '정정된 공고 내용을\n다시 분석하고 있어요',
            description: '이전 결과는\n정정 전 공고 기준이에요',
          }
        : { title: '내 정보로 이 공고를\n분석하고 있어요', description: '보통 몇 초면 끝나요' };
    case 'FAILED':
      // 공고 분석 자체가 실패했으면 다시 시도해도 같아서 원문 확인을 안내한다.
      return {
        title: '이 공고를\n분석하지 못했어요',
        description:
          analysis.failureReason === 'ANALYSIS_FAILED'
            ? '공고 원문에서 직접 확인해 주세요'
            : '잠시 후 다시 시도해 주세요',
      };
    case 'NOT_SUPPORTED':
      return {
        title: '자동 분석을\n지원하지 않는 공고예요',
        description: '주택·일정·임대조건은\n확인할 수 있어요',
      };
    case 'NOT_EVALUATED':
      return {
        title: '내 정보를 입력하면\n맞는 유형을 알려드려요',
        description: '공고 정보·주택·일정은\n그대로 볼 수 있어요',
      };
    case 'JUDGED':
      return getResultHeroCopy(analysis.tracks);
  }
}

// 공고 대표 결과 = 경로 중 가장 좋은 결과(판정 엔진 D23). 같은 결과인 경로 수를 '외 n개'로 붙인다.
function getResultHeroCopy(tracks: AssessmentTrack[]): HeroCopy {
  const bestResult = RESULT_ORDER.find((result) => tracks.some((track) => track.result === result));

  switch (bestResult) {
    case 'ELIGIBLE': {
      const eligibleTracks = tracks.filter((track) => track.result === 'ELIGIBLE');
      const firstName = getTrackName(eligibleTracks[0]);
      const otherCount = eligibleTracks.length - 1;
      return {
        title: '이 공고에\n신청할 수 있어요',
        description: otherCount > 0 ? `${firstName} 외 ${otherCount}개 유형` : firstName,
      };
    }
    case 'NEEDS_INPUT':
      return {
        title: '정보를 더 입력하면\n알 수 있어요',
        description: '필요한 정보는 아래에서 입력해요',
      };
    case 'NEEDS_REVIEW':
      return {
        title: '공고문 확인이\n필요한 조건이 있어요',
        description: '아래에서 확인할 조건을 볼 수 있어요',
      };
    case 'INELIGIBLE':
      return {
        title: '지금 조건으로는\n신청하기 어려워요',
        description: '모든 유형에서 충족하지 않는 조건이 있어요',
      };
    default:
      return {
        title: '이 공고의 신청 유형을\n찾지 못했어요',
        description: '공고문을 확인해 주세요',
      };
  }
}

/**
 * 갱신 중·실패일 때 보여 줄 이전 결과가 있는지.
 * TODO(백엔드 질문): UPDATING이 처음 분석인지 정정 반영인지 가르는 칸이 정해지면 그 칸으로 바꾼다.
 * 지금은 경로 결과가 함께 오면 이전 결과가 있다고 본다.
 */
export function hasPreviousResult(analysis: AssessmentResponse): boolean {
  return analysis.tracks.length > 0;
}

/** 2단계 이후 단계 이름. 사용자 판정과 무관한 단계의 결과 줄도 여기서 만든다. */
export const STEP_NAMES: Record<SelectionStepCode, string> = {
  ELIGIBILITY: '신청 자격',
  PRIORITY: '우선공급',
  RANK: '순위',
  POINTS: '가점',
  LOTTERY: '추첨',
  APPLY_ORDER: '신청 순서',
  UNTIL_QUOTA: '모집 인원',
  OTHER: '기타 단계',
};

const WAITLIST_UNITS: Record<
  NonNullable<SelectionMethodTrack['waitlistValidity']>['unit'],
  string
> = {
  DAYS: '일',
  WEEKS: '주',
  MONTHS: '개월',
  YEARS: '년',
};

export interface PlainStepCopy {
  result: string;
  description: string | null;
}

/**
 * 우선공급·추첨·신청 순서·모집 인원·기타 단계의 결과와 설명(명세 A5 FE 문장 예).
 * 내 정보로 바뀌지 않는 단계라 공고 내용만으로 문장을 만든다.
 */
export function getPlainStepCopy(
  code: SelectionStepCode,
  method: SelectionMethodTrack,
): PlainStepCopy {
  switch (code) {
    case 'PRIORITY':
      return {
        result:
          method.priorityRatio !== null
            ? `우선공급으로 ${method.priorityRatio}%를 먼저 뽑아요`
            : '우선공급 대상을 먼저 뽑아요',
        description: '남은 인원은 일반공급으로 뽑아요.',
      };
    case 'LOTTERY':
      // 앞 단계(순위·가점)와 상관없이 고정한다. 「가점까지 같으면」은 무엇이 같은지 모호하고
      // 가점 단계가 없는 공고에서는 틀린 말이라 바꿨다(-485, 11/11 지영).
      return {
        result: '자격을 갖춘 신청자 중에서 추첨해요',
        description: '예비 순번을 받을 수 있어요',
      };
    case 'APPLY_ORDER':
      return { result: '신청한 순서대로 뽑아요', description: getWaitlistText(method) };
    case 'UNTIL_QUOTA':
      return { result: '모집 인원이 찰 때까지 뽑아요', description: null };
    default:
      return { result: '공고문에서 확인해 주세요', description: null };
  }
}

function getWaitlistText(method: SelectionMethodTrack): string | null {
  const validity = method.waitlistValidity;
  return validity
    ? `뽑히지 않으면 예비 순번을 받아요. (${validity.value}${WAITLIST_UNITS[validity.unit]} 유효)`
    : null;
}

export interface RankStepCopy {
  state: StepState;
  result: string;
  isResultError: boolean;
  description: string | null;
}

// 아직 결론이 안 난 조건의 빠진 칸. 직접 확인 줄은 앱에서 입력할 칸이 없어 뺀다.
function listOpenMissingFields(conditions: EligibilityCondition[]): MissingField[] {
  return conditions
    .filter(
      (condition) => TODO_RESULTS.includes(condition.result) && !isDirectCheckCondition(condition),
    )
    .flatMap((condition) => condition.missingFields);
}

/**
 * 2단계 순위의 점·결과·설명(Figma `760:1116`·`792:1195` B·G·H).
 * 순위 조건 입력이 남았으면 연파랑, 없으면 남색 ✓.
 * 1~n순위 막대는 진행도처럼 읽혀 없앴다(-479, 11/06). 몇 순위까지 있는지는 조건 줄의 '<n>순위 · '로 보인다.
 * 순위 묶음은 공통 조건까지 합쳐 결론을 내므로 순위가 미정인 이유를 공통 조건에서 찾을 수 있다(-847).
 */
export function getRankStepCopy(
  rank: RankingResponse['rank'],
  rankConditions: EligibilityCondition[],
  commonConditions: EligibilityCondition[] = [],
): RankStepCopy {
  const hasRankTodo = rankConditions.some((condition) => TODO_RESULTS.includes(condition.result));

  if (rank.state === 'RANKED' && rank.value !== null) {
    const firstPending = rank.pendingHigherRanks.slice().sort((a, b) => a.rank - b.rank)[0];
    const basis = rank.basisConditions[0]?.sourceLabel;
    return {
      state: hasRankTodo || firstPending ? 'need' : 'done',
      result: `예상 ${rank.value}순위`,
      isResultError: false,
      description: firstPending
        ? `${getMissingFieldsPhrase(firstPending.missingFields)} ${firstPending.rank}순위가 될 수도 있어요.`
        : basis
          ? `${basis}${getDirectionalParticle(basis)} ${rank.value}순위예요.`
          : null,
    };
  }
  if (rank.state === 'NONE') {
    return {
      state: 'fail',
      result: '해당하는 순위가 없어요',
      isResultError: true,
      description: '순위 조건을 하나도 충족하지 않아요.',
    };
  }
  // UNDETERMINED. LOTTERY·NO_RANK_STEP은 순위 단계를 만들지 않아 여기 오지 않는다.
  // 순위 조건을 먼저 보고, 순위 조건이 다 정해졌으면 순위를 막고 있는 공통 조건의 빠진 칸을 쓴다.
  const rankMissingFields = rankConditions.flatMap((condition) => condition.missingFields);
  const missingFields =
    rankMissingFields.length > 0 ? rankMissingFields : listOpenMissingFields(commonConditions);
  return {
    state: 'need',
    result: '순위를 아직 몰라요',
    isResultError: false,
    description:
      missingFields.length > 0
        ? `${getMissingFieldsPhrase(missingFields)} 순위를 알 수 있어요.`
        : '공고문에서 순위 조건을 확인해 주세요.',
  };
}

export interface PointsCopy {
  state: StepState;
  /** '예상 5~8점' */
  result: string;
  /** ' / 최대 9점'. 총점을 모르면 null */
  maxText: string | null;
  /** 막대: 아는 점수·미확정 최대점·총점. 총점을 모르면 null */
  gauge: { known: number; pending: number; max: number } | null;
}

/** 3단계 가점의 결과 줄과 막대. 점수는 엔진 값을 그대로 쓰고 범위만 보여 준다. */
export function getPointsCopy(points: NonNullable<RankingResponse['points']>): PointsCopy {
  const pending = points.items
    .filter((item) => item.state === 'UNDETERMINED')
    .reduce((sum, item) => sum + item.maxPoints, 0);
  const hasPending = points.undeterminedCount > 0;
  const result =
    hasPending && points.maxTotal === null
      ? `예상 ${points.knownTotal}점 이상`
      : hasPending
        ? `예상 ${points.knownTotal}~${points.knownTotal + pending}점`
        : `예상 ${points.knownTotal}점`;
  return {
    state: hasPending ? 'need' : 'done',
    result,
    maxText: points.maxTotal !== null ? `  / 최대 ${points.maxTotal}점` : null,
    gauge:
      points.maxTotal !== null
        ? { known: Math.max(points.knownTotal, 0), pending, max: points.maxTotal }
        : null,
  };
}

/** 가점 항목 오른쪽 값. 감점은 '−1점 감점' */
export function getPointsItemValue(
  item: NonNullable<RankingResponse['points']>['items'][number],
): string {
  const points = item.points ?? 0;
  return points < 0 ? `−${Math.abs(points)}점 감점` : `${points}점`;
}

// ── 일정 탭(-343) ──

function formatDateTime(date: DateKey, time: string | null): string {
  return time ? `${formatDotDate(date)} ${time}` : formatDotDate(date);
}

const SCHEDULE_EVENT_NAMES: Record<ScheduleEventCode, string | null> = {
  NOTICE: '공고',
  APPLY: '접수',
  DOC_TARGET_ANNOUNCE: '서류제출 대상자 발표',
  DOC_SUBMIT: '서류 제출',
  APPLICATION_DELETE_DEADLINE: '신청 취소 마감',
  WINNER_ANNOUNCE: '당첨자 발표',
  CONTRACT: '계약',
  HOUSE_SEARCH_DEADLINE: '주택 물색 마감',
  MOVE_IN: '입주',
  OTHER: null,
};

/** 서버가 준 일정 코드가 FE가 아는 코드인지 확인한다. */
export function isScheduleEventCode(value: string): value is ScheduleEventCode {
  return Object.prototype.hasOwnProperty.call(SCHEDULE_EVENT_NAMES, value);
}

/** 일정 코드의 이름. 기타(`OTHER`)나 모르는 코드면 원문 표기를 쓴다(A16·A21 공통). */
export function getScheduleEventCodeName(code: string, sourceLabel: string): string {
  return (isScheduleEventCode(code) ? SCHEDULE_EVENT_NAMES[code] : null) ?? sourceLabel;
}

/**
 * 원문 표기 끝의 괄호가 바로 아래 날짜 줄과 같은 말이면 뗀다(-764).
 * 「서류제출 대상자 발표(17:00 이후)」는 날짜 줄에 시각이 있으면 「서류제출 대상자 발표」로,
 * 「계약 체결(당첨자 개별 통보)」는 날짜 줄이 「개별 안내」·「추후 공지」면 「계약 체결」로. 그 밖의 괄호(「서류 제출(방문)」)는 그대로.
 */
function stripDuplicateNameQualifier(name: string, event: ScheduleEvent): string {
  const match = /^(.*\S)\s*\(([^()]*)\)$/.exec(name);
  if (!match) {
    return name;
  }
  const [, base, inner] = match;
  const hasTimeBelow = Boolean(event.start?.time || event.end?.time);
  const isTimeQualifier = hasTimeBelow && /\d{1,2}:\d{2}/.test(inner);
  const isNoticeLaterQualifier = event.dateStatus !== 'FIXED' && /개별|추후|별도/.test(inner);
  return isTimeQualifier || isNoticeLaterQualifier ? base : name;
}

/**
 * 일정 단계 이름. 공고에 적힌 원문 표기(「신청접수」·「인터넷/모바일신청 서류제출 대상자 발표」)를 그대로 쓰고,
 * 원문이 없을 때만 코드 이름(「접수」)을 쓴다(A16, -617). 날짜 줄과 겹치는 끝 괄호는 뗀다(-764).
 * 모집 구분이 있으면 앞에 붙인다. 예: '재공급 · 신청접수'
 */
export function getScheduleEventName(event: ScheduleEvent): string {
  const sourceLabel = event.sourceLabel?.trim() || null;
  const codeName = isScheduleEventCode(event.event) ? SCHEDULE_EVENT_NAMES[event.event] : null;
  const name = sourceLabel
    ? stripDuplicateNameQualifier(sourceLabel, event)
    : (codeName ?? '기타 일정');
  return event.recruitGroup ? `${event.recruitGroup.name} · ${name}` : name;
}

/** 일정 날짜 줄. 확정이 아니면 원문 표기 그대로 두고, 없는 날짜를 만들지 않는다. */
export function getScheduleDateText(event: ScheduleEvent): string {
  if (event.dateStatus === 'TBD') {
    return event.sourceText ?? '추후 공지';
  }
  if (event.dateStatus === 'INDIVIDUAL_NOTICE') {
    return event.sourceText ?? '개별 안내';
  }
  if (!event.start) {
    // 마감일만 적힌 일정은 끝 날짜만 온다(-822). 「2027.02.24까지」
    return event.end
      ? `${formatDateTime(event.end.date, event.end.time ?? null)}까지`
      : '날짜 미확인';
  }
  const start = formatDateTime(event.start.date, event.start.time ?? null);
  if (!event.end) {
    if (event.timeQualifier === 'AFTER') {
      return `${start} 이후`;
    }
    return event.timeQualifier === 'BEFORE' ? `${start}까지` : start;
  }
  return `${start} ~ ${formatDateTime(event.end.date, event.end.time ?? null)}`;
}

/** done: 지난 단계, current: 오늘이 기간 안인 단계, upcoming: 아직 오지 않았거나 날짜가 확정되지 않은 단계 */
export type ScheduleStepState = 'done' | 'current' | 'upcoming';

export function getScheduleStepState(event: ScheduleEvent, today: DateKey): ScheduleStepState {
  if (event.dateStatus !== 'FIXED' || !event.start) {
    return 'upcoming';
  }
  if (getDayDiff(today, event.start.date) > 0) {
    return 'upcoming';
  }
  const lastDate = event.end?.date ?? event.start.date;
  return getDayDiff(today, lastDate) < 0 ? 'done' : 'current';
}

// ── 신청 방법·순위별 일정(-617) ──

/** 신청 방법 무리. 인터넷(PC·모바일 포함)과 현장·방문으로 나눈다 */
export type ScheduleChannelGroup = 'ONLINE' | 'OFFLINE';

const SCHEDULE_CHANNEL_GROUPS: Record<string, ScheduleChannelGroup> = {
  ONLINE: 'ONLINE',
  ONLINE_PC: 'ONLINE',
  ONLINE_MOBILE: 'ONLINE',
  ONSITE: 'OFFLINE',
  VISIT: 'OFFLINE',
};

export const SCHEDULE_CHANNEL_GROUP_LABELS: Record<ScheduleChannelGroup, string> = {
  ONLINE: '인터넷',
  OFFLINE: '현장·방문',
};

/** 같은 무리 안에서 더 나뉘는 신청 방법. 탭이 있어도 배지로 붙인다 */
const SCHEDULE_CHANNEL_DETAIL_LABELS: Record<string, string> = {
  ONLINE_PC: 'PC',
  ONLINE_MOBILE: '모바일',
};

const CHANNEL_GROUP_ORDER: ScheduleChannelGroup[] = ['ONLINE', 'OFFLINE'];

function listAppliesIfValues(event: ScheduleEvent, key: string): string[] {
  return (event.appliesIf ?? []).filter((item) => item.key === key).flatMap((item) => item.values);
}

/** 일정의 신청 방법 무리. 신청 방법 구분이 없거나 모르는 값뿐이면 빈 목록(모두에게 같은 일정) */
function listScheduleChannelGroups(event: ScheduleEvent): ScheduleChannelGroup[] {
  const groups = new Set(
    listAppliesIfValues(event, 'CHANNEL').flatMap((value) => SCHEDULE_CHANNEL_GROUPS[value] ?? []),
  );
  return CHANNEL_GROUP_ORDER.filter((group) => groups.has(group));
}

/** 「전체 일정」 위의 신청 방법 탭. 일정들의 무리가 둘 이상일 때만 그 무리들, 아니면 빈 목록(탭 없음) */
export function listScheduleChannelTabs(events: readonly ScheduleEvent[]): ScheduleChannelGroup[] {
  const groups = new Set(events.flatMap(listScheduleChannelGroups));
  const tabs = CHANNEL_GROUP_ORDER.filter((group) => groups.has(group));
  return tabs.length > 1 ? tabs : [];
}

const ONLINE_NAME_PATTERN = /전자|인터넷|온라인|모바일/;
const OFFLINE_NAME_PATTERN = /현장|방문/;

/**
 * 신청 방법 구분이 빠진 일정의 무리를 이름으로 짐작한다(-836). 「계약체결 전자계약」은 인터넷,
 * 「계약체결 현장계약」은 현장·방문(LH 동탄·화성). 두 쪽 말이 다 있거나 없으면 빈 목록(공통)
 */
function inferScheduleChannelGroupsFromName(event: ScheduleEvent): ScheduleChannelGroup[] {
  const name = event.sourceLabel ?? '';
  const isOnline = ONLINE_NAME_PATTERN.test(name);
  const isOffline = OFFLINE_NAME_PATTERN.test(name);
  if (isOnline === isOffline) {
    return [];
  }
  return isOnline ? ['ONLINE'] : ['OFFLINE'];
}

/**
 * 탭에 보일 일정: 그 무리의 일정과 신청 방법 구분이 없는 공통 일정. 원래 순서를 지킨다. group이 null이면 전부.
 * 구분이 빠진 일정은 이름으로 무리를 짐작해 거른다(탭이 있을 때만, 탭을 새로 만들지는 않는다).
 */
export function filterScheduleEventsByChannel(
  events: readonly ScheduleEvent[],
  group: ScheduleChannelGroup | null,
): ScheduleEvent[] {
  if (!group) {
    return [...events];
  }
  return events.filter((event) => {
    const explicitGroups = listScheduleChannelGroups(event);
    const groups =
      explicitGroups.length > 0 ? explicitGroups : inferScheduleChannelGroupsFromName(event);
    return groups.length === 0 || groups.includes(group);
  });
}

const RANK_VALUE = /^(\d+)(?:_(PRIORITY|GENERAL))?$/;
const RANK_SUFFIX_LABELS: Record<string, string> = { PRIORITY: '우선', GENERAL: '일반' };

/** 순위 배지. 예: ['1'] → '1순위', ['1', '2', '3'] → '1·2·3순위', ['1_GENERAL', '2'] → '1순위 일반·2순위' */
function getRankLabel(values: string[]): string | null {
  const ranks = values.flatMap((value) => {
    const match = RANK_VALUE.exec(value);
    return match
      ? [{ rank: match[1], suffix: match[2] ? RANK_SUFFIX_LABELS[match[2]] : null }]
      : [];
  });
  if (ranks.length === 0) {
    return null;
  }
  if (ranks.every((item) => !item.suffix)) {
    return `${ranks.map((item) => item.rank).join('·')}순위`;
  }
  return ranks
    .map((item) => (item.suffix ? `${item.rank}순위 ${item.suffix}` : `${item.rank}순위`))
    .join('·');
}

/** 소득 구간 배지. LE50 → '소득 50% 이하', 50TO70 → '소득 50~70%', GT70 → '소득 70% 초과'. 모르는 값은 뺀다 */
function getIncomeLabel(values: string[]): string | null {
  const labels = values.flatMap((value) => {
    const lessOrEqual = /^LE(\d+)$/.exec(value);
    if (lessOrEqual) {
      return [`${lessOrEqual[1]}% 이하`];
    }
    const range = /^(\d+)TO(\d+)$/.exec(value);
    if (range) {
      return [`${range[1]}~${range[2]}%`];
    }
    const greater = /^GT(\d+)$/.exec(value);
    return greater ? [`${greater[1]}% 초과`] : [];
  });
  return labels.length > 0 ? `소득 ${labels.join('·')}` : null;
}

/**
 * 일정 이름 옆 구분 배지(신청 방법·순위·소득 구간). 모르는 키·값은 붙이지 않는다.
 * 신청 방법 탭이 있으면 탭이 무리를 보여 주므로 PC·모바일처럼 더 나뉠 때만 붙이고,
 * 탭이 없으면 무리 이름(「인터넷」)도 붙인다.
 */
export function listScheduleConditionLabels(
  event: ScheduleEvent,
  hasChannelTabs: boolean,
): string[] {
  const channels = listAppliesIfValues(event, 'CHANNEL');
  const channelDetails = channels.flatMap((value) => SCHEDULE_CHANNEL_DETAIL_LABELS[value] ?? []);
  const channelLabels =
    channelDetails.length > 0
      ? channelDetails
      : hasChannelTabs
        ? []
        : listScheduleChannelGroups(event).map((group) => SCHEDULE_CHANNEL_GROUP_LABELS[group]);
  const rank = getRankLabel(listAppliesIfValues(event, 'RANK'));
  const income = getIncomeLabel(listAppliesIfValues(event, 'INCOME'));
  return [...channelLabels, ...(rank ? [rank] : []), ...(income ? [income] : [])];
}

// ── 순위·소득별 접수일 묶기(-836) ──

/** 묶은 접수 단계의 줄 하나. 배지는 순위만 적는다 */
export interface ScheduleApplyRow {
  key: string;
  /** 예: '1순위'·'1·2·3순위'. 순위 조건이 없으면 null(배지 없음) */
  rankLabel: string | null;
  /** 예: '11.16(월) 10:00 ~ 16:00' */
  dateText: string;
  /** 오늘 접수하는 줄. 날짜를 남색 굵게 보인다 */
  isToday: boolean;
}

/** 소득 구간 하나의 줄 무리. 소득 조건이 없는 줄은 `incomeLabel`이 null(작은 제목 없음) */
export interface ScheduleApplySection {
  incomeLabel: string | null;
  rows: ScheduleApplyRow[];
}

/** 타임라인 단계. 일정 한 건이거나, 순위·소득별로 날짜가 다른 접수 일정을 묶은 것 */
export type ScheduleStep =
  | { kind: 'event'; key: string; event: ScheduleEvent; state: ScheduleStepState }
  | {
      kind: 'applyGroup';
      key: string;
      name: string;
      state: ScheduleStepState;
      sections: ScheduleApplySection[];
    };

const WEEKDAY_SHORT_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

/** 순위나 소득 구간으로 나뉜 접수 일정 */
function isSplitApplyEvent(event: ScheduleEvent): boolean {
  return (
    event.event === 'APPLY' &&
    (listAppliesIfValues(event, 'RANK').length > 0 ||
      listAppliesIfValues(event, 'INCOME').length > 0)
  );
}

function getEventLastDate(event: ScheduleEvent): DateKey | null {
  return event.end?.date ?? event.start?.date ?? null;
}

/** 예: '11.16(월) 10:00'. 시각이 없으면 '11.16(월)' */
function formatShortDateTime(date: DateKey, time: string | null): string {
  const day = `${formatMonthDotDay(date)}(${WEEKDAY_SHORT_LABELS[getWeekday(date)]})`;
  return time ? `${day} ${time}` : day;
}

/** 묶은 줄의 날짜(Figma `2839:33`). 같은 날 끝나면 끝 시각만 적는다. 확정이 아니면 일정 날짜 줄과 같다 */
function getScheduleRowDateText(event: ScheduleEvent): string {
  if (event.dateStatus !== 'FIXED' || !event.start) {
    return getScheduleDateText(event);
  }
  const start = formatShortDateTime(event.start.date, event.start.time ?? null);
  if (!event.end) {
    if (event.timeQualifier === 'AFTER') {
      return `${start} 이후`;
    }
    return event.timeQualifier === 'BEFORE' ? `${start}까지` : start;
  }
  const endTime = event.end.time ?? null;
  const end =
    event.end.date === event.start.date ? endTime : formatShortDateTime(event.end.date, endTime);
  return end ? `${start} ~ ${end}` : start;
}

/** 묶은 줄들의 첫날~끝날을 모두 덮는, 순위·소득 조건 없는 접수 일정(예: 「인터넷 청약접수 11.16~11.19」) */
function findApplyPeriodEvent(
  events: readonly ScheduleEvent[],
  splitEvents: readonly ScheduleEvent[],
): ScheduleEvent | undefined {
  const fixedSplits = splitEvents.filter((event) => event.dateStatus === 'FIXED' && event.start);
  if (fixedSplits.length === 0) {
    return undefined;
  }
  const firstDate = fixedSplits
    .map((event) => event.start!.date)
    .reduce((first, date) => (getDayDiff(first, date) < 0 ? date : first));
  const lastDate = fixedSplits
    .map((event) => getEventLastDate(event)!)
    .reduce((last, date) => (getDayDiff(last, date) > 0 ? date : last));
  const recruitGroupId = splitEvents[0].recruitGroup?.id ?? null;
  return events.find((event) => {
    const periodLast = getEventLastDate(event);
    return (
      event.event === 'APPLY' &&
      !isSplitApplyEvent(event) &&
      (event.recruitGroup?.id ?? null) === recruitGroupId &&
      event.dateStatus === 'FIXED' &&
      event.start !== null &&
      periodLast !== null &&
      getDayDiff(event.start.date, firstDate) >= 0 &&
      getDayDiff(lastDate, periodLast) >= 0
    );
  });
}

/**
 * 소득 구간이 처음 나온 순서로 무리를 나누고, 무리 안은 원문 순서. 줄 key는 전체 일정에서의 자리로 만든다.
 * 순위·날짜가 똑같은 줄은 한 번만 둔다. 현장·방문 탭에 현장접수·방문접수가 같은 날 같은 시각으로 따로 오면
 * (GH 안성공도 참아름) 같은 줄이 두 번 보이기 때문이다.
 */
function listApplySections(
  events: readonly ScheduleEvent[],
  splitEvents: readonly ScheduleEvent[],
  today: DateKey,
): ScheduleApplySection[] {
  const sections: ScheduleApplySection[] = [];
  splitEvents.forEach((event) => {
    const incomeLabel = getIncomeLabel(listAppliesIfValues(event, 'INCOME'));
    const rankLabel = getRankLabel(listAppliesIfValues(event, 'RANK'));
    const dateText = getScheduleRowDateText(event);
    let section = sections.find((item) => item.incomeLabel === incomeLabel);
    if (!section) {
      section = { incomeLabel, rows: [] };
      sections.push(section);
    }
    if (section.rows.some((row) => row.rankLabel === rankLabel && row.dateText === dateText)) {
      return;
    }
    section.rows.push({
      key: `${event.event}-${events.indexOf(event)}`,
      rankLabel,
      dateText,
      isToday: getScheduleStepState(event, today) === 'current',
    });
  });
  return sections;
}

/** 묶은 단계 상태. 줄이나 전체 기간 가운데 하나라도 오늘이면 진행 중, 줄이 모두 지났으면 지남 */
function getApplyGroupState(
  splitEvents: readonly ScheduleEvent[],
  periodEvent: ScheduleEvent | undefined,
  today: DateKey,
): ScheduleStepState {
  const states = splitEvents.map((event) => getScheduleStepState(event, today));
  if (
    states.includes('current') ||
    (periodEvent && getScheduleStepState(periodEvent, today) === 'current')
  ) {
    return 'current';
  }
  return states.every((state) => state === 'done') ? 'done' : 'upcoming';
}

/** 묶은 접수 단계의 기본 제목. 전체 기간 일정이 없을 때 쓴다(원문 「신청접수 인터넷 청약 1순위」 같은 첫 줄 이름 대신) */
const APPLY_GROUP_DEFAULT_NAME = '신청접수';

function getApplyGroupName(splitEvents: readonly ScheduleEvent[], periodEvent?: ScheduleEvent) {
  if (periodEvent) {
    return getScheduleEventName(periodEvent);
  }
  const recruitGroup = splitEvents[0].recruitGroup;
  return recruitGroup
    ? `${recruitGroup.name} · ${APPLY_GROUP_DEFAULT_NAME}`
    : APPLY_GROUP_DEFAULT_NAME;
}

/** 단계 시작일. 묶은 단계는 가장 이른 줄의 날짜. 확정 날짜가 없으면 null */
function getStepStartDate(step: ScheduleStep, groupStarts: Map<string, DateKey | null>) {
  return step.kind === 'event'
    ? (step.event.start?.date ?? null)
    : (groupStarts.get(step.key) ?? null);
}

/** 일정 종류의 보통 순서. 날짜 없는 단계를 놓을 자리를 정할 때 쓴다. 모르는 코드·기타는 null */
const SCHEDULE_STAGE_ORDER: Partial<Record<string, number>> = {
  APPLY: 1,
  APPLICATION_DELETE_DEADLINE: 2,
  DOC_TARGET_ANNOUNCE: 3,
  DOC_SUBMIT: 4,
  WINNER_ANNOUNCE: 5,
  CONTRACT: 6,
  HOUSE_SEARCH_DEADLINE: 7,
  MOVE_IN: 8,
};

function getStepStage(step: ScheduleStep): number | null {
  return step.kind === 'applyGroup'
    ? (SCHEDULE_STAGE_ORDER.APPLY ?? null)
    : (SCHEDULE_STAGE_ORDER[step.event.event] ?? null);
}

/**
 * 날짜순으로 놓는다. 원문이 순위별 접수를 당첨자 발표 뒤에 적어도(GH 다산메트로) 접수가 앞에 온다.
 * 날짜가 없는 단계(「추후 개별안내」 등)는 일정 종류 순서로 자리를 찾는다. 예: 계약은 당첨자 발표 뒤(GH 안성).
 * 종류를 모르면 원문에서 바로 앞 단계 뒤에 붙어 다닌다.
 */
function sortScheduleStepsByDate(
  steps: ScheduleStep[],
  groupStarts: Map<string, DateKey | null>,
): ScheduleStep[] {
  const dated = steps.flatMap((step) => {
    const date = getStepStartDate(step, groupStarts);
    return date ? [{ date, stage: getStepStage(step) }] : [];
  });
  /** 종류 순서가 같거나 앞선 날짜 있는 단계 가운데 가장 늦은 날짜 */
  const findStageAnchor = (stage: number): DateKey | null =>
    dated
      .filter((item) => item.stage !== null && item.stage <= stage)
      .map((item) => item.date)
      .reduce<DateKey | null>(
        (last, date) => (last === null || getDayDiff(last, date) > 0 ? date : last),
        null,
      );

  let previous: DateKey | null = null;
  const keyed = steps.map((step, index) => {
    const date = getStepStartDate(step, groupStarts);
    const stage = getStepStage(step);
    const anchor = date ?? (stage !== null ? findStageAnchor(stage) : null) ?? previous;
    previous = anchor;
    return { step, index, stage, isAnchored: date === null, date: anchor };
  });
  keyed.sort((a, b) => {
    if (a.date !== b.date) {
      if (!a.date) {
        return -1;
      }
      if (!b.date) {
        return 1;
      }
      return getDayDiff(b.date, a.date);
    }
    if (a.isAnchored !== b.isAnchored) {
      return a.isAnchored ? 1 : -1;
    }
    if (a.stage !== null && b.stage !== null && a.stage !== b.stage) {
      return a.stage - b.stage;
    }
    return a.index - b.index;
  });
  return keyed.map((item) => item.step);
}

/**
 * 일정 탭 타임라인 단계(Figma 05-3 일정 `2839:33`, -836). 모집공고일은 빼고(시안에 없음) 날짜순으로 놓는다.
 * 순위·소득별로 날짜가 다른 접수 일정이 같은 모집 구분에 둘 이상이면 한 단계로 묶는다. 그 기간을 덮는 조건 없는
 * 접수 일정(예: 「인터넷 청약접수」)이 있으면 그 이름을 단계 제목으로 쓰고 따로 그리지 않는다. 없으면 「신청접수」.
 */
/**
 * 원문 한 줄이 일정 코드 둘로 온 것을 하나만 남긴다(-822). 「신청접수 및 서류제출」은 접수·서류 제출로,
 * 「계약 및 입주」는 계약·입주로 온다. 원문 이름이 있고 날짜·대상까지 같을 때만 앞의 것을 남긴다.
 */
function removeDuplicateScheduleEvents(events: readonly ScheduleEvent[]): ScheduleEvent[] {
  const seen = new Set<string>();
  return events.filter((event) => {
    if (!event.sourceLabel?.trim()) {
      return true;
    }
    const key = JSON.stringify([
      event.sourceLabel.trim(),
      event.dateStatus,
      event.start,
      event.end,
      event.timeQualifier,
      event.sourceText,
      event.condition,
      event.trackId,
      event.recruitGroup?.id ?? null,
      event.appliesIf ?? [],
    ]);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function listScheduleSteps(
  allEvents: readonly ScheduleEvent[],
  today: DateKey,
): ScheduleStep[] {
  const events = removeDuplicateScheduleEvents(
    allEvents.filter((event) => event.event !== 'NOTICE'),
  );
  const splitsByRecruitGroup = new Map<string | null, ScheduleEvent[]>();
  for (const event of events.filter(isSplitApplyEvent)) {
    const groupId = event.recruitGroup?.id ?? null;
    splitsByRecruitGroup.set(groupId, [...(splitsByRecruitGroup.get(groupId) ?? []), event]);
  }
  const groupedSplits = [...splitsByRecruitGroup.values()].filter((group) => group.length >= 2);
  const periodEvents = new Map(
    groupedSplits.map((splitEvents) => [splitEvents, findApplyPeriodEvent(events, splitEvents)]),
  );

  const steps: ScheduleStep[] = [];
  const groupStarts = new Map<string, DateKey | null>();
  events.forEach((event, index) => {
    const key = `${event.event}-${index}`;
    const splitEvents = groupedSplits.find((group) => group.includes(event));
    if (splitEvents) {
      if (splitEvents[0] === event) {
        const periodEvent = periodEvents.get(splitEvents);
        const starts = splitEvents.flatMap((item) => (item.start ? [item.start.date] : []));
        groupStarts.set(
          key,
          starts.length > 0
            ? starts.reduce((first, date) => (getDayDiff(first, date) < 0 ? date : first))
            : null,
        );
        steps.push({
          kind: 'applyGroup',
          key,
          name: getApplyGroupName(splitEvents, periodEvent),
          state: getApplyGroupState(splitEvents, periodEvent, today),
          sections: listApplySections(events, splitEvents, today),
        });
      }
      return;
    }
    if ([...periodEvents.values()].includes(event)) {
      return;
    }
    steps.push({ kind: 'event', key, event, state: getScheduleStepState(event, today) });
  });
  return sortScheduleStepsByDate(steps, groupStarts);
}

// ── 공고 정보 탭(-347) ──

/** 공급기관 이름과 홈페이지. API에 없어 FE가 기관 코드로 고정해 둔다. */
const AGENCY_INFO: Record<AgencyCode, { fullName: string; homepageUrl: string }> = {
  LH: { fullName: '한국토지주택공사', homepageUrl: 'https://www.lh.or.kr' },
  SH: { fullName: '서울주택도시공사', homepageUrl: 'https://www.i-sh.co.kr' },
  GH: { fullName: '경기주택도시공사', homepageUrl: 'https://www.gh.or.kr' },
};

export function getAgencyInfo(agency: AgencyCode): { fullName: string; homepageUrl: string } {
  return AGENCY_INFO[agency];
}

const NOTICE_FILE_KIND_NAMES: Record<NoticeFile['kind'], string | null> = {
  NOTICE: '공고문',
  APPENDIX: '별표',
  QNA: 'Q&A',
  CHANGE_NOTE: '변경 안내',
  HOUSE_LIST: '주택목록',
  FORM: '양식',
  OTHER: null,
};

interface ParsedNoticeFileName {
  /** 확장자와 맨 앞 `[…]` 머리말을 뺀 이름. 파일명이 비었으면 '' */
  name: string;
  /** 머리말의 번호. '[양식3-필수]' → 3. 없으면 null */
  number: number | null;
}

const FILE_NAME_HEAD_PATTERN = /^\[([^\]]*)\]\s*/;

/**
 * 기관 파일명을 읽기 좋게 나눈다(S15P31A303-466).
 * 예: '[양식1-필수]개인정보수집이용및제3자제공동의서(개정).hwpx' → 이름 '개인정보…(개정)', 번호 1.
 * 머리말을 빼면 이름이 비는 경우는 머리말을 그대로 둔다. 머리말의 「필수」는 쓰지 않는다(-758).
 */
function parseNoticeFileName(fileName: string): ParsedNoticeFileName {
  const trimmed = fileName.trim();
  const dotIndex = trimmed.lastIndexOf('.');
  const withoutExtension = dotIndex > 0 ? trimmed.slice(0, dotIndex) : trimmed;
  const headMatch = FILE_NAME_HEAD_PATTERN.exec(withoutExtension);
  const head = headMatch?.[1] ?? '';
  const rest = headMatch ? withoutExtension.slice(headMatch[0].length) : withoutExtension;
  const numberMatch = /\d+/.exec(head);
  return {
    name: rest.trim() === '' ? withoutExtension : rest.trim(),
    number: numberMatch ? Number(numberMatch[0]) : null,
  };
}

/**
 * 화면에 쓸 파일 형식 이름. 예: 'PDF', 'HWPX'.
 * 서버 형식이 `OTHER`면 코드 대신 파일명 확장자를 쓰고('위치도.jpg' → 'JPG'), 확장자도 없으면 null.
 */
function getNoticeFileFormatName(format: NoticeFileFormat, fileName: string): string | null {
  if (format !== 'OTHER') {
    return format;
  }
  const extension = /\.([A-Za-z0-9]{1,5})$/.exec(fileName.trim())?.[1];
  return extension ? extension.toUpperCase() : null;
}

/** 첨부 하나를 열거나 받는 데 필요한 값. 원본 파일(`originalFile`)도 같은 모양이다. */
export type NoticeFileTarget = Pick<NoticeFile, 'fileId' | 'openAction' | 'sourceUrl'>;

/**
 * 줄 설명(-758·-768, Figma 05-4 확정 `2268:2454`). 받는 파일의 형식 이름만 쓴다(오른쪽 내려받기 아이콘이 받는다는 뜻).
 * 앱이 받아 두지 못한 기관 원문(`EXTERNAL_LINK`)도 주소가 기관 파일 받기 주소(LH `lhFile.do` 등)라 같게 쓴다.
 */
function getNoticeFileActionText(
  target: Pick<NoticeFile, 'format'>,
  fileName: string,
): string | null {
  return getNoticeFileFormatName(target.format, fileName);
}

const ORIGINAL_DOCUMENT_FORMATS: readonly NoticeFileFormat[] = ['HWP', 'HWPX'];

/** 확장자를 뺀 파일 이름(소문자). 짝 찾기에 쓴다 */
function getFileNameStem(fileName: string): string {
  return fileName
    .trim()
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .toLowerCase();
}

/**
 * 따로 온 원본을 보기용 PDF에 붙인다(-768). 같은 종류이고 확장자를 뺀 이름이 같은 HWP·HWPX가 있으면
 * PDF의 `originalFile`로 붙이고 그 줄은 뺀다. LH는 공고문 PDF와 HWPX를 같은 이름으로 함께 올리는데, 수집은
 * HWPX를 받지 않고(`EXTERNAL_LINK`) 따로 준다(11/13 실서버 71개 중 61개). 백엔드가 붙여 주면 할 일이 없다.
 */
function attachSeparateOriginals(files: readonly NoticeFile[]): NoticeFile[] {
  const attachedIds = new Set<string>();
  const attached = files.map((file) => {
    const stem = getFileNameStem(file.fileName);
    if (file.openAction !== 'PDF_VIEWER' || file.originalFile || stem === '') {
      return file;
    }
    const original = files.find(
      (candidate) =>
        candidate.kind === file.kind &&
        ORIGINAL_DOCUMENT_FORMATS.includes(candidate.format) &&
        !attachedIds.has(candidate.fileId) &&
        getFileNameStem(candidate.fileName) === stem,
    );
    if (!original) {
      return file;
    }
    attachedIds.add(original.fileId);
    const { fileId, format, openAction, sourceUrl } = original;
    return { ...file, originalFile: { fileId, format, openAction, sourceUrl } };
  });
  return attached.filter((file) => !attachedIds.has(file.fileId));
}

/** 문서 줄 설명. 원본도 받을 수 있으면 형식을 잇는다. 예: 'PDF · HWPX' */
function getDocumentActionText(file: NoticeFile): string | null {
  const text = getNoticeFileActionText(file, file.fileName);
  const original = file.originalFile;
  if (!text || !original) {
    return text;
  }
  const originalFormat = getNoticeFileFormatName(original.format, '');
  return originalFormat ? `${text} · ${originalFormat}` : text;
}

export interface NoticeFileRowCopy {
  file: NoticeFile;
  title: string;
  /** 없으면 null */
  description: string | null;
}

/** 제출 양식 줄. 누르면 `target`을 받는다 */
export interface NoticeFormRowCopy extends NoticeFileRowCopy {
  target: NoticeFileTarget;
}

export interface NoticeFileSections {
  /** 읽는 문서(공고문·별표·Q&A·변경 안내·주택목록). 공고문을 앞에, 나머지는 받은 순서 */
  documents: NoticeFileRowCopy[];
  /** 제출 양식 묶음(받은 순서) */
  forms: NoticeFormRowCopy[];
}

/**
 * 원문·첨부파일·제출 양식 줄 문구(Figma 05 확정 `2230:3112`, -466·-758).
 * 읽고 내는 문서만 보인다. 기관이 「기타」로 붙인 첨부(`OTHER`: 단지 조감도·배치도·위치도 같은 그림, 카탈로그,
 * 참고 자료)는 뺀다(11/13 결정. 실서버 첨부 407개 중 205개, 한 공고에 44개까지). 원문은 기관 공고 페이지에서 본다.
 * - 읽는 문서: 하나뿐인 종류는 종류 이름. 같은 종류가 여럿이고 형식이 다르면 '공고문 PDF'처럼
 *   종류+형식, 형식이 겹치면 정리한 파일명에 설명 앞 종류 이름.
 * - 제출 양식: '번호. 이름'. 번호는 모든 양식 머리말에 숫자가 있으면 그 숫자, 아니면 받은 순서.
 *   양식은 채워서 내는 파일이라, 보기용 PDF로 바뀐 양식도 원본(HWP·HWPX)을 받는다.
 * 파일명이 비었으면 종류 이름 → 기관 라벨 순으로 쓴다.
 */
export function getNoticeFileSections(files: readonly NoticeFile[]): NoticeFileSections {
  const documentFiles = attachSeparateOriginals(
    files.filter((file) => file.kind !== 'FORM' && file.kind !== 'OTHER'),
  );
  const documents = [
    ...documentFiles.filter((file) => file.kind === 'NOTICE'),
    ...documentFiles.filter((file) => file.kind !== 'NOTICE'),
  ].map((file) => getDocumentRowCopy(file, documentFiles));
  const formFiles = files.filter((file) => file.kind === 'FORM');
  const parsedForms = formFiles.map((file) => parseNoticeFileName(file.fileName));
  const hasAllNumbers = parsedForms.every((parsed) => parsed.number !== null);
  const forms = formFiles.map((file, index) => {
    const parsed = parsedForms[index];
    const number = hasAllNumbers ? parsed.number : index + 1;
    const name = parsed.name || (file.categoryLabel ?? '양식');
    const original = file.originalFile;
    // 원본이 없는 양식은 그 파일을 받는다. 뷰어로 여는 PDF 양식이어도 받기다.
    const target: NoticeFileTarget = original ?? {
      fileId: file.fileId,
      openAction: file.openAction === 'PDF_VIEWER' ? 'DOWNLOAD' : file.openAction,
      sourceUrl: file.sourceUrl,
    };
    const description = original
      ? getNoticeFileActionText(original, '')
      : getNoticeFileActionText(file, file.fileName);
    return { file, title: `${number}. ${name}`, description, target };
  });
  return { documents, forms };
}

function getDocumentRowCopy(file: NoticeFile, files: readonly NoticeFile[]): NoticeFileRowCopy {
  const kindName = NOTICE_FILE_KIND_NAMES[file.kind];
  const actionText = getDocumentActionText(file);
  const parsedName = parseNoticeFileName(file.fileName).name;

  // `OTHER`는 위에서 빼서 여기 오지 않는다. 종류 이름이 없는 종류가 새로 생기면 파일명으로 보인다.
  if (kindName === null) {
    return {
      file,
      title: parsedName || (file.categoryLabel ?? file.fileName),
      description: actionText,
    };
  }
  const sameKindFiles = files.filter((item) => item.kind === file.kind);
  if (sameKindFiles.length === 1) {
    return { file, title: kindName, description: actionText };
  }
  const hasDistinctFormats =
    new Set(sameKindFiles.map((item) => item.format)).size === sameKindFiles.length;
  if (hasDistinctFormats) {
    const formatName = getNoticeFileFormatName(file.format, file.fileName);
    const title = formatName ? `${kindName} ${formatName}` : kindName;
    // 제목에 형식이 있어 설명(형식 이름)은 겹친다.
    return { file, title, description: null };
  }
  return parsedName
    ? { file, title: parsedName, description: [kindName, actionText].filter(Boolean).join(' · ') }
    : { file, title: kindName, description: actionText };
}

// ── 주택 탭·주택 상세(-198) ──

/** 신청자 유형 이름. 예: '청년' */
export function getApplicantTypeLabel(type: ApplicantType): string {
  return APPLICANT_TYPE_LABELS[type];
}

/** 화면 이동 파라미터처럼 문자열로 받은 값이 신청자 유형인지 확인한다. */
export function isApplicantType(value: string): value is ApplicantType {
  return Object.prototype.hasOwnProperty.call(APPLICANT_TYPE_LABELS, value);
}

const WON_PER_MAN = 10_000;

/** 원 → '3,120만' / '4만 2,000' / '9,500'. 뒤에 '원'은 붙이지 않는다. */
export function formatManUnit(amount: number): string {
  const man = Math.floor(amount / WON_PER_MAN);
  const rest = amount % WON_PER_MAN;
  if (man === 0) {
    return rest.toLocaleString();
  }
  return rest === 0
    ? `${man.toLocaleString()}만`
    : `${man.toLocaleString()}만 ${rest.toLocaleString()}`;
}

/** 원 → '3,120만 원'. 만 원 아래 값이 있으면 '4만 2,000원' */
export function formatWon(amount: number): string {
  const text = formatManUnit(amount);
  return amount % WON_PER_MAN === 0 && amount >= WON_PER_MAN ? `${text} 원` : `${text}원`;
}

/** '3,120만~5,340만 원'. 같으면 하나만 */
export function formatWonRange(range: { min: number; max: number }): string {
  return range.min === range.max
    ? formatWon(range.min)
    : `${formatManUnit(range.min)}~${formatWon(range.max)}`;
}

const SQUARE_METERS_PER_PYEONG = 3.3058;

/** 전용면적 줄. 예: '전용 26㎡ · 약 8평'. 공고 표기의 소수는 둘째 자리까지 */
export function getAreaText(exclusiveArea: number): string {
  const area = Math.round(exclusiveArea * 100) / 100;
  return `전용 ${area}㎡ · 약 ${Math.round(exclusiveArea / SQUARE_METERS_PER_PYEONG)}평`;
}

const UNVERIFIED_RENT_TEXT = '확인 중';

/** 값 상태 문구. 값이 있으면(PRESENT) null */
export function getRentStatusText(status: RentValueStatus): string | null {
  switch (status) {
    case 'PRESENT':
      return null;
    case 'NOT_APPLICABLE':
      return '해당 없음';
    case 'NOT_STATED':
      return '공고 미기재';
    case 'INDIVIDUAL_NOTICE':
      return '추후 개별 안내';
    case 'UNVERIFIED':
      return UNVERIFIED_RENT_TEXT;
  }
}

type RentAmountField = 'deposit' | 'monthlyRent';

const RENT_AMOUNT_FIELDS: RentAmountField[] = ['deposit', 'monthlyRent'];

/**
 * 임대조건 금액 한 칸. 값이 없으면 값 상태 문구를 보여 준다.
 * 값이 있다는데(PRESENT) 금액이 비었으면: 전세의 월 임대료는 구조상 없어 '없음',
 * 호별형처럼 금액 대신 시세 비율이 있으면 그 원문 표기(A17), 그 밖은 금액을 확인하지 못한 것으로 '확인 중'.
 */
export function getRentAmountText(row: RentConditionRow, field: RentAmountField): string {
  const statusText = getRentStatusText(row.valueStatus);
  if (statusText) {
    return statusText;
  }
  const amount = row[field];
  if (amount !== null) {
    return formatWon(amount);
  }
  if (row.rentStructure === 'JEONSE' && field === 'monthlyRent') {
    return '없음';
  }
  return row.marketRateRatio?.sourceText ?? UNVERIFIED_RENT_TEXT;
}

/**
 * 임대조건 한 장의 안내 줄: 금액 칸에 보이지 않은 시세 비율뿐이다.
 * 값 상태 문장(「공급기관이 금액을 따로 알려 줘요」 등)은 금액 칸의 「추후 개별 안내」「공고 미기재」와 같은 말이고,
 * 금액 기준 단서(`amountBasisNote`, 「청년 소득없음」 같은 공고 원문)는 뜻이 안 통해 둘 다 보이지 않는다(-780).
 */
export function listRentRowNotes(row: RentConditionRow): string[] {
  const amountTexts = RENT_AMOUNT_FIELDS.map((field) => getRentAmountText(row, field));
  const sourceText = row.marketRateRatio?.sourceText ?? null;
  return sourceText !== null && !amountTexts.includes(sourceText) ? [sourceText] : [];
}

/** 추출 조건 키 한 조각(`GROUP=GA`)의 칩 이름. 값은 추출이 자유롭게 지어 알려진 것만 바꾼다(-793·-807). */
const RENT_CONDITION_LABELS: Record<string, string> = {
  'GROUP=GA': '「가」군',
  'GROUP=가': '「가」군',
  'GROUP=NA': '「나」군',
  'GROUP=나': '「나」군',
  'INCOME=PRESENT': '소득 있음',
  'INCOME=ABSENT': '소득 없음',
  'INCOME=NONE': '소득 없음',
  'INCOME=LE50': '소득 50% 이하',
  'INCOME=GT50_LE100': '소득 50% 초과 100% 이하',
  'INCOME=RECIPIENT': '수급자',
  'INCOME=OTHER': '그 외',
  'HOUSING_BENEFIT=Y': '주거급여수급자',
  'HOUSING_BENEFIT=N': '주거급여 비수급자',
};

/**
 * 공급 대상(`TARGET=…`) 값의 이름(-807). 서로 다른 계층을 한 금액으로 묶은 값은 「/」로 잇는다
 * (전주1산단 36A 「산업단지근로자, 신혼부부·한부모가족」 한 줄). 「·」는 「신혼부부·한부모」처럼 한 계층 이름 안에만 쓴다.
 */
const RENT_TARGET_LABELS: Record<string, string> = {
  ELDERLY: '고령자',
  YOUTH: '청년',
  STUDENT: '대학생',
  NEWLYWED: '신혼부부',
  HOUSING_BENEFIT: '주거급여수급자',
  INDUSTRIAL_WORKER: '산업단지 근로자',
  YOUTH_INCOME: '청년(소득 있음)',
  STUDENT_YOUTH_NOINCOME: '대학생/청년(소득 없음)',
  INDUSTRIAL_WORKER_NEWLYWED: '산업단지 근로자/신혼부부·한부모',
  // 과천 S12 36A 「고령자(주거약자용外)」: 주거약자용이 아닌 주택의 고령자 행(같은 주택형에 신혼부부 행과 금액이 다르다)
  ELDERLY_OTHER: '고령자(주거약자용 외)',
  // 한글 원값도 줄임말은 같은 이름으로 맞춘다(동탄 958)
  산단근로자: '산업단지 근로자',
};

/** 표에 없는 영문 값을 읽을 때 쓰는 말. 한 단어라도 모르면 영문을 보이지 않고 「기타 조건」이다(-807) */
const RENT_CONDITION_WORDS: Record<string, string> = {
  ELDERLY: '고령자',
  YOUTH: '청년',
  STUDENT: '대학생',
  NEWLYWED: '신혼부부',
  INCOME: '소득',
  NOINCOME: '소득 없음',
  RECIPIENT: '수급자',
  INDUSTRIAL: '산업단지',
  WORKER: '근로자',
};

const UNKNOWN_RENT_CONDITION = '기타 조건';

/**
 * 같은 주택형에서 금액을 가르는 조건 키(A17 `condition.key`)의 칩 이름(-793).
 * 알려진 키는 사람 말로, `RANK=2,3`은 「2·3순위」, `BAND=1`·`INCOME_TIER=1`·`TIER=1`은 「1구간」, `HOUSEHOLD=3`은
 * 「3인 가구」다. 공급 대상(`TARGET`)은 계층 이름이고, 한글 원값은 쉼표를 「/」로, 「有·無」를 「있음·없음」으로 바꾼다.
 * 그 밖은 `=` 뒤 값을 흔한 말로 읽고, 영문이 남으면 「기타 조건」이다(화면에 영문 코드를 보이지 않는다, -807).
 * 조건이 여럿이면(`HOUSING_BENEFIT=Y,HOUSEHOLD=3`) 「 · 」로 잇는다. 전원 대상(null·'ALL')은 '전체'.
 */
export function getRentConditionLabel(key: string | null): string {
  if (key === null || key === 'ALL') {
    return '전체';
  }
  const parts = key.split(',').reduce<string[]>((pieces, piece) => {
    // 「RANK=2,3」처럼 값만 이어진 조각은 앞 조각의 값에 붙인다
    if (!piece.includes('=') && pieces.length > 0) {
      pieces[pieces.length - 1] = `${pieces[pieces.length - 1]},${piece}`;
      return pieces;
    }
    return [...pieces, piece];
  }, []);
  return parts.map(getRentConditionPartLabel).join(' · ');
}

function getRentConditionPartLabel(part: string): string {
  const known = RENT_CONDITION_LABELS[part.trim()];
  if (known) {
    return known;
  }
  const [rawName, rawValue = ''] = part.split('=');
  const name = rawName.trim();
  const value = rawValue.trim();
  const values = value.split(',').map((item) => item.trim());
  if (name === 'RANK') {
    return `${values.join('·')}순위`;
  }
  if (name === 'BAND' || name === 'INCOME_TIER' || name === 'TIER') {
    return `${values.join('·')}구간`;
  }
  if (name === 'HOUSEHOLD' && /^\d+$/.test(value)) {
    return `${value}인 가구`;
  }
  if (name === 'CHANNEL' && SCHEDULE_CHANNEL_GROUPS[value]) {
    return SCHEDULE_CHANNEL_GROUP_LABELS[SCHEDULE_CHANNEL_GROUPS[value]];
  }
  if (name === 'TARGET' && RENT_TARGET_LABELS[value]) {
    return RENT_TARGET_LABELS[value];
  }
  return readRentConditionValue(value || name);
}

/** 표에 없는 값. 한글 원값은 쉼표를 「/」로, 「有·無」를 「있음·없음」으로 맞추고, 영문은 흔한 말로 읽는다 */
function readRentConditionValue(text: string): string {
  const korean = text
    .replaceAll(',', '/')
    .replaceAll('有', ' 있음')
    .replaceAll('無', ' 없음')
    .trim();
  if (!/[A-Za-z]/.test(korean)) {
    return korean || UNKNOWN_RENT_CONDITION;
  }
  const words = text.split(/[_\s]+/).filter((word) => word !== '');
  const read = words.map((word) => RENT_CONDITION_WORDS[word.toUpperCase()]);
  return read.every((word) => word !== undefined) && read.length > 0
    ? read.join(' ')
    : UNKNOWN_RENT_CONDITION;
}

/** 임대조건 행 이름. 단지형은 주택형, 호별형은 주택(동·호), 그 밖은 '공통' */
export function getRentRowTitle(row: RentConditionRow): string {
  if (row.houseType) {
    return row.houseType;
  }
  if (row.house) {
    const houseName = [row.house.buildingName, row.house.dong, row.house.ho]
      .filter((part): part is string => Boolean(part))
      .join(' ');
    return houseName || row.house.address || '주택';
  }
  return '공통';
}

// 보증금 전환(A18). 계산은 BE가 하고(`steps`), FE는 고른 단계만 보인다.
// 계산할 수 없는 상태(규정 없음·기준 미확인·기본 금액 없음)는 화면이 칸째 빼서 문구가 없다(-780).

/**
 * 계산은 되지만 확정하지 못한 방향의 안내(-755 부분 결과). 없으면 null.
 * 예: '감액 전환은 공고문에서 확인해 주세요.'
 */
export function getIncompleteDirectionText(conversion: DepositConversionResponse): string | null {
  if (conversion.state !== 'AVAILABLE' || conversion.incompleteDirections.length === 0) {
    return null;
  }
  const names = conversion.incompleteDirections.map((direction) =>
    direction === 'DEPOSIT_INCREASE' ? '증액' : '감액',
  );
  return `${names.join('·')} 전환은 공고문에서 확인해 주세요.`;
}

/** 기본 보증금이 있는 단계 번호. 없으면 가운데 */
export function findBaseConversionStepIndex(conversion: DepositConversionResponse): number {
  const index = conversion.steps.findIndex((step) => step.deposit === conversion.base?.deposit);
  return index >= 0 ? index : Math.floor(conversion.steps.length / 2);
}

/** 단지 생활시설 거리(A28). 1km 미만은 m, 이상은 소수 한 자리 km. 예: 624 → '624m', 1000 → '1km' */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  const km = Math.round(meters / 100) / 10;
  return `${km}km`;
}

/**
 * 주변 시설 수 문장(-746). 있으면 앞(보통)과 굵게 쓸 부분으로 나누고, 없으면 한 문장이다.
 * 예: { lead: '1km 안에', strong: '지하철역 1곳' }, { lead: '1km 안에 지하철역이 없어요', strong: null }
 */
export function getNearbyCountText(
  label: string,
  count: number,
  radiusM: number,
): { lead: string; strong: string | null } {
  const lead = `${formatDistance(radiusM)} 안에`;
  if (count > 0) {
    return { lead, strong: `${label} ${count}곳` };
  }
  return { lead: `${lead} ${label}${hasFinalConsonant(label) ? '이' : '가'} 없어요`, strong: null };
}

/** 공고 상세 하단 왼쪽 버튼(Figma 11/14 `2483:1962` ⑦). 공고문 PDF를 앱 안에서 연다 */
export const NOTICE_FILE_BUTTON_LABEL = '공고문 보기';

/**
 * 공고 상세 하단 오른쪽 버튼 글자(Figma 11/14 `2483:1962` ⑦). 어느 경우든 앱 밖으로 나가 ↗를 붙인다.
 * 접수 중에만 신청으로 보내고, 접수 전·마감에는 기관 웹페이지를 열어 「보기」라고 말한다.
 * 기관을 모르면 「공급기관에서 보기」다. 가는 곳(A14 `applyUrl`)은 세 경우 모두 같고 글자만 다르다.
 */
export function getNoticeApplyButtonLabel(status: ReceiptStatus, agency: AgencyCode): string {
  if (status === 'OPEN') {
    return '신청하러 가기 ↗';
  }
  return `${AGENCY_LABELS[agency] ?? '공급기관'}에서 보기 ↗`;
}
