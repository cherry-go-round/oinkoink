// 내 정보의 탭과 스크롤 위치를 잇는 계산. 공고 상세(-463)와 같은 규칙이다.

/** 단계별 영역 시작 위치 */
export type SectionTops = Record<number, number>;

/** 기준선을 지난 마지막 영역. 맨 아래면 마지막 영역이다(짧아서 기준선까지 못 올라오는 영역). */
export function findVisibleStep(
  sectionTops: SectionTops,
  lineY: number,
  isAtBottom: boolean,
  firstStep: number,
): number {
  const entries = Object.entries(sectionTops)
    .map(([step, top]) => ({ step: Number(step), top }))
    .sort((left, right) => left.top - right.top);
  if (entries.length === 0) {
    return firstStep;
  }
  if (isAtBottom) {
    return entries[entries.length - 1].step;
  }
  return entries.filter((entry) => entry.top <= lineY).pop()?.step ?? entries[0].step;
}

/** 탭이 탭 줄 가운데에 오도록 미는 위치 */
export function getTabScrollX(tabX: number, tabWidth: number, viewportWidth: number): number {
  return Math.max(0, tabX + tabWidth / 2 - viewportWidth / 2);
}
