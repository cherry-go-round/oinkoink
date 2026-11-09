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

/** 영역마다 잰 높이. 아직 재지 않은 영역은 없다. */
export type SectionHeights = Partial<Record<DetailTabKey, number>>;

/**
 * 영역 높이로 시작 위치를 계산한다(S15P31A303-616).
 * 웹의 onLayout은 크기가 바뀔 때만 불려, 앞 영역 길이가 바뀌어 위치만 밀린 영역의 y는 옛 값으로 남는다.
 * 높이는 크기 변화라 웹·앱 모두 다시 재므로, 앞 영역 높이를 더해 위치를 구한다.
 * 앞 영역 높이를 아직 다 재지 못한 영역은 위치를 알 수 없어 뺀다.
 */
export function getSectionTops(
  heights: SectionHeights,
  firstTop: number,
  gap: number,
): SectionTops {
  const tops: SectionTops = {};
  let top = firstTop;
  for (const key of DETAIL_SECTION_ORDER) {
    tops[key] = top;
    const height = heights[key];
    if (height === undefined) {
      break;
    }
    top += height + gap;
  }
  return tops;
}
