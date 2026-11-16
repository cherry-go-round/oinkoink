import { getStatusBadgeLabel, isDocumentSubmittedShown } from './cardText';

describe('서류 제출 완료 표시(-840)', () => {
  test('서류제출 대상이고 안내가 결과 발표 기다리기면 서류를 낸 것이다', () => {
    expect(isDocumentSubmittedShown('DOCUMENT_TARGET', 'WAIT_RESULT_ANNOUNCE')).toBe(true);
    expect(getStatusBadgeLabel('DOCUMENT_TARGET', 'WAIT_RESULT_ANNOUNCE')).toBe('서류 제출 완료');
  });

  test('아직 안 냈거나 안내 코드가 없으면 서류제출 대상 그대로다', () => {
    expect(getStatusBadgeLabel('DOCUMENT_TARGET', 'SUBMIT_DOCUMENTS')).toBe('서류 제출 대상');
    expect(getStatusBadgeLabel('DOCUMENT_TARGET', null)).toBe('서류 제출 대상');
  });

  test('다른 상태의 결과 발표 기다리기는 서류 제출 완료가 아니다', () => {
    expect(isDocumentSubmittedShown('SUBMITTED', 'WAIT_RESULT_ANNOUNCE')).toBe(false);
    expect(getStatusBadgeLabel('SUBMITTED', 'WAIT_RESULT_ANNOUNCE')).toBe('신청 완료');
  });

  test('상태 모름은 신청 완료로 보인다', () => {
    expect(getStatusBadgeLabel('UNKNOWN', 'REGISTER_STATUS')).toBe('신청 완료');
  });
});
