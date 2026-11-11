// 신청 기록 등록의 화면 표기. 코드 → 문구 표는 명세 B9·「Reference · 신청 기록 등록 코드」를 따른다.

import { getApplicantTypeLabel, getSupplyClassLabel } from '@/features/announcementDetail/labels';
import type { ApplicantType, SupplyClass } from '@/features/announcementDetail/types';
import { getRegionLine } from '@/features/announcements/receipt';
import { STATUS_LABELS } from '@/utils/statusFlow';

import type {
  ApplicationFormResponse,
  ApplicationNoticeCard,
  FieldAnswer,
  PriorityCategoryOption,
  RecordAnswers,
  RecordField,
  RecordStatusChoice,
  RecordTerminationReason,
} from './types';

export const FIELD_LABELS: Record<RecordField, string> = {
  applicantType: '신청자 유형',
  supplyClass: '공급구분',
  priorityCategory: '선정순위',
};

export const TERMINATION_LABELS: Record<RecordTerminationReason, string> = {
  NOT_SELECTED: '미선정',
  WITHDRAWN: '취소·포기',
  OTHER: '그 외 종료',
};

/** 같은 순위가 여럿일 때 뒤에 붙이는 이름. 없으면 공고 원문을 쓴다. */
const PRIORITY_ITEM_LABELS: Record<string, string> = {
  WELFARE_BASIC: '수급자',
  WELFARE_SINGLE_PARENT: '한부모가족',
  WELFARE_NEAR_POVERTY: '차상위계층',
};

/** 신청자 유형 선택지. 청년은 나이를 같이 적는다. */
export function getApplicantOptionLabel(type: ApplicantType): string {
  return type === 'YOUTH' ? '청년 (19~39세)' : getApplicantTypeLabel(type);
}

export function getSupplyOptionLabel(supplyClass: SupplyClass): string {
  return getSupplyClassLabel(supplyClass) ?? '기타';
}

/**
 * 선정순위 표기. '3순위', 같은 순위가 여럿이면 '1순위 · 수급자'.
 * 뒤에 붙는 이름은 항목 이름 → 거주 지역 요약(「2순위 · 대전광역시 유성구 거주」) → 대상 이름(「1순위 · 장애인」) → 원문 표기
 * 순서다(-672).
 */
export function getPriorityOptionLabel(
  option: PriorityCategoryOption,
  options: readonly PriorityCategoryOption[],
): string {
  const rankLabel = `${option.rank}순위`;
  const isRankShared =
    options.filter((other) => other.trackId === option.trackId && other.rank === option.rank)
      .length > 1;
  if (!isRankShared) {
    return rankLabel;
  }
  const itemLabel = option.itemCode ? PRIORITY_ITEM_LABELS[option.itemCode] : undefined;
  return `${rankLabel} · ${itemLabel ?? option.regionLabel ?? option.subjectLabel ?? option.sourceLabel}`;
}

function getAnswerStateLabel(answer: FieldAnswer<string>): string | null {
  if (answer.answerState === 'UNKNOWN') {
    return '모름';
  }
  return answer.answerState === 'NOT_PROVIDED' ? '미입력' : null;
}

/** ②·④에 보일 칸의 값. 「모름」과 「미입력」은 서로 다른 뜻이라 나눠 보인다. */
export function getAnswerLabel(
  form: ApplicationFormResponse,
  answers: RecordAnswers,
  field: RecordField,
): string {
  const stateLabel = getAnswerStateLabel(answers[field]);
  if (stateLabel) {
    return stateLabel;
  }
  if (answers.applicantType.answerState === 'ANSWERED' && field === 'applicantType') {
    return getApplicantOptionLabel(answers.applicantType.value);
  }
  if (answers.supplyClass.answerState === 'ANSWERED' && field === 'supplyClass') {
    return getSupplyOptionLabel(answers.supplyClass.value);
  }
  const { priorityCategory } = answers;
  const option =
    priorityCategory.answerState === 'ANSWERED'
      ? form.priorityCategoryOptions.find((item) => item.optionId === priorityCategory.value)
      : undefined;
  return option ? getPriorityOptionLabel(option, form.priorityCategoryOptions) : '미입력';
}

export function getStatusChoiceLabel(choice: RecordStatusChoice): string {
  return choice.kind === 'PROGRESS'
    ? STATUS_LABELS[choice.status]
    : TERMINATION_LABELS[choice.reason];
}

/** 공고 카드 보조 줄. 예: 'LH · 제주 제주시 · 공고일 2026.10.02'. 모르는 값은 뺀다. */
export function getNoticeSubtitle(notice: ApplicationNoticeCard): string {
  const dateLabel = notice.noticeDate ? `공고일 ${notice.noticeDate.replaceAll('-', '.')}` : null;
  return [notice.agency, getRegionLine(notice), dateLabel].filter(Boolean).join(' · ');
}

/** 기록 날짜. '2026-10-25T09:30:00+09:00' → '10.25'. */
export function getRecordDateLabel(dateTime: string): string {
  return dateTime.slice(5, 10).replace('-', '.');
}
