// 공고별 찜·저장한 주택 서버 데이터의 react-query 키. 찜·저장을 바꾼 뒤에는 houseLikeKeys.all로 무효화한다.

export const houseLikeKeys = {
  all: ['houseLike'] as const,
  /** F1 공고별 찜 목록 */
  list: (noticeId: string, trackId: string | null) =>
    ['houseLike', 'list', noticeId, trackId] as const,
  /** 하트를 누른 단지의 주택형(A17 임대조건 행) */
  houseTypes: (noticeId: string, recruitUnitId: string, trackId: string | null) =>
    ['houseLike', 'houseTypes', noticeId, recruitUnitId, trackId] as const,
  /** F6 저장한 주택 목록 */
  savedList: () => ['houseLike', 'savedList'] as const,
  /**
   * 월드컵 참가 카드의 출퇴근 시간(A29). 참가 단지가 같으면 다시 부르지 않는다.
   * A29는 하루 호출 상한이 있어 찜·저장 뒤 `all` 무효화에 걸리지 않게 뿌리를 따로 둔다.
   */
  commutes: (originKeys: readonly string[]) => ['houseLikeCommutes', ...originKeys] as const,
};
