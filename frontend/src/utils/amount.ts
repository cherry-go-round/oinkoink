// 금액 입력 칸·요약 화면에서 함께 쓰는 금액 표기.

const WON_PER_MAN = 10000;

/** 예: 2,000,000 → '200만원', 2,500,000 → '250만원', 12,345,678 → '1,234만 5,678원', 9,000 → '9,000원' */
export function formatManWon(won: number): string {
  if (won < WON_PER_MAN) {
    return `${won.toLocaleString('ko-KR')}원`;
  }
  const man = Math.floor(won / WON_PER_MAN);
  const rest = won % WON_PER_MAN;
  return rest === 0
    ? `${man.toLocaleString('ko-KR')}만원`
    : `${man.toLocaleString('ko-KR')}만 ${rest.toLocaleString('ko-KR')}원`;
}
