import { getNotificationPath } from './notificationRoute';

describe('getNotificationPath', () => {
  it.each([
    ['DOCUMENT_DEADLINE', '/applications/42/tasks?tab=documents'],
    ['APPLICATION_DEADLINE', '/applications/42/tasks'],
    ['STATUS_CONFIRMATION', '/'],
  ])('%s는 %s를 연다', (type, path) => {
    expect(getNotificationPath({ version: 1, type, applicationId: '42', noticeId: null })).toBe(
      path,
    );
  });

  it('신청 기록 id가 숫자로 와도 연다', () => {
    expect(getNotificationPath({ version: 1, type: 'DOCUMENT_DEADLINE', applicationId: 7 })).toBe(
      '/applications/7/tasks?tab=documents',
    );
  });

  it('version이 문자열 1이어도 연다', () => {
    expect(
      getNotificationPath({ version: '1', type: 'DOCUMENT_DEADLINE', applicationId: '7' }),
    ).toBe('/applications/7/tasks?tab=documents');
  });

  it.each([
    ['data 없음', undefined],
    ['모르는 version', { version: 2, type: 'DOCUMENT_DEADLINE', applicationId: '1' }],
    ['version 없음', { type: 'DOCUMENT_DEADLINE', applicationId: '1' }],
    ['모르는 종류', { version: 1, type: 'NOTICE_CHANGE', applicationId: '1' }],
    ['신청 기록 id 없음', { version: 1, type: 'DOCUMENT_DEADLINE', applicationId: null }],
    ['신청 기록 id 빈 값', { version: 1, type: 'DOCUMENT_DEADLINE', applicationId: '' }],
  ])('%s면 열지 않는다', (_name, data) => {
    expect(getNotificationPath(data)).toBeNull();
  });
});
