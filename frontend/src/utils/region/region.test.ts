import { decodeInterestRegions, encodeInterestRegions } from './interestRegions';
import {
  getRegionLabel,
  getRegionLine,
  getRegionSummary,
  getRegionTitle,
  toggleRegionInSelection,
} from './region';
import { toRegionCodes } from './regionCode';
import {
  findRegionByCode,
  findProvinceCode,
  findRegionByLabel,
  getProvinceLabel,
  nationwideRegion,
  PROVINCE_ORDER,
  regionEntries,
  regionOptions,
} from './regionData';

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

  test('전남광주통합특별시는 화면에 전남광주로 보이고 전체 이름·별칭은 그대로다', () => {
    const mokpo = regionEntries.find((entry) => entry.code === '12110');
    expect(getRegionLabel(region('12000'))).toBe('전남광주 전체');
    expect(getRegionLabel(region('12110'))).toBe('전남광주 목포시');
    expect(mokpo?.fullName).toBe('전남광주통합특별시 목포시');
    expect(mokpo?.aliases).toContain('전남 목포시');
    expect(findRegionByLabel('전남광주', '목포시')?.code).toBe('12110');
    expect(getProvinceLabel('전남광주통합특별시')).toBe('전남광주');
    expect(findProvinceCode('12110')).toBe('12000');
    expect(getProvinceLabel('서울')).toBe('서울');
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

  test('시·도는 전국 다음 수도권부터, 시·군·구는 가나다순으로 보인다(-700)', () => {
    expect(regionOptions.map((option) => option.province).slice(0, 5)).toEqual([
      '전국',
      '서울',
      '경기',
      '인천',
      '부산',
    ]);
    expect(regionOptions.at(-1)?.province).toBe('제주');
    // 시·도는 하나도 빠지지 않는다
    const provinceCount = regionEntries.filter((entry) => entry.parentCode === null).length;
    expect(regionOptions).toHaveLength(provinceCount + 1);
    expect(PROVINCE_ORDER).toHaveLength(provinceCount);

    const gyeonggi = regionOptions.find((option) => option.province === '경기');
    const districts = gyeonggi?.districts ?? [];
    expect(districts.slice(0, 3)).toEqual(['가평군', '고양시', '고양시 덕양구']);
    expect([...districts].sort((a, b) => a.localeCompare(b, 'ko'))).toEqual(districts);
  });

  test('순서를 바꿔도 저장 값(시·도 이름·코드)은 그대로다', () => {
    const jeonnam = regionOptions.find((option) => option.province.startsWith('전남'));
    expect(jeonnam?.province).toBe(region('12000').province);
  });

  test('요약은 시·도만 겹치지 않게 시·도 순서로 모으고 구분 기호를 고를 수 있다', () => {
    const regions = [region('41110'), region('11110'), region('41111')];
    expect(getRegionSummary(regions)).toBe('서울 · 경기');
    expect(getRegionSummary(regions, '·')).toBe('서울·경기');
    expect(getRegionSummary([])).toBe('지역 선택');
  });

  test('홈 제목은 시·도 2곳까지 이어 쓰고 3곳부터 「첫 시·도 외 n곳」으로 줄인다(-714)', () => {
    // 같은 시·도의 시·군·구 여러 개는 1곳으로 센다
    expect(getRegionTitle([region('41110'), region('41111')])).toBe('경기');
    expect(getRegionTitle([region('41110'), region('11110')])).toBe('서울·경기');
    expect(getRegionTitle([region('30000'), region('41110'), region('11110')])).toBe('서울 외 2곳');
    expect(
      getRegionTitle([region('26000'), region('28000'), region('30000'), region('41110')]),
    ).toBe('경기 외 3곳');
    expect(getRegionTitle([nationwideRegion])).toBe('전국');
    expect(getRegionTitle([])).toBe('지역 선택');
  });
});

describe('공고 카드 지역 줄', () => {
  test('첫 지역과 나머지 수를 보인다', () => {
    const first = { province: '서울', district: '강서구' };
    expect(getRegionLine({ region: { nationwide: false, first, otherCount: 2 } })).toBe(
      '서울 강서구 외 2곳',
    );
    expect(getRegionLine({ region: { nationwide: false, first, otherCount: 0 } })).toBe(
      '서울 강서구',
    );
  });

  test('전국·시·도 전체·모름', () => {
    expect(getRegionLine({ region: { nationwide: true, first: null, otherCount: 0 } })).toBe(
      '전국',
    );
    expect(
      getRegionLine({
        region: {
          nationwide: false,
          first: { province: '전남광주통합특별시', district: null },
          otherCount: 0,
        },
      }),
    ).toBe('전남광주');
    expect(getRegionLine({ region: null })).toBeNull();
    expect(getRegionLine({ region: { nationwide: false, first: null, otherCount: 3 } })).toBeNull();
  });
});
