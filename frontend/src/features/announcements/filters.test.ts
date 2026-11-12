import { clearFilterGroup, hasFilterGroupSelection } from './filters';
import type { AnnouncementFilters } from './types';

const filters: AnnouncementFilters = {
  regions: [{ province: '서울', district: null }],
  applicantTypes: ['YOUTH', 'NEWLYWED'],
  supplyTypes: ['HAPPY'],
  agencies: [],
};

describe('칩별 필터 시트 항목', () => {
  it('그 항목에서 하나라도 골랐는지 본다', () => {
    expect(hasFilterGroupSelection(filters, 'applicant')).toBe(true);
    expect(hasFilterGroupSelection(filters, 'supply')).toBe(true);
    expect(hasFilterGroupSelection(filters, 'agency')).toBe(false);
  });

  it('「초기화」는 그 항목만 비우고 다른 항목·지역은 그대로 둔다', () => {
    expect(clearFilterGroup(filters, 'applicant')).toEqual({ ...filters, applicantTypes: [] });
    expect(clearFilterGroup(filters, 'supply')).toEqual({ ...filters, supplyTypes: [] });
  });
});
