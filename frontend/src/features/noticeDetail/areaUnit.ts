// 주택 상세 면적 단위 ㎡ ↔ 평(-748). 주택형 이름(26A)은 ㎡ 기준이라 앞 숫자만 고른 단위의 정수로 바꾼다(-844).

export type AreaUnit = 'm2' | 'pyeong';

/** 1평 = 3.3058㎡ */
const SQUARE_METERS_PER_PYEONG = 3.3058;

/**
 * 이름 맨 앞의 ㎡ 숫자. 예: '26A' → 26, '59.9A' → 59.9, '전용 84㎡' → 84.
 * 숫자 뒤가 영문·㎡·`/`·`-`·괄호·끝일 때만 면적으로 본다(「101동 203호」 같은 호별 주택 이름은 빼기 위해).
 */
const LEADING_AREA_PATTERN = /^(전용\s*)?(\d+(?:\.\d+)?)\s*(㎡|m²|m2)?(?=$|[A-Za-z/\-(\s])/;

/** ㎡를 평으로 바꿔 반올림한다. 예: 26 → 8 */
export function calculatePyeong(squareMeters: number): number {
  return Math.round(squareMeters / SQUARE_METERS_PER_PYEONG);
}

/**
 * 주택형 이름을 고른 단위로 보인다. 앞 숫자를 소수 없는 「n㎡」·「n평」으로 바꾸고 뒤 글자는 둔다(-844).
 * ㎡는 이름 앞 숫자의 소수를 버린다(074.8500 → 74㎡, 059.0000A → 59㎡A. 주택형을 부르는 이름과 같게).
 * 평은 전용면적(A17 `exclusiveAreaM2`)이 있으면 그 값으로, 없으면 이름 앞 숫자로 세어 반올림한다(26A → 8평A,
 * 전용 84㎡ → 25평). 앞 숫자가 없는 이름(공통·호별 주택 이름)은 그대로다.
 */
export function getHouseTypeAreaLabel(
  houseType: string,
  unit: AreaUnit,
  exclusiveAreaM2: number | null = null,
): string {
  const match = LEADING_AREA_PATTERN.exec(houseType);
  if (!match) {
    return houseType;
  }
  const rest = houseType.slice(match[0].length);
  if (unit === 'm2') {
    return `${Math.trunc(Number(match[2]))}㎡${rest}`;
  }
  const squareMeters = exclusiveAreaM2 ?? Number(match[2]);
  return `${calculatePyeong(squareMeters)}평${rest}`;
}

/**
 * 주택형의 평 글자. 찜 시트처럼 ㎡ 이름 옆에 같이 보일 때 쓴다(「26A · 8평」). 셀 숫자가 없으면 null.
 * 전용면적이 있으면 그 값으로, 없으면 이름 앞 숫자로 센다.
 */
export function getPyeongText(
  houseType: string,
  exclusiveAreaM2: number | null = null,
): string | null {
  const match = LEADING_AREA_PATTERN.exec(houseType);
  const squareMeters = exclusiveAreaM2 ?? (match ? Number(match[2]) : null);
  return squareMeters === null ? null : `${calculatePyeong(squareMeters)}평`;
}
