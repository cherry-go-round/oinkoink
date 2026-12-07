import type { NoticeReceipt } from '@/features/notice/types';

import { createNoticeFeedTemplate } from './kakaoFeedTemplate';
import type { NoticeSummaryResponse } from './types';

function createSummary(receipt: Partial<NoticeReceipt> = {}): NoticeSummaryResponse {
  return {
    asOf: '2026-11-09T10:00:00+09:00',
    noticeId: 'notice-1',
    noticeDate: '2026-11-01',
    title: '다산역 행복주택 입주자 모집',
    agency: 'LH',
    displayType: null,
    supplyTypeName: null,
    supplyFrame: null,
    totalUnits: null,
    receipt: {
      status: 'OPEN',
      dateStatus: 'FIXED',
      start: { date: '2026-11-10' },
      end: { date: '2026-11-20' },
      rolling: false,
      rounds: [],
      ...receipt,
    },
    canceled: false,
    corrected: false,
    applyUrl: null,
    noticeFileId: null,
    bookmarked: false,
  };
}

describe('createNoticeFeedTemplate', () => {
  it('공고명·접수일·그림·웹 공고 상세 링크를 담는다', () => {
    const template = createNoticeFeedTemplate(createSummary(), 'https://portfolio.example');
    const link = {
      webUrl: 'https://portfolio.example/announcements/notice-1',
      mobileWebUrl: 'https://portfolio.example/announcements/notice-1',
      androidExecutionParams: { noticeId: 'notice-1' },
    };

    expect(template).toEqual({
      content: {
        title: '다산역 행복주택 입주자 모집',
        description: '접수일 2026.11.10 ~ 2026.11.20',
        imageUrl: 'https://portfolio.example/share/kakao-card.png',
        imageWidth: 800,
        imageHeight: 534,
        link,
      },
      buttons: [{ title: '공고 보러 가기', link }],
    });
  });

  it.each([
    ['수시 접수', { rolling: true }, '수시 접수 · 2026.11.20까지'],
    ['수시 접수·끝날짜 없음', { rolling: true, end: null }, '수시 접수'],
    [
      '차수가 여러 개',
      {
        rounds: [
          {
            applyTrackId: 'track-1',
            sourceLabel: '1순위 접수',
            start: { date: '2026-11-10' },
            end: { date: '2026-11-12' },
            status: 'OPEN' as const,
          },
          {
            applyTrackId: 'track-2',
            sourceLabel: '2순위 접수',
            start: { date: '2026-11-13' },
            end: { date: '2026-11-15' },
            status: 'UPCOMING' as const,
          },
        ],
      },
      '유형별 접수일 상이',
    ],
    ['끝날짜 없음', { end: null }, '접수일 2026.11.10 ~'],
    ['일정 미정', { dateStatus: 'TBD' as const }, '접수일 추후 공지'],
  ])('%s면 설명은 공고 카드 접수일 문구다', (_, receipt, expected) => {
    expect(createNoticeFeedTemplate(createSummary(receipt), 'https://portfolio.example').content.description).toBe(expected);
  });
});
