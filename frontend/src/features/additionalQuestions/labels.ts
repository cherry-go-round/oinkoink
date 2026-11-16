// 추가 질문 화면 문구.

import { formatDotDate } from '@/utils/date';

import type { HouseholdMember, MemberRelation, QuestionPurpose } from './types';

/** 입구 카드 줄 오른쪽의 쓰임새. */
export const PURPOSE_TAGS: Record<QuestionPurpose, string> = {
  TRACK_ID: '유형 확인',
  ELIGIBILITY: '자격 확인',
  RANK: '순위 계산',
  POINTS: '가점 계산',
};

export const MEMBER_RELATION_LABELS: Record<Exclude<MemberRelation, 'OTHER'>, string> = {
  PARENT: '부모',
  GRANDPARENT: '조부모',
  SPOUSE_PARENT_OR_GRANDPARENT: '배우자의 부모·조부모',
  GRANDCHILD: '손자녀',
};

export const SAVE_FAILED_MESSAGE = '저장하지 못했어요. 다시 시도해 주세요.';
export const QUESTION_GONE_MESSAGE = '이 질문은 더 이상 답하지 않아도 돼요';
export const QUESTION_LOAD_FAILED_MESSAGE = '질문을 불러오지 못했어요. 다시 시도해 주세요';
export const ALL_SAVED_MESSAGE = '저장했어요. 결과를 갱신했어요';
export const MEMBER_GONE_MESSAGE = '이미 삭제된 세대원이에요. 목록을 새로 불러왔어요.';
export const MEMBER_NOT_DELETABLE_MESSAGE = '이 세대원은 삭제할 수 없어요.';

/** 세대원 카드 요약. 모름도 답이라 `isComplete`가 참이고 값은 없다. */
export function getMemberSummary(member: HouseholdMember): string {
  if (!member.isComplete) {
    return '정보 입력 필요';
  }
  const { birthDate, isResidentTogether } = member;
  const birth = birthDate.value ? formatDotDate(birthDate.value) : '생년월일 모름';
  if (isResidentTogether.value === null) {
    return `${birth} · 등본 모름`;
  }
  return `${birth} · ${isResidentTogether.value ? '같은 등본' : '다른 등본'}`;
}

/**
 * 제목 위 머리말. 여러 질문을 이어 물을 때 순서만 보인다(예: '4 / 10'). 한 질문이면 없다.
 * 「판정에 필요한 정보」 같은 쓰임새 문구는 모든 질문이 판정용이라 뺐다(-843).
 */
export function getSheetEyebrow(position: number, total: number): string | null {
  return total > 1 ? `${position + 1} / ${total}` : null;
}

/**
 * 시트에 보일 이유 문구. 서버 기본 문구 「○○을 확인할 때 사용해요.」는 모든 질문이 판정용이라 보이지 않는다(-843).
 * 「두 분이면 합쳐서 적어 주세요.」처럼 답하는 방법을 알려 주는 문구만 남긴다.
 */
export function getVisibleReason(reason: string): string | null {
  return /확인할 때 사용해요\.?$/.test(reason.trim()) ? null : reason;
}
