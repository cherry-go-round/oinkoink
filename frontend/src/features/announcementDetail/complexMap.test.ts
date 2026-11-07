import { findComplexForUnit, getComplexMapHtml, listLocatedComplexes } from './complexMap';
import { formatDistance } from './labels';
import type { NoticeComplex } from './types';

const STATION = { name: '논현역', distanceM: 246, latitude: 37.4009, longitude: 126.7221 };

const LOCATED: NoticeComplex = {
  name: '인천논현3단지',
  address: '인천광역시 남동구 논현로 45',
  latitude: 37.4007,
  longitude: 126.7246,
  nearby: {
    radiusM: 1000,
    categories: [{ code: 'SW8', label: '지하철역', count: 3, places: [STATION] }],
  },
};

describe('listLocatedComplexes', () => {
  it('좌표가 없는 단지는 지도에서 뺀다', () => {
    const missing: NoticeComplex = { name: '부산모라', address: '부산광역시 사상구 모라동 656-6' };

    expect(listLocatedComplexes([LOCATED, missing])).toEqual([
      {
        name: '인천논현3단지',
        latitude: 37.4007,
        longitude: 126.7246,
        radiusM: 1000,
        places: [{ code: 'SW8', label: '지하철역', ...STATION }],
      },
    ]);
  });

  it('이름이 없으면 주소를 쓰고, 주변 시설이 없으면 반경도 없다', () => {
    const [complex] = listLocatedComplexes([
      { address: '경기도 평택시 비전4로 175', latitude: 1, longitude: 2 },
    ]);

    expect(complex.name).toBe('경기도 평택시 비전4로 175');
    expect(complex.radiusM).toBeNull();
    expect(complex.places).toEqual([]);
  });
});

describe('getComplexMapHtml', () => {
  const complex = { name: '단지', latitude: 1, longitude: 2, radiusM: 1000, places: [] };

  it('카카오 키가 있으면 카카오 지도 SDK, 없으면 OSM 타일을 쓴다', () => {
    const kakao = getComplexMapHtml([complex], 'js-key');
    const osm = getComplexMapHtml([complex]);

    expect(kakao).toContain('dapi.kakao.com/v2/maps/sdk.js?appkey=js-key&autoload=false');
    expect(kakao).not.toContain('tile.openstreetmap.org');
    expect(osm).toContain('tile.openstreetmap.org');
    expect(osm).not.toContain('dapi.kakao.com');
  });

  it('데이터 안의 </script>가 스크립트를 끊지 않는다', () => {
    const html = getComplexMapHtml([
      { name: '</script><b>x', latitude: 1, longitude: 2, radiusM: null, places: [] },
    ]);

    expect(html).not.toContain('</script><b>');
    expect(html).toContain('\\u003c/script>');
    expect(html).toContain('tile.openstreetmap.org');
  });
});

describe('findComplexForUnit', () => {
  const guri: NoticeComplex = { name: '구리갈매(09,보금4) S1' };
  const dasan: NoticeComplex = { name: '다산 진건 A1 행복주택' };

  it('상품·블록 표기를 빼고 지명이 맞는 단지 하나를 고른다', () => {
    expect(findComplexForUnit([guri, dasan], '구리갈매역세권 A-1블록')).toBe(guri);
  });

  it('여럿이 맞거나 하나도 안 맞으면 고르지 않는다', () => {
    const guri2: NoticeComplex = { name: '구리갈매 S2' };

    expect(findComplexForUnit([guri, guri2], '구리갈매역세권 A-1블록')).toBeNull();
    expect(findComplexForUnit([guri, dasan], '수원광교 행복주택')).toBeNull();
  });

  it('공고의 단지가 하나뿐이면 이름이 달라도 그 단지다', () => {
    expect(findComplexForUnit([guri], '행복주택')).toBe(guri);
  });
});

describe('formatDistance', () => {
  it('1km 미만은 m, 이상은 km로 적는다', () => {
    expect(formatDistance(624)).toBe('624m');
    expect(formatDistance(1000)).toBe('1km');
    expect(formatDistance(1250)).toBe('1.3km');
  });
});
