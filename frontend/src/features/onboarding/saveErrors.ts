// 온보딩 저장·완료 실패 안내. 다시 눌러서 풀리는 실패인지 사용자가 알 수 있게 원인별로 나눈다.

import { getErrorStateKind } from '@/components/ErrorState';

/** 이만큼 연속으로 실패하면 '나중에 이어서 하기'를 보여 준다. */
export const SAVE_FAILURES_BEFORE_LEAVE = 2;

export const SAVE_ERROR_MESSAGES = {
  network: '인터넷 연결을 확인하고 다시 눌러 주세요.',
  invalid: '입력한 값을 저장할 수 없어요. 값을 확인해 주세요.',
  failed: '저장하지 못했어요. 다시 시도해 주세요.',
} as const;

/** 서버에 닿지 못함(0) → 연결 확인, 값 거부(400) → 값 확인, 그 밖 → 다시 시도. */
export function getSaveErrorMessage(error: unknown): string {
  if (error instanceof Error && getErrorStateKind(error) === 'network') {
    return SAVE_ERROR_MESSAGES.network;
  }
  if (error instanceof Error && 'status' in error && error.status === 400) {
    return SAVE_ERROR_MESSAGES.invalid;
  }
  return SAVE_ERROR_MESSAGES.failed;
}
