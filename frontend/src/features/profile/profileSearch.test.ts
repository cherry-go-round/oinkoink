import { getMockMyProfile } from './mocks';
import { filterSearchEntries, listSearchEntries } from './profileSearch';

const entries = listSearchEntries(getMockMyProfile(), '2026-11-06');

function search(query: string) {
  return filterSearchEntries(entries, query).map((entry) => entry.row.label);
}

describe('내 정보 검색', () => {
  it('칸 이름으로 찾는다', () => {
    expect(search('소득')).toContain('월평균 소득');
    expect(search('소득')).toContain('같은 등본 부모 세전 월평균 소득 합계');
  });

  it('별칭으로도 찾는다', () => {
    expect(search('소득근거지')).toEqual(['본인 근무지']);
  });

  it('영역·묶음 이름으로 찾는다', () => {
    expect(search('보훈')).toContain('국가유공자 등 해당 여부');
  });

  it('띄어쓰기와 상관없이 찾고, 낱말이 모두 들어 있어야 한다', () => {
    expect(search('월평균소득')).toContain('월평균 소득');
    expect(search('부모 자동차')).toEqual(['같은 등본 부모 자동차가액']);
  });

  it('나에게 해당하지 않는 칸은 찾지 않는다', () => {
    expect(search('배우자 총자산')).toEqual([]);
  });

  it('검색어가 비어 있으면 결과가 없다', () => {
    expect(filterSearchEntries(entries, '  ')).toEqual([]);
  });

  it('답하지 않은 칸은 입력하기로 나온다', () => {
    const [entry] = filterSearchEntries(entries, '직계존속 동일 등본');

    expect(entry.row.status).toBe('empty');
    expect(entry.path).toBe('기본 정보 · 직계존속 부양');
  });
});
