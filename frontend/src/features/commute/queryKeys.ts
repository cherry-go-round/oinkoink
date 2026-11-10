// 내 장소·출퇴근 경로의 react-query 키(-627). 장소를 저장·삭제하면 commuteKeys.places를 무효화한다.
// 장소를 고치면 그 장소의 경로(routesOfPlace)도 무효화한다(-637).

export const commuteKeys = {
  all: ['commute'] as const,
  /** U6 내 장소 목록 */
  places: ['commute', 'places'] as const,
  /** U10 장소 찾기 */
  search: (query: string) => ['commute', 'search', query] as const,
  /** A29 장소 하나까지의 경로 전부(출발 단지 무관) */
  routesOfPlace: (placeId: string) => ['commute', 'route', placeId] as const,
  /** A29 단지 하나에서 장소 하나까지 */
  route: (placeId: string, latitude: number, longitude: number) =>
    ['commute', 'route', placeId, latitude, longitude] as const,
};
