import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getRequestState } from '@/api/queryState';

import { createMyPlace, deleteMyPlace, listMyPlaces, updateMyPlace } from '../api';
import { commuteKeys } from '../queryKeys';
import type { PlaceSaveRequest } from '../types';

/**
 * 내 장소 목록(U6)과 추가·수정·삭제(U7·U8·U9). 저장·삭제가 끝나면 목록을 다시 받는다.
 * 고치면 위치가 바뀌었을 수 있어 그 장소의 경로도 다시 받는다(-637).
 */
export function useMyPlaces() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: commuteKeys.places, queryFn: listMyPlaces });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: commuteKeys.places });
  const createMutation = useMutation({
    mutationFn: (request: PlaceSaveRequest) => createMyPlace(request),
    onSuccess: invalidate,
  });
  const updateMutation = useMutation({
    mutationFn: ({ placeId, request }: { placeId: string; request: PlaceSaveRequest }) =>
      updateMyPlace(placeId, request),
    onSuccess: (_place, { placeId }) => {
      queryClient.removeQueries({ queryKey: commuteKeys.routesOfPlace(placeId) });
      return invalidate();
    },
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
    updatePlace: (placeId: string, request: PlaceSaveRequest) =>
      updateMutation.mutateAsync({ placeId, request }),
    isUpdating: updateMutation.isPending,
    deletePlace: deleteMutation.mutateAsync,
  };
}
