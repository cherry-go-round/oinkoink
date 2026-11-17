import { getDefaultListTab, parseListTab } from './listTab';

describe('신청 관리 탭 고르기(-795)', () => {
  test('주소의 tab을 그대로 쓰고, 예전 scope=CLOSED도 종료로 받는다', () => {
    expect(parseListTab('BEFORE', undefined)).toBe('BEFORE');
    expect(parseListTab(undefined, 'CLOSED')).toBe('CLOSED');
    expect(parseListTab('WRONG', undefined)).toBeNull();
    expect(parseListTab(undefined, undefined)).toBeNull();
  });

  test('진행 중 기록이 있으면 진행 중, 없고 신청 전이 있으면 신청 전, 둘 다 없으면 진행 중', () => {
    expect(getDefaultListTab(2, 1)).toBe('ACTIVE');
    expect(getDefaultListTab(0, 1)).toBe('BEFORE');
    expect(getDefaultListTab(0, 0)).toBe('ACTIVE');
  });
});
