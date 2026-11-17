import { getNoticeEmptyCopy, NOTICE_EMPTY_MESSAGES, SCRAP_ONLY_EMPTY } from './labels';

describe('getNoticeEmptyCopy', () => {
  it('스크랩만 보기가 꺼져 있으면 탭·필터 문구를 쓴다', () => {
    expect(
      getNoticeEmptyCopy({
        statusTab: 'receiving',
        isScrapOnly: false,
        isFiltered: false,
        bookmarkTotalCount: null,
      }),
    ).toEqual({ message: NOTICE_EMPTY_MESSAGES.receiving.default });

    expect(
      getNoticeEmptyCopy({
        statusTab: 'receiving',
        isScrapOnly: false,
        isFiltered: true,
        bookmarkTotalCount: 0,
      }),
    ).toEqual({ message: NOTICE_EMPTY_MESSAGES.receiving.filtered });
  });

  it('스크랩이 하나도 없으면 무엇을 하면 되는지 함께 알린다', () => {
    expect(
      getNoticeEmptyCopy({
        statusTab: 'closed',
        isScrapOnly: true,
        isFiltered: true,
        bookmarkTotalCount: 0,
      }),
    ).toEqual({ message: SCRAP_ONLY_EMPTY.message, description: SCRAP_ONLY_EMPTY.description });
  });

  it('스크랩은 있는데 이 조건에만 없으면 조건 문구를 쓴다', () => {
    expect(
      getNoticeEmptyCopy({
        statusTab: 'beforeReceipt',
        isScrapOnly: true,
        isFiltered: false,
        bookmarkTotalCount: 3,
      }),
    ).toEqual({ message: SCRAP_ONLY_EMPTY.filtered });
  });

  it('전체 스크랩 수를 아직 못 받았으면 상세 필터 유무로 어림잡는다', () => {
    const noFilter = getNoticeEmptyCopy({
      statusTab: 'receiving',
      isScrapOnly: true,
      isFiltered: false,
      bookmarkTotalCount: null,
    });
    const filtered = getNoticeEmptyCopy({
      statusTab: 'receiving',
      isScrapOnly: true,
      isFiltered: true,
      bookmarkTotalCount: null,
    });

    expect(noFilter.description).toBe(SCRAP_ONLY_EMPTY.description);
    expect(filtered).toEqual({ message: SCRAP_ONLY_EMPTY.filtered });
  });
});
