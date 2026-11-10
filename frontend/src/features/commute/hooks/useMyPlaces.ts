import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { createMyPlace, deleteMyPlace, listMyPlaces } from '../api';
import { commuteKeys } from '../queryKeys';
import type { PlaceSaveRequest } from '../types';

/**
 * 내 장소 목록(U6)과 추가·삭제(U7·U9). 저장·삭제가 끝나면 목록을 다시 받는다.
 */
export function useMyPlaces() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: commuteKeys.places, queryFn: listMyPlaces });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: commuteKeys.places });
  const createMutation = useMutation({
    mutationFn: (request: PlaceSaveRequest) => createMyPlace(request),
    onSuccess: invalidate,
  });
  const deleteMutation = useMutation({
    mutationFn: (placeId: string) => deleteMyPlace(placeId),
    onSuccess: invalidate,
  });
  return {
    ...getRequestState(query),
    isLoading: query.isPending,
    createPlace: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    deletePlace: deleteMutation.mutateAsync,
  };
}
