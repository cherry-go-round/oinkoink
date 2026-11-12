import { parseStatusTab } from './statusTab';

describe('parseStatusTab', () => {
  it('세 탭 값은 그대로 읽는다', () => {
    expect(parseStatusTab('beforeReceipt')).toBe('beforeReceipt');
    expect(parseStatusTab('receiving')).toBe('receiving');
    expect(parseStatusTab('closed')).toBe('closed');
  });

  it('값이 없으면 접수 중이다', () => {
    expect(parseStatusTab(undefined)).toBe('receiving');
  });

  it('모르는 값이면 접수 중이다', () => {
    expect(parseStatusTab('')).toBe('receiving');
    expect(parseStatusTab('CLOSED')).toBe('receiving');
    expect(parseStatusTab('unknown')).toBe('receiving');
  });
});
