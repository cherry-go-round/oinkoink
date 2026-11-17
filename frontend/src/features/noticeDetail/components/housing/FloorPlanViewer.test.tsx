import type { FloorPlanItem } from '../../types';
import { getFloorPlanViewerTitle } from './FloorPlanViewer';

function createPlan(houseType: string | null): FloorPlanItem {
  return {
    fileId: 'plan',
    houseType,
    complexName: '다산역 행복주택',
    fileName: '평면도.jpg',
    sourceName: 'GH주택청약센터',
    sourceUrl: 'https://example.com/plan',
    imageUrl: 'https://example.com/plan.jpg',
    expiresAt: null,
  };
}

describe('getFloorPlanViewerTitle', () => {
  it('평면도마다 원문 주택형이 달라도 고른 탭 이름으로 같은 제목을 쓴다', () => {
    expect(getFloorPlanViewerTitle(createPlan('21A/A-1 (주거약자)'), '21A')).toBe('21㎡A 평면도');
    expect(getFloorPlanViewerTitle(createPlan('21A/21A-1 (고령자-주거약자용)'), '21A')).toBe(
      '21㎡A 평면도',
    );
  });

  it('평 단위면 탭 이름을 평으로 바꾼다', () => {
    expect(getFloorPlanViewerTitle(createPlan('26A-1'), '26A', 'pyeong', 26)).toBe('8평A 평면도');
  });

  it('주택형이 없는 평면도는 「단지 평면도」다', () => {
    expect(getFloorPlanViewerTitle(createPlan(null), '26A')).toBe('단지 평면도');
    expect(getFloorPlanViewerTitle(createPlan(null), null)).toBe('단지 평면도');
  });

  it('탭 이름을 모르면 그 평면도의 주택형을 쓴다', () => {
    expect(getFloorPlanViewerTitle(createPlan('36A'), null)).toBe('36㎡A 평면도');
  });
});
