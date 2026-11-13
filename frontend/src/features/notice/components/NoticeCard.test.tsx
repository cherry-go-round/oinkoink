import { fireEvent, render, screen } from '@testing-library/react-native';

import { findMockNoticeList } from '../mocks';
import { NoticeCard } from './NoticeCard';

const notice = findMockNoticeList({ page: 0, size: 1 }).items[0];

describe('NoticeCard 스크랩', () => {
  it('스크랩 버튼을 누르면 스크랩만 바뀌고 카드 이동은 일어나지 않는다', () => {
    const onPress = jest.fn();
    const onScrapPress = jest.fn();
    render(
      <NoticeCard
        notice={{ ...notice, bookmarked: false }}
        today="2026-11-13"
        onPress={onPress}
        onScrapPress={onScrapPress}
      />,
    );

    const button = screen.getByLabelText('스크랩');
    expect(button.props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(button);

    expect(onScrapPress).toHaveBeenCalledWith(notice.noticeId, false);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('스크랩한 공고는 선택된 상태로 읽히고, 요청 중이면 잠근다', () => {
    render(
      <NoticeCard
        notice={{ ...notice, bookmarked: true }}
        today="2026-11-13"
        onPress={jest.fn()}
        onScrapPress={jest.fn()}
        isScrapPending
      />,
    );

    expect(screen.getByLabelText('스크랩').props.accessibilityState).toMatchObject({
      selected: true,
      disabled: true,
    });
  });

  it('스크랩 동작을 넘기지 않으면 버튼을 그리지 않는다', () => {
    render(<NoticeCard notice={notice} today="2026-11-13" onPress={jest.fn()} />);

    expect(screen.queryByLabelText('스크랩')).toBeNull();
  });
});
