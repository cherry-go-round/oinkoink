import {
  filterDistrictChoices,
  findDistrictChoice,
  listDistrictChoices,
  provinceChoices,
} from './regionChoices';

describe('지역 선택 목록', () => {
  it('시·도는 짧은 이름과 선택칸 이름을 함께 가진다', () => {
    expect(provinceChoices[0]).toEqual({ code: '11000', label: '서울', fullName: '서울특별시' });
    expect(provinceChoices.some((item) => item.label === '전남광주')).toBe(true);
  });

  it('서울은 구 25개다', () => {
    expect(listDistrictChoices('11000')).toHaveLength(25);
  });

  it('일반구가 있는 시는 빼고 그 구로 고른다', () => {
    const labels = listDistrictChoices('41000').map((choice) => choice.district);

    expect(labels).toContain('수원시 장안구');
    expect(labels).not.toContain('수원시');
  });

  it('시·군·구는 가나다순이다', () => {
    const labels = listDistrictChoices('11000').map((choice) => choice.district);

    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'ko')));
  });

  it('아래 시·군·구가 없는 시·도와 모르는 코드는 빈 목록이다', () => {
    expect(listDistrictChoices('36110')).toEqual([]);
    expect(listDistrictChoices('99999')).toEqual([]);
  });

  it('검색어로 시·군·구를 찾는다', () => {
    expect(filterDistrictChoices(' 장안 ')).toContainEqual({
      code: '41111',
      province: '경기',
      district: '수원시 장안구',
    });
    expect(filterDistrictChoices('')).toEqual([]);
  });

  it('시·도 이름으로 찾으면 그 시·도의 시·군·구가 다 나온다', () => {
    expect(filterDistrictChoices('제주')).toHaveLength(2);
  });

  it('고를 수 있는 코드만 찾는다', () => {
    expect(findDistrictChoice('41111')?.district).toBe('수원시 장안구');
    expect(findDistrictChoice('41110')).toBeUndefined();
    expect(findDistrictChoice('41000')).toBeUndefined();
  });
});
