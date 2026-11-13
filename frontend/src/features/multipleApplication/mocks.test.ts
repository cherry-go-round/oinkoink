import { setMockApplicationScenario } from '@/features/housingApplication/mocks';

import { findMockNoticeNotices } from './mocks';
import { listNoticeLines } from './wording';

function listSourceNames(noticeId: string): string[] {
  return findMockNoticeNotices(noticeId).items.map((item) => item.sourceNoticeName);
}

describe('B14 mock은 BE처럼 같은 유형 공고에만 안내한다', () => {
  afterEach(() => setMockApplicationScenario('default'));

  it('청년 매입임대 공고에는 청년 매입임대 기록 안내만', () => {
    expect(listSourceNames('lh-jeju-youth-purchase')).toEqual([
      '제주 청년 매입임대',
      '경기 청년 매입임대 2차',
    ]);
  });

  it('행복주택 공고에는 행복주택 기록 안내만(상대 공고 이름 없는 예비 교체 안내는 화면에서 숨는다)', () => {
    expect(listSourceNames('sh-gangseo-happy')).toEqual(['행복주택 A', '행복주택 A']);
    expect(listNoticeLines(findMockNoticeNotices('sh-gangseo-happy').items)).toHaveLength(1);
  });

  it('같은 유형 기록이 없으면 줄이 없다', () => {
    expect(listSourceNames('lh-wonjong-national-waitlist')).toEqual([]);
  });

  it('유형을 모르는 공고는 안내를 생략한다', () => {
    expect(listSourceNames('unknown-notice')).toEqual([]);
  });

  it('「중복신청 모음」은 청년 매입임대 공고에서 화면에 그리는 문형이 모두 모인다', () => {
    setMockApplicationScenario('duplicateShowcase');
    const lines = listNoticeLines(findMockNoticeNotices('lh-jeju-youth-purchase').items);
    expect(lines).toHaveLength(13);
  });

  it('「중복신청 모음」은 행복주택 공고에서 예비 지위 앞으로 영향만 그린다', () => {
    setMockApplicationScenario('duplicateShowcase');
    expect(
      listNoticeLines(findMockNoticeNotices('sh-gangseo-happy').items).map((line) => line.message),
    ).toEqual([
      '이 공고에서 예비로 선정되면 수원 행복주택과 이 공고 중 한 곳의 예비 지위가 없어질 수 있어요',
    ]);
  });
});
