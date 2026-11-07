import { getComplexMapHtml, listLocatedComplexes } from './complexMap';
import { getNearbySummaryText } from './labels';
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
        places: [{ label: '지하철역', ...STATION }],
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

describe('getNearbySummaryText', () => {
  it('개수와 가장 가까운 곳의 거리를 적는다', () => {
    expect(
      getNearbySummaryText({ code: 'SW8', label: '지하철역', count: 3, places: [STATION] }),
    ).toBe('3곳 · 가장 가까운 곳 246m');
    expect(getNearbySummaryText({ code: 'MT1', label: '대형마트', count: 0, places: [] })).toBe(
      '없음',
    );
  });
});
