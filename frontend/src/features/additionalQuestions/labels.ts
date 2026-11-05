// 추가 질문 화면 문구. 머리말·배지는 서버 값으로 FE가 고른다(API 「저장 범위 = 서버가 정한다」).

import type {
  AdditionalQuestion,
  MemberRelation,
  QuestionPurpose,
  QuestionTarget,
  SaveScope,
} from './types';

const TARGET_PREFIXES: Record<QuestionTarget, string | null> = {
  SELF: null,
  SPOUSE: '배우자',
  PARENT: '부모',
  CHILD: '자녀',
  HOUSEHOLD_MEMBER: '세대원',
  HOUSEHOLD: '세대',
};

const SCOPE_BADGES: Record<SaveScope, string> = {
  PROFILE: '프로필에 저장',
  NOTICE_ONLY: '이 공고만',
};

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

export function getSaveBadge(question: AdditionalQuestion): string {
  const prefix = TARGET_PREFIXES[question.target];
  const scope = SCOPE_BADGES[question.saveScope];
  return prefix ? `${prefix} · ${scope}` : scope;
}

function getPurposeCopy(question: AdditionalQuestion): string {
  if (question.purpose === 'RANK') {
    return '순위 계산에 필요한 정보';
  }
  if (question.purpose === 'POINTS') {
    return '가점 계산에 필요한 정보';
  }
  return question.saveScope === 'NOTICE_ONLY' ? '이 공고 판정에 필요한 정보' : '판정에 필요한 정보';
}

/** 제목 위 머리말. 여러 질문을 이어 물을 때만 순서를 붙인다. */
export function getSheetEyebrow(
  question: AdditionalQuestion,
  position: number,
  total: number,
): string {
  const copy = getPurposeCopy(question);
  return total > 1 ? `${position + 1} / ${total} · ${copy}` : copy;
}
