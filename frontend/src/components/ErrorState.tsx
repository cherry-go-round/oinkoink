import { ApiError } from '@/api/client';

import { EmptyState } from './EmptyState';

/** 불러오기 실패의 종류. 판정 업무 상태(FAILED 등, HTTP 200)는 여기에 오지 않는다. */
export type ErrorStateKind = 'network' | 'failed' | 'maintenance';

// 점검 중 응답(-342 제안, BE 확인 전). 503만으로는 고르지 않는다. BE는 카카오 장애 같은 일시 장애도
// 503(SERVICE_UNAVAILABLE)으로 보내므로, 그때는 처리 실패로 두어 '다시 시도'를 보인다.
const MAINTENANCE_STATUS = 503;
const MAINTENANCE_CODE = 'MAINTENANCE';

/** 오류 → 화면 종류. 서버에 닿지 못했으면 네트워크 오류, 503 점검 코드면 점검 중, 그 밖은 처리 실패. */
export function getErrorStateKind(error: Error): ErrorStateKind {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return 'network';
    }
    if (error.status === MAINTENANCE_STATUS && error.code === MAINTENANCE_CODE) {
      return 'maintenance';
    }
  }
  return 'failed';
}

const COPY: Record<ErrorStateKind, { message: string; description: string }> = {
  network: {
    message: '인터넷에 연결되지 않았어요.',
    description: '연결 상태를 확인하고 다시 시도해 주세요.',
  },
  failed: {
    message: '잠시 문제가 생겼어요.',
    description: '잠시 후 다시 시도해 주세요.',
  },
  maintenance: {
    message: '지금은 서비스 점검 중이에요.',
    description: '점검이 끝나면 다시 이용할 수 있어요.',
  },
};

interface ErrorStateProps {
  error: Error;
  /** 제목을 화면에 맞게 바꾼다(예: '일정을 불러오지 못했어요'). 안 넘기면 오류 종류의 제목. 점검 중은 바꾸지 않는다 */
  message?: string;
  /** 같은 요청을 다시 보낸다. 점검 중에는 버튼을 보이지 않는다 */
  onRetryPress: () => void;
  size?: 'screen' | 'inline';
}

/** 목록·상세 내용 자리에 띄우는 불러오기 실패 안내(Figma COM-04 `869:1273`). */
export function ErrorState({ error, message, onRetryPress, size = 'screen' }: ErrorStateProps) {
  const kind = getErrorStateKind(error);
  const copy = COPY[kind];

  return (
    <EmptyState
      message={kind === 'maintenance' ? copy.message : (message ?? copy.message)}
      description={copy.description}
      actions={kind === 'maintenance' ? [] : [{ label: '다시 시도', onPress: onRetryPress }]}
      size={size}
    />
  );
}
