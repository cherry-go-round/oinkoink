import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { getLoginIdAvailability } from '../api';
import { getLoginIdError } from '../credentialRules';
import { authKeys } from '../queryKeys';

/** 입력을 멈추고 이만큼 지나면 중복을 확인한다. */
const CHECK_DELAY = 400;

/**
 * 아이디 중복 확인 상태(-467).
 * - idle: 비었거나 규칙에 맞지 않아 확인하지 않음
 * - checking: 입력을 기다리거나 확인하는 중
 * - available / taken: 쓸 수 있음 / 이미 씀
 * - unknown: 확인 요청이 실패함. 가입할 때 서버가 다시 확인한다
 */
export type LoginIdAvailability = 'idle' | 'checking' | 'available' | 'taken' | 'unknown';

/** 규칙에 맞는 아이디를 입력하고 400ms 멈추면 쓸 수 있는지 서버에 묻는다. */
export function useLoginIdAvailability(loginId: string): LoginIdAvailability {
  const [checkedLoginId, setCheckedLoginId] = useState('');
  const isCheckable = loginId !== '' && getLoginIdError(loginId) === null;

  useEffect(() => {
    if (!isCheckable) {
      return;
    }
    const timer = setTimeout(() => setCheckedLoginId(loginId), CHECK_DELAY);
    return () => clearTimeout(timer);
  }, [isCheckable, loginId]);

  const isWaiting = checkedLoginId !== loginId;
  const query = useQuery({
    queryKey: authKeys.loginIdAvailability(checkedLoginId),
    queryFn: () => getLoginIdAvailability(checkedLoginId),
    enabled: isCheckable && !isWaiting,
  });

  if (!isCheckable) {
    return 'idle';
  }
  if (isWaiting || query.isPending) {
    return 'checking';
  }
  if (query.isError) {
    return 'unknown';
  }
  return query.data ? 'available' : 'taken';
}
