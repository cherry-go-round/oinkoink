// 공고 상세는 네 영역을 한 스크롤에 이어 붙이고, 탭은 영역 바로가기다(S15P31A303-463).
// 여기서는 스크롤 위치로 지금 보이는 영역을 고른다.

import type { DetailTabKey } from './components/DetailTabs';

/** 화면에 이어 붙이는 순서. 탭 순서와 같다. */
export const DETAIL_SECTION_ORDER: readonly DetailTabKey[] = [
  'analysis',
  'houses',
  'schedule',
  'notice',
];

/** 영역마다 스크롤 안에서 시작하는 위치. 아직 재지 않은 영역은 없다. */
export type SectionTops = Partial<Record<DetailTabKey, number>>;

/**
 * 지금 보이는 영역. 기준선(위에 붙은 탭 바로 아래)을 지난 영역 중 마지막 것이다.
 * 맨 아래까지 내렸으면 마지막 영역이 짧아 기준선에 닿지 못해도 마지막 영역으로 본다.
 */
export function findVisibleSection(
  sectionTops: SectionTops,
  baselineY: number,
  isAtBottom: boolean,
): DetailTabKey {
  const measured = DETAIL_SECTION_ORDER.filter((key) => sectionTops[key] !== undefined);
  if (isAtBottom && measured.length > 0) {
    return measured[measured.length - 1];
  }
  let visible: DetailTabKey = DETAIL_SECTION_ORDER[0];
  for (const key of measured) {
    if ((sectionTops[key] ?? 0) <= baselineY) {
      visible = key;
    }
  }
  return visible;
}
