// 신청 기록 등록의 화면 규칙. 칸 표시·자동 선택·단계 수·③ 선택지는 명세 B9와 Figma 「07-3 ② 분기」를 따른다.

import type { ApplicantType, SupplyClass } from '@/features/noticeDetail/types';
import { ALL_STATUS_OPTIONS, STATUS_FLOWS } from '@/utils/statusFlow';
import type { StatusFlow } from '@/features/home/types';

import type {
  ActiveRecordItem,
  ApplicationFormResponse,
  FieldAnswer,
  ManualNoticeInput,
  PriorityCategoryOption,
  RecordAnswers,
  RecordField,
  RecordStatusChoice,
  RecordStatusFields,
} from './types';

export type RecordStep =
  'search' | 'items' | 'status' | 'confirm' | 'manualInput' | 'manualConfirm';

const FIELD_ORDER: readonly RecordField[] = ['applicantType', 'supplyClass', 'priorityCategory'];

const NOT_PROVIDED = { answerState: 'NOT_PROVIDED' } as const;

function getAnsweredValue<T extends string>(answer: FieldAnswer<T>): T | null {
  return answer.answerState === 'ANSWERED' ? answer.value : null;
}

function isNotProvided(answer: FieldAnswer<string>): boolean {
  return answer.answerState === 'NOT_PROVIDED';
}

/** 공고의 신청자 유형 선택지(중복 제거). */
export function listApplicantTypes(form: ApplicationFormResponse): ApplicantType[] {
  return [...new Set(form.tracks.map((track) => track.applicantType))];
}

/** 공급구분 선택지. 신청자 유형을 골랐으면 그 유형에 있는 값만 보인다. */
export function listSupplyClasses(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
): SupplyClass[] {
  const applicantType = getAnsweredValue(answers.applicantType);
  const tracks = applicantType
    ? form.tracks.filter((track) => track.applicantType === applicantType)
    : form.tracks;
  return [...new Set(tracks.map((track) => track.supplyClass))];
}

/** 두 칸을 모두 골랐을 때의 신청 구분. 하나라도 모르면 null이다. */
function findTrackId(form: ApplicationFormResponse, answers: RecordAnswers): string | null {
  const applicantType = getAnsweredValue(answers.applicantType);
  const supplyClass = getAnsweredValue(answers.supplyClass);
  const matched = form.tracks.find(
    (track) => track.applicantType === applicantType && track.supplyClass === supplyClass,
  );
  return matched?.trackId ?? null;
}

/** 고른 신청 구분의 선정순위 선택지. 신청 구분을 모르면 고를 수 있는 값이 없다. */
export function listPriorityOptions(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
): PriorityCategoryOption[] {
  const trackId = findTrackId(form, answers);
  return form.priorityCategoryOptions.filter((option) => option.trackId === trackId);
}

/** 선택지가 하나뿐인 칸을 채운다. 앞 칸을 답하기 전에는 뒤 칸을 채우지 않는다. */
function fillSingleChoices(form: ApplicationFormResponse, answers: RecordAnswers): RecordAnswers {
  const filled = { ...answers };

  const applicantTypes = listApplicantTypes(form);
  if (isNotProvided(filled.applicantType) && applicantTypes.length === 1) {
    filled.applicantType = { answerState: 'ANSWERED', value: applicantTypes[0], basis: 'AUTO' };
  }

  const supplyClasses = listSupplyClasses(form, filled);
  if (
    isNotProvided(filled.supplyClass) &&
    !isNotProvided(filled.applicantType) &&
    supplyClasses.length === 1
  ) {
    filled.supplyClass = { answerState: 'ANSWERED', value: supplyClasses[0], basis: 'AUTO' };
  }

  const priorityOptions = listPriorityOptions(form, filled);
  if (isNotProvided(filled.priorityCategory) && priorityOptions.length === 1) {
    filled.priorityCategory = {
      answerState: 'ANSWERED',
      value: priorityOptions[0].optionId,
      basis: 'AUTO',
    };
  }

  return filled;
}

function getSuggestedAnswer<T extends string>(field: {
  inputMode: string;
  suggested: T | null;
  suggestedBasis: 'MY_TRACK' | 'ASSESSMENT' | null;
}): FieldAnswer<T> {
  if (field.inputMode === 'PREFILLED' && field.suggested && field.suggestedBasis) {
    return { answerState: 'ANSWERED', value: field.suggested, basis: field.suggestedBasis };
  }
  return NOT_PROVIDED;
}

/** ② 첫 값. 추천이 있는 칸과 선택지가 하나뿐인 칸만 채운다. 선정순위는 추천하지 않는다. */
export function createInitialAnswers(form: ApplicationFormResponse): RecordAnswers {
  return fillSingleChoices(form, {
    applicantType: getSuggestedAnswer(form.fields.applicantType),
    supplyClass: getSuggestedAnswer(form.fields.supplyClass),
    priorityCategory: NOT_PROVIDED,
  });
}

/** 칸 하나를 바꾼다. 뒤 칸은 앞 칸에 따라 선택지가 달라져서 비운다. */
export function updateAnswer<F extends RecordField>(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
  field: F,
  answer: RecordAnswers[F],
): RecordAnswers {
  const changed: RecordAnswers = { ...answers, [field]: answer };
  for (const laterField of FIELD_ORDER.slice(FIELD_ORDER.indexOf(field) + 1)) {
    changed[laterField] = NOT_PROVIDED;
  }
  return fillSingleChoices(form, changed);
}

export function isFieldShown(form: ApplicationFormResponse, field: RecordField): boolean {
  return form.fields[field].inputMode !== 'HIDDEN';
}

/** 칸을 누를 수 있는지. 앞 칸을 고르기 전이거나 고를 값이 없으면 비활성이다. */
export function isFieldEnabled(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
  field: RecordField,
): boolean {
  if (field === 'supplyClass') {
    return !isNotProvided(answers.applicantType);
  }
  if (field === 'priorityCategory') {
    return listPriorityOptions(form, answers).length > 0;
  }
  return true;
}

/** ②의 「다음」. 고를 수 있는 칸은 값이나 「기억나지 않아요」 중 하나를 골라야 한다. */
export function canLeaveItemsStep(form: ApplicationFormResponse, answers: RecordAnswers): boolean {
  return FIELD_ORDER.every(
    (field) =>
      !isFieldShown(form, field) ||
      !isFieldEnabled(form, answers, field) ||
      !isNotProvided(answers[field]),
  );
}

/**
 * ②에서 한 화면씩 물을 칸(-842, Figma 08 「공고 상세에서 진입 · 확정」). 보이는 칸 중 지금 고를 수 있는 칸만 묻고,
 * 선택지가 하나뿐이라 자동으로 채운 칸은 묻지 않는다. 앞 칸 답에 따라 뒤 칸이 생기거나 빠진다.
 */
export function listItemFields(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
): RecordField[] {
  return FIELD_ORDER.filter((field) => {
    const answer = answers[field];
    const isAutoFilled = answer.answerState === 'ANSWERED' && answer.basis === 'AUTO';
    return isFieldShown(form, field) && isFieldEnabled(form, answers, field) && !isAutoFilled;
  });
}

/** ② 한 칸 화면의 「다음」. 값이나 「기억나지 않아요」를 골라야 켜진다. */
export function isFieldAnswered(answers: RecordAnswers, field: RecordField): boolean {
  return !isNotProvided(answers[field]);
}

/** 세 칸 모두 물을 필요가 없으면 ②를 건너뛴다. */
export function isItemsStepSkipped(form: ApplicationFormResponse): boolean {
  return FIELD_ORDER.every((field) => !isFieldShown(form, field));
}

/** 공고 연결 등록의 지금 단계와 전체 단계 수. ①이 없는 공고 고정 진입과 ②를 건너뛰는 공고는 단계가 준다. */
export function getStepProgress(
  step: RecordStep,
  isNoticeFixed: boolean,
  isItemsSkipped: boolean,
): { current: number; total: number } {
  const steps: RecordStep[] = [
    ...(isNoticeFixed ? [] : (['search'] as const)),
    ...(isItemsSkipped ? [] : (['items'] as const)),
    'status',
    'confirm',
  ];
  return { current: steps.indexOf(step) + 1, total: steps.length };
}

/** ③ 진행 상태 선택지. `null`(절차 미확인)·직접 입력은 상태 전부를 보인다. */
export function listProgressOptions(statusFlow: StatusFlow | null) {
  return statusFlow ? STATUS_FLOWS[statusFlow].options : ALL_STATUS_OPTIONS;
}

export function isSameStatusChoice(
  first: RecordStatusChoice | null,
  second: RecordStatusChoice,
): boolean {
  if (first?.kind === 'PROGRESS' && second.kind === 'PROGRESS') {
    return first.status === second.status;
  }
  if (first?.kind === 'TERMINATED' && second.kind === 'TERMINATED') {
    return first.reason === second.reason;
  }
  return false;
}

/** ③ 선택 → B10·B11 상태 칸. 종료는 마지막 진행 상태를 묻지 않아 `UNKNOWN`과 사유로 보낸다. */
export function getRecordStatusFields(choice: RecordStatusChoice): RecordStatusFields {
  if (choice.kind === 'PROGRESS') {
    return { status: choice.status, terminationReason: null };
  }
  return { status: 'UNKNOWN', terminationReason: choice.reason };
}

/** 공고 링크 형식. 비워 두면 괜찮고, 적었으면 http(s) 주소만 받는다(명세 B11). */
export function isValidNoticeUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed === '' || /^https?:\/\/\S+$/i.test(trimmed);
}

export function canLeaveManualInput(input: ManualNoticeInput): boolean {
  return input.name.trim() !== '' && input.statusChoice !== null && isValidNoticeUrl(input.url);
}

/** 같은 공고·같은 신청 구분의 기록. 신청 구분을 모르면 같은 기록인지 알 수 없어 찾지 않는다. */
export function findDuplicateRecords(
  records: readonly ActiveRecordItem[],
  noticeId: string,
  answers: RecordAnswers,
): ActiveRecordItem[] {
  const applicantType = getAnsweredValue(answers.applicantType);
  const supplyClass = getAnsweredValue(answers.supplyClass);
  if (!applicantType || !supplyClass) {
    return [];
  }
  return records.filter(
    (record) =>
      record.noticeId === noticeId &&
      record.applicantType === applicantType &&
      record.supplyClass === supplyClass,
  );
}
