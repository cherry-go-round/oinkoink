import { readApplicantTypeLabel } from './routeParams';

describe('readApplicantTypeLabel', () => {
  it('아는 신청 유형은 문구로 읽는다', () => {
    expect(readApplicantTypeLabel('YOUTH')).toBe('청년');
    expect(readApplicantTypeLabel('NEWLYWED')).toBe('신혼부부');
  });

  it('값이 없으면 null이다', () => {
    expect(readApplicantTypeLabel(undefined)).toBeNull();
    expect(readApplicantTypeLabel('')).toBeNull();
  });

  it('모르는 값이면 null이다', () => {
    expect(readApplicantTypeLabel('youth')).toBeNull();
    expect(readApplicantTypeLabel('toString')).toBeNull();
  });
});
