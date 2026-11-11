// 공고별 찜 서버 데이터의 react-query 키.

export const houseLikeKeys = {
  all: ['houseLike'] as const,
  /** F1 공고별 찜 목록 */
  list: (noticeId: string, trackId: string | null) =>
    ['houseLike', 'list', noticeId, trackId] as const,
  /** 하트를 누른 단지의 주택형(A17 임대조건 행) */
  houseTypes: (noticeId: string, recruitUnitId: string, trackId: string | null) =>
    ['houseLike', 'houseTypes', noticeId, recruitUnitId, trackId] as const,
};
