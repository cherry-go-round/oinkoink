import { render, screen } from '@testing-library/react-native';

import { NoticeCardSkeletons } from './NoticeCardSkeleton';

describe('공고 카드 스켈레톤', () => {
  it('불러오는 중임을 한 번에 알리고 카드 모양 자리 3장을 그린다', () => {
    render(<NoticeCardSkeletons />);

    const skeleton = screen.getByLabelText('공고를 불러오는 중');
    expect(skeleton.props.accessibilityRole ?? skeleton.props.role).toBe('progressbar');
    expect(skeleton.children).toHaveLength(3);
  });
});
