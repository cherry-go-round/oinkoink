import type { ApplicationListItem } from '@/features/housingApplication/types';

import { pickHomeApplication } from './pickHomeApplication';

function item(id: string, daysLeft: number | null, hasNextTask = true): ApplicationListItem {
  return {
    id,
    noticeId: `notice-${id}`,
    agency: 'LH',
    title: `공고 ${id}`,
    isCorrected: false,
    statusFlow: 'STANDARD',
    status: 'DOCUMENT_TARGET',
    isCompleted: false,
    closedReason: null,
    summary: '',
    nextTask: hasNextTask ? { title: '서류 제출하기', dueText: null, daysLeft } : null,
    nextTaskGuide: null,
    house: null,
  };
}

describe('홈 내 공고 한 장 고르기', () => {
  test('다음 할 일 마감이 가장 가까운 기록이다', () => {
    expect(pickHomeApplication([item('a', 7), item('b', 2), item('c', 5)])?.id).toBe('b');
  });

  test('오늘 마감(0)이 가장 앞이다', () => {
    expect(pickHomeApplication([item('a', 3), item('b', 0)])?.id).toBe('b');
  });

  test('날짜가 없거나 다음 할 일이 없는 기록은 날짜 있는 기록 뒤다', () => {
    expect(pickHomeApplication([item('a', null), item('b', null, false), item('c', 30)])?.id).toBe(
      'c',
    );
  });

  test('마감이 같거나 모두 날짜가 없으면 B2 순서(최근 등록)에서 앞선 기록이다', () => {
    expect(pickHomeApplication([item('a', 4), item('b', 4)])?.id).toBe('a');
    expect(pickHomeApplication([item('a', null), item('b', null)])?.id).toBe('a');
  });

  test('기록이 없으면 null이다', () => {
    expect(pickHomeApplication([])).toBeNull();
  });
});
