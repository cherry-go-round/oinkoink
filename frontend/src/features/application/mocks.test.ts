import {
  cancelMockSubmission,
  changeMockApplicationStatus,
  findMockHousingApplicationDetail,
  findMockHousingApplications,
  findMockNextTasks,
  recordMockSubmission,
} from './mocks';

// 완료 기준 흐름을 mock 저장소로 확인한다: 상태 모름 → 서류제출 대상 → 제출했어요 → 제출 취소 → 계약 완료.
describe('신청 상세 mock 흐름', () => {
  const id = 'mock-application-unknown';

  test('상태를 바꾸고 제출·취소하면 다음 할 일이 바뀐다', () => {
    expect(findMockNextTasks(id).guide).toBe('REGISTER_STATUS');

    changeMockApplicationStatus(id, { status: 'DOCUMENT_TARGET' });
    expect(findMockNextTasks(id)).toMatchObject({
      guide: 'SUBMIT_DOCUMENTS',
      due: { event: 'DOC_SUBMIT' },
    });

    recordMockSubmission(id);
    expect(findMockHousingApplicationDetail(id).submissions).toHaveLength(1);
    expect(findMockNextTasks(id)).toMatchObject({
      guide: 'WAIT_RESULT_ANNOUNCE',
      due: { event: 'WINNER_ANNOUNCE' },
    });

    cancelMockSubmission(id);
    expect(findMockHousingApplicationDetail(id).submissions).toEqual([]);
    expect(findMockNextTasks(id).guide).toBe('SUBMIT_DOCUMENTS');
  });

  test('계약 완료 종료는 CONTRACTED일 때만 받고, 종료 목록 맨 앞으로 옮긴다', () => {
    expect(() =>
      changeMockApplicationStatus(id, {
        status: 'CLOSED',
        terminationReason: 'CONTRACT_COMPLETED',
      }),
    ).toThrow();

    changeMockApplicationStatus(id, { status: 'CONTRACTED' });
    changeMockApplicationStatus(id, { status: 'CLOSED', terminationReason: 'CONTRACT_COMPLETED' });

    expect(findMockHousingApplications('CLOSED').items[0]).toMatchObject({
      applicationId: id,
      completed: true,
      status: 'CONTRACTED',
      terminationReason: null,
    });
    expect(() => recordMockSubmission(id)).toThrow();
  });
});
