import { useQuery } from '@tanstack/react-query';

import { getMyProfile } from '../api';

export const MY_PROFILE_QUERY_KEY = ['profile', 'me'] as const;

/** 내 프로필(U3) */
export function useMyProfile() {
  return useQuery({ queryKey: MY_PROFILE_QUERY_KEY, queryFn: getMyProfile });
}
