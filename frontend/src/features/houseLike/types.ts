// 공고별 찜 F1~F3(-534) 응답 모양. 명세 「F1~F3 공고별 찜」을 그대로 옮겼다.

export interface MoneyRange {
  min: number;
  max: number;
}

/** 단지 주변 시설 종류 한 줄(-608). A28 `nearby.categories[]`를 줄인 것 */
export interface HouseLikeNearby {
  code: string;
  label: string;
  radiusM: number;
  count: number;
  nearestName: string | null;
  nearestDistanceM: number | null;
}

/** 찜한 주택이 있는 기관 단지(A28)와 생활환경·사진. 이을 수 없으면 F1에서 `null` */
export interface HouseLikeComplex {
  name: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  nearby: HouseLikeNearby[];
  photo: {
    fileId: string;
    label: string;
    url: string | null;
    expiresAt: string | null;
  } | null;
}

/** 찜 하나 = 단지(모집단위) × 주택형 */
export interface HouseLike {
  recruitUnitId: string;
  houseType: string;
  name: string;
  regionLabel: string | null;
  exclusiveAreaM2: number | null;
  /** 하나로 정한 보증금·월세(원). 정하지 못했으면 `null` */
  rent: { deposit: number | null; monthlyRent: number | null } | null;
  /** `rent`를 정하지 못했을 때 남은 행들의 최소~최대 */
  rentRange: { deposit: MoneyRange | null; monthlyRent: MoneyRange | null } | null;
  rentConditional: boolean;
  /** 이 공고의 저장한 주택이면 true. 찜을 풀면 저장도 풀린다 */
  saved: boolean;
  likedAt: string;
  complex: HouseLikeComplex | null;
}

/** F1 찜 목록 */
export interface HouseLikesResponse {
  noticeId: string;
  trackId: string | null;
  likeCount: number;
  /** 찜한 순서(오래된 것부터) */
  likes: HouseLike[];
}

/** F2 찜하기·F3 찜 풀기. `likeCount`는 같은 `trackId`로 F1을 부를 때의 개수다 */
export interface HouseLikeCountResponse {
  noticeId: string;
  trackId: string | null;
  likeCount: number;
}

/** F4 저장하기(다시 고르기도 같음). 공고마다 저장한 주택은 하나 이하다 */
export interface SavedHouseResponse {
  noticeId: string;
  recruitUnitId: string;
  houseType: string;
}

/** F6 접수 일정. B2 `nextSchedule`과 같은 모양 */
export interface SavedHouseSchedule {
  event: string;
  point: 'START' | 'END' | null;
  sourceLabel: string;
  dateStatus: 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';
  /** YYYY-MM-DD. 확정이 아니면 null */
  date: string | null;
  time: string | null;
}

/** F6 저장한 주택 하나. 신청 기록이 아직 없는 공고만 온다 */
export interface SavedHouseItem {
  noticeId: string;
  agency: string | null;
  noticeTitle: string;
  corrected: boolean;
  recruitUnitId: string;
  houseType: string;
  savedAt: string;
  /** 접수가 끝났으면 null → 「접수 마감」 */
  nextSchedule: SavedHouseSchedule | null;
}

/** F6 저장한 주택 목록 */
export interface SavedHousesResponse {
  /** D-day 기준 시각(KST) */
  asOf: string;
  /** 저장한 순서(오래된 것부터) */
  items: SavedHouseItem[];
}
