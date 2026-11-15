// 신청 관리 카드의 짧은 글자(-795).

/** 주택 줄. B2 `house`에는 단지명이 없어 주택형만 보인다(-795 결정 2). 예: '주택형 26B' */
export function getHouseText(houseType: string): string {
  return `주택형 ${houseType}`;
}
