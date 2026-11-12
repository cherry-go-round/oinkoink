// 관심 지역 타입. 홈·공고 목록·온보딩이 같이 쓴다(-420에서 features/home에서 옮김).

/** 관심 지역 하나. district가 null이면 그 시·도 전체. */
export interface InterestRegion {
  province: string; // '서울', '경기', 전국이면 '전국'
  district: string | null; // '구리시'
  code?: string; // 지역 사전의 5자리 코드. 전국은 없음
}

/** 관심 지역 선택 시트의 시·도와 그 아래 시·군·구 목록. */
export interface RegionOption {
  province: string;
  districts: string[];
}

/** 공고 카드의 지역 줄 재료(A11·B8). 지역을 확인하지 못했으면 카드의 `region`이 null이다. */
export interface NoticeRegionSummary {
  nationwide: boolean;
  first: InterestRegion | null; // district가 null이면 시·도 전체
  otherCount: number;
}
