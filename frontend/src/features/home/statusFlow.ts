// 신청 상태 구성(statusFlow)별 진행 막대와 진행 단계 수정 선택지. 서버는 statusFlow·status만 주고
// 이름·순서는 FE가 이 표로 정한다(명세 A22). Figma 진행 단계 수정 팝오버(`325:92`·`325:124`·`325:156`) 기준.

import type {
  HousingApplicationStatus,
  ProgressOption,
  StatusFlow,
  TerminationReason,
} from './types';

interface StatusFlowDefinition {
  steps: string[]; // 진행 막대 아래 이름
  options: ProgressOption[];
}

export const STATUS_FLOWS: Record<StatusFlow, StatusFlowDefinition> = {
  STANDARD: {
    steps: ['신청 완료', '서류제출 대상', '당첨·예비', '계약 완료'],
    options: [
      { status: 'SUBMITTED', label: '신청 완료', stepIndex: 0 },
      { status: 'DOCUMENT_TARGET', label: '서류제출 대상', stepIndex: 1 },
      { status: 'SELECTED', label: '당첨', stepIndex: 2 },
      { status: 'RESERVE', label: '예비입주자', stepIndex: 2 },
      { status: 'CONTRACTED', label: '계약 완료', stepIndex: 3 },
    ],
  },
  HOUSING_SEARCH: {
    steps: ['신청 완료', '입주대상자 선정', '계약 완료'],
    options: [
      { status: 'SUBMITTED', label: '신청 완료', stepIndex: 0 },
      { status: 'HOUSING_SELECTED', label: '입주대상자 선정', stepIndex: 1 },
      { status: 'CONTRACTED', label: '계약 완료', stepIndex: 2 },
    ],
  },
  WAITLIST: {
    steps: ['신청 완료', '입주 대기', '계약 완료'],
    options: [
      { status: 'SUBMITTED', label: '신청 완료', stepIndex: 0 },
      { status: 'AWAITING_OCCUPANCY', label: '입주 대기', stepIndex: 1 },
      { status: 'CONTRACTED', label: '계약 완료', stepIndex: 2 },
    ],
  },
};

/** 모든 구성에 공통인 종료 선택지. */
export const TERMINATION_OPTIONS: { reason: TerminationReason; label: string }[] = [
  { reason: 'NOT_SELECTED', label: '미선정' },
  { reason: 'WITHDRAWN', label: '취소·포기' },
];

/** 진행 막대에서 지금 단계의 위치. 선택지에 없는 상태(현재 상태 모름 등)는 첫 칸. */
export function getStepIndex(statusFlow: StatusFlow, status: HousingApplicationStatus): number {
  return (
    STATUS_FLOWS[statusFlow].options.find((option) => option.status === status)?.stepIndex ?? 0
  );
}
