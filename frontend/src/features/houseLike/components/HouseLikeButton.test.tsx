import { render, screen } from '@testing-library/react-native';

import { HouseLikeButton } from './HouseLikeButton';

jest.mock('../hooks/useHouseLikes', () => ({
  useHouseLikes: () => ({
    data: { noticeId: 'N-1', trackId: null, likeCount: 0, likes: [] },
    listHouseTypes: jest.fn(),
    addHouseLike: jest.fn(),
    removeHouseLike: jest.fn(),
  }),
}));
jest.mock('../navigation', () => ({ openWorldCup: jest.fn() }));

function renderButton(houseTypes: readonly string[]) {
  render(
    <HouseLikeButton
      noticeId="N-1"
      trackId={null}
      applicantType={null}
      recruitUnitId="RU-1"
      houseTypes={houseTypes}
      unitName="강동리엔파크 11단지"
      onMessage={jest.fn()}
    />,
  );
}

describe('HouseLikeButton', () => {
  it('찜할 주택형이 있으면 하트를 보인다', () => {
    renderButton(['29S']);

    expect(screen.getByRole('button', { name: '강동리엔파크 11단지 찜하기' })).toBeOnTheScreen();
  });

  // 물색형처럼 찜(F2)이 받는 주택형이 없는 단지는 눌러도 찜할 수 없어 하트를 두지 않는다(-736)
  it('찜할 주택형이 없으면 하트를 숨긴다', () => {
    renderButton([]);

    expect(screen.queryByRole('button', { name: /찜하기/ })).not.toBeOnTheScreen();
  });
});
