// 내 정보 타입. 서버 응답은 U3(docs/api/notice-analysis-api.md)를 따른다.

import type {
  OnboardingStepRequest,
  ProfileItem,
  ProfileResponse,
} from '@/features/onboarding/profileMapping';

/** U3 응답 중 내 정보가 쓰는 부분 */
export interface MyProfile extends ProfileResponse {
  /** 공고 추가 질문으로 저장한 항목(「공고에서 답한 정보」) */
  noticeAnswers: ProfileItem[];
  /**
   * 본인 추가 질문 칸 중 미입력이 아닌 항목 전부(공고·내 정보에서 답한 것). 내 정보는 이 칸을 쓴다.
   * -517 서버가 배포되기 전 서버는 이 칸을 주지 않는다.
   */
  additionalAnswers?: ProfileItem[];
}

/** 키별 추가 질문 답 */
export type AdditionalAnswers = Record<string, ProfileItem>;

/** 추가 질문 답. 앞 질문을 아니요로 바꾸면 뒤 칸을 해당 없음으로 보낸다. */
export interface AdditionalAnswerInput {
  key: string;
  state: 'ANSWERED' | 'UNKNOWN' | 'NOT_APPLICABLE';
  value?: unknown;
}

/** 영역 하나의 저장 요청(PUT /members/me/profile/steps/{step}). 온보딩 칸은 U1과 같다. */
export interface SaveProfileSectionRequest extends OnboardingStepRequest {
  additionalAnswers: AdditionalAnswerInput[];
}

/** notAnswered: 온보딩 칸 미입력, empty: 아직 답하지 않은 추가 질문(입력하기) */
export type ProfileRowStatus = 'answered' | 'unknown' | 'notAnswered' | 'empty';

export interface ProfileRow {
  id: string;
  label: string;
  /** 답한 값의 표시 글자. 모름·미입력이면 null */
  value: string | null;
  status: ProfileRowStatus;
}

export interface ProfileGroup {
  code: string;
  title: string;
  rows: ProfileRow[];
}

/** 온보딩 단계 하나. 온보딩 값 아래에 답이 있는 추가 질문 묶음을 잇는다. */
export interface ProfileSection {
  step: number;
  title: string;
  rows: ProfileRow[];
  groups: ProfileGroup[];
}

export interface ProfileChange {
  id: string;
  label: string;
  before: string;
  after: string;
}
