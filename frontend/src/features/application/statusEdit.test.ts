import { changeApplicationStatus } from './api';
import { saveStatusEdit } from './hooks/useHousingApplications';

jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  changeApplicationStatus: jest.fn(() => Promise.resolve()),
}));

const changeStatusMock = jest.mocked(changeApplicationStatus);

describe('진행 단계 수정 저장(B4)', () => {
  beforeEach(() => changeStatusMock.mockClear());

  test('진행 상태는 그 상태만 보낸다', async () => {
    await saveStatusEdit({ kind: 'status', applicationId: '1', status: 'DOCUMENT_TARGET' });
    expect(changeStatusMock.mock.calls).toEqual([['1', { status: 'DOCUMENT_TARGET' }]]);
  });

  test('계약 완료는 CONTRACTED 저장 뒤 계약 완료 종료를 보낸다', async () => {
    await saveStatusEdit({ kind: 'status', applicationId: '1', status: 'CONTRACTED' });
    expect(changeStatusMock.mock.calls).toEqual([
      ['1', { status: 'CONTRACTED' }],
      ['1', { status: 'CLOSED', terminationReason: 'CONTRACT_COMPLETED' }],
    ]);
  });

  test('미선정·취소·포기는 CLOSED와 사유를 보낸다', async () => {
    await saveStatusEdit({ kind: 'terminate', applicationId: '1', reason: 'WITHDRAWN' });
    expect(changeStatusMock.mock.calls).toEqual([
      ['1', { status: 'CLOSED', terminationReason: 'WITHDRAWN' }],
    ]);
  });
});
