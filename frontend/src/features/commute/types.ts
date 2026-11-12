// 내 장소(U6~U10)와 출퇴근 경로(A29) 응답 타입(-508·-627). 명세: docs/api/notice-analysis-api.md

/** U6 장소 하나. 출퇴근 경로의 도착점이다. */
export interface MemberPlace {
  placeId: string;
  /** 칩 이름(「직장」·「학교」 또는 회원이 쓴 이름) */
  label: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

/** U6 응답 */
export interface MemberPlacesResponse {
  places: MemberPlace[];
}

/** U7·U8 요청 */
export interface PlaceSaveRequest {
  label: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

/** U10 검색 결과 하나 */
export interface PlaceCandidate {
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  category: string | null;
}

/** U10 응답 */
export interface PlaceSearchResponse {
  places: PlaceCandidate[];
}

/** A29 출발점(단지 좌표) */
export interface CommuteOrigin {
  key: string;
  latitude: number;
  longitude: number;
}

export type CommuteStatus = 'OK' | 'NO_ROUTE' | 'UNAVAILABLE';

/** A29 구간 하나 */
export interface CommuteLeg {
  /** WALK·BUS·SUBWAY·EXPRESSBUS·TRAIN 등 제공사 값 그대로 */
  mode: string;
  minutes: number;
  routeName: string | null;
  /** 16진수 6자리, # 없음 */
  routeColor: string | null;
  startName: string | null;
  endName: string | null;
}

/** A29 출발점 하나의 경로. OK가 아니면 숫자는 null, 구간은 빈 목록이다. */
export interface CommuteItem {
  key: string;
  status: CommuteStatus;
  totalMinutes: number | null;
  transferCount: number | null;
  walkMinutes: number | null;
  /** 원. 모르거나 0원이면 null */
  fare: number | null;
  legs: CommuteLeg[];
}

/** A29 응답 */
export interface CommuteResponse {
  provider: string;
  departAt: string;
  place: { placeId: string; label: string; name: string };
  items: CommuteItem[];
}
