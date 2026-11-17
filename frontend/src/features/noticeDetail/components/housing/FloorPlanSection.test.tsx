import { render, screen } from '@testing-library/react-native';

import type { FloorPlanItem } from '../../types';
import { FloorPlanSection } from './FloorPlanSection';

function createPlan(plan: Partial<FloorPlanItem>): FloorPlanItem {
  return {
    fileId: 'plan',
    houseType: '36A',
    complexName: '다산역 행복주택',
    fileName: '36A_평면도.jpg',
    sourceName: 'GH주택청약센터',
    sourceUrl: 'https://example.com/plan',
    imageUrl: null,
    expiresAt: null,
    ...plan,
  };
}

describe('FloorPlanSection', () => {
  it('평면도가 없으면 상자 가운데에 「평면도가 제공되지 않아요」만 적는다', () => {
    render(<FloorPlanSection floorPlans={[]} houseTypeLabel="36A" exclusiveAreaM2={null} />);

    expect(screen.getByText('평면도가 제공되지 않아요')).toBeTruthy();
    expect(screen.queryByText(/공고 원문에서 확인/)).toBeNull();
  });

  it('이미지를 받지 못한 평면도만 있으면 원문 링크 없이 제공되지 않는다고 적는다', () => {
    render(
      <FloorPlanSection
        floorPlans={[createPlan({})]}
        houseTypeLabel="36A"
        exclusiveAreaM2={null}
      />,
    );

    expect(screen.getByText('평면도가 제공되지 않아요')).toBeTruthy();
    expect(screen.queryByText('원문에서 평면도 보기')).toBeNull();
  });

  it('이미지를 받은 평면도만 장 수에 센다', () => {
    render(
      <FloorPlanSection
        floorPlans={[
          createPlan({ fileId: 'a', imageUrl: 'https://example.com/a.jpg' }),
          createPlan({ fileId: 'b', imageUrl: 'https://example.com/b.jpg' }),
          createPlan({ fileId: 'c' }),
        ]}
        houseTypeLabel="36A"
        exclusiveAreaM2={null}
      />,
    );

    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getAllByLabelText('36A 평면도 크게 보기')).toHaveLength(2);
  });
});
