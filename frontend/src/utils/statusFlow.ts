// 신청 상태 구성(statusFlow)별 진행 막대와 진행 단계 수정 선택지. 서버는 statusFlow·status만 주고
// 이름·순서는 FE가 이 표로 정한다(명세 B1·B2·「Reference · 신청 관리 코드」). Figma 진행 단계 수정 팝오버(`325:92`·`325:124`·`325:156`) 기준.
// 당첨 먼저(STANDARD_NO_DOC_TARGET)는 Figma에 없어 STANDARD에서 서류제출 대상만 뺐다.
// 홈 내 공고 카드와 신청 관리 목록이 같이 쓴다.

/**
 * 신청 상태 구성(B1·B2 `statusFlow`). 공고 절차마다 진행 막대·선택지가 다르다.
 * 직접 입력·절차를 정하지 못한 기록은 null이고 진행 막대를 숨긴다.
 */
export type StatusFlow =
  | 'STANDARD' // 단지형·호별형, 서류 먼저: 신청 완료 → 서류제출 대상 → 당첨·예비 → 계약 완료
  | 'STANDARD_NO_DOC_TARGET' // 단지형·호별형, 당첨 먼저: 신청 완료 → 당첨·예비 → 계약 완료
  | 'HOUSING_SEARCH'; // 물색형: 신청 완료 → 입주대상자 선정 → 계약 완료

/** 신청 상태(용어사전 「신청 상태」 코드). 종료 여부(completed)는 따로 저장한다. */
export type HousingApplicationStatus =
  | 'SUBMITTED' // 신청 완료
  | 'DOCUMENT_TARGET' // 서류제출 대상
  | 'SELECTED' // 당첨
  | 'RESERVE' // 예비입주자
  | 'HOUSING_SELECTED' // 입주대상자 선정
  | 'CONTRACTED' // 계약 완료
  | 'UNKNOWN'; // 현재 상태 모름

/** 진행 단계 수정 선택지. 당첨·예비입주자처럼 여러 선택지가 한 단계(stepIndex)를 가리킬 수 있다. */
export interface ProgressOption {
  status: HousingApplicationStatus;
  label: string; // '서류 제출 대상'
  stepIndex: number; // 진행 막대 안의 위치
}

/** 진행 단계 수정에서 신청을 끝내는 종료 사유. 고르면 신청이 종료된다. */
export type TerminationReason = 'NOT_SELECTED' | 'WITHDRAWN';

interface StatusFlowDefinition {
  steps: string[]; // 진행 막대 아래 이름
  options: ProgressOption[];
}

export const STATUS_FLOWS: Record<StatusFlow, StatusFlowDefinition> = {
  STANDARD: {
    steps: ['신청 완료', '서류 제출 대상', '당첨·예비', '계약 완료'],
    options: [
      { status: 'SUBMITTED', label: '신청 완료', stepIndex: 0 },
      { status: 'DOCUMENT_TARGET', label: '서류 제출 대상', stepIndex: 1 },
      { status: 'SELECTED', label: '당첨', stepIndex: 2 },
      { status: 'RESERVE', label: '예비입주자', stepIndex: 2 },
      { status: 'CONTRACTED', label: '계약 완료', stepIndex: 3 },
    ],
  },
  STANDARD_NO_DOC_TARGET: {
    steps: ['신청 완료', '당첨·예비', '계약 완료'],
    options: [
      { status: 'SUBMITTED', label: '신청 완료', stepIndex: 0 },
      { status: 'SELECTED', label: '당첨', stepIndex: 1 },
      { status: 'RESERVE', label: '예비입주자', stepIndex: 1 },
      { status: 'CONTRACTED', label: '계약 완료', stepIndex: 2 },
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
};

/** 신청 상태 이름. 진행 막대가 없는 카드(statusFlow null)의 현재 상태 줄에 쓴다. */
export const STATUS_LABELS: Record<HousingApplicationStatus, string> = {
  SUBMITTED: '신청 완료',
  DOCUMENT_TARGET: '서류 제출 대상',
  SELECTED: '당첨',
  RESERVE: '예비입주자',
  HOUSING_SELECTED: '입주대상자 선정',
  CONTRACTED: '계약 완료',
  UNKNOWN: '현재 상태 모름',
};

/** statusFlow가 null(직접 입력·절차 미확인)일 때 진행 단계 수정 선택지. 명세: 위 상태 전부. */
export const ALL_STATUS_OPTIONS: ProgressOption[] = (
  ['SUBMITTED', 'DOCUMENT_TARGET', 'SELECTED', 'RESERVE', 'HOUSING_SELECTED', 'CONTRACTED'] as const
).map((status) => ({ status, label: STATUS_LABELS[status], stepIndex: 0 }));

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
