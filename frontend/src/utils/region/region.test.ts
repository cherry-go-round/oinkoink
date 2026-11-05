import { decodeInterestRegions, encodeInterestRegions } from './interestRegions';
import { getRegionLabel, toggleRegionInSelection } from './region';
import { toRegionCodes } from './regionCode';
import { findRegionByCode, nationwideRegion, regionEntries } from './regionData';

function region(code: string) {
  const value = findRegionByCode(code);
  if (!value) throw new Error(`missing ${code}`);
  return value;
}

describe('지역 사전과 선택', () => {
  test('사전은 모든 코드와 부모가 유효하고 세종·일반구를 보존한다', () => {
    const codes = new Set(regionEntries.map((entry) => entry.code));
    expect(regionEntries).toHaveLength(284);
    expect(codes.size).toBe(284);
    expect(regionEntries.every((entry) => /^\d{5}$/.test(entry.code))).toBe(true);
    expect(regionEntries.every((entry) => !entry.parentCode || codes.has(entry.parentCode))).toBe(
      true,
    );
    expect(region('36110').province).toBe('세종');
    expect(getRegionLabel(region('41111'))).toBe('경기 수원시 장안구');
  });

  test('전국과 상위·하위는 겹치지 않고 서로 다른 지역은 유지한다', () => {
    const seoul = region('11000');
    const jongno = region('11110');
    const suwon = region('41110');
    const jangan = region('41111');
    let selected = toggleRegionInSelection([nationwideRegion], seoul);
    selected = toggleRegionInSelection(selected, jongno);
    expect(toRegionCodes(selected)).toEqual(['11110']);
    selected = toggleRegionInSelection(selected, suwon);
    selected = toggleRegionInSelection(selected, jangan);
    expect(toRegionCodes(selected)).toEqual(['11110', '41111']);
    expect(toggleRegionInSelection(selected, nationwideRegion)).toEqual([nationwideRegion]);
  });

  test('선택한 코드만 저장하고 전국·잘못된 저장값을 구분한다', () => {
    const selected = [region('11110'), region('41111')];
    expect(encodeInterestRegions(selected)).toBe('v1|11110,41111');
    expect(decodeInterestRegions(encodeInterestRegions(selected))).toEqual(selected);
    expect(decodeInterestRegions(null)).toEqual([nationwideRegion]);
    expect(decodeInterestRegions('v1|')).toEqual([nationwideRegion]);
    expect(() => decodeInterestRegions('v1|11110,99999')).toThrow();
    expect(() => decodeInterestRegions('v1|41000,41110')).toThrow();
    expect(() => decodeInterestRegions('broken')).toThrow();
  });
});
