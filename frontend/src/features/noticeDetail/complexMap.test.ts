import {
  findComplexForUnit,
  getComplexDisplayName,
  getComplexMapHtml,
  getInitialSelection,
  getSelectPlacesMessage,
  getSelectPlacesScript,
  getUnitDisplayName,
  isMapFrameUrl,
  keepCategoryCode,
  listLocatedComplexes,
  parseComplexMapMessage,
} from './complexMap';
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

    expect(listLocatedComplexes([missing, LOCATED])).toEqual([
      {
        index: 1,
        name: '인천논현3단지',
        latitude: 37.4007,
        longitude: 126.7246,
        radiusM: 1000,
        categoryRadiusM: {},
        places: [{ code: 'SW8', label: '지하철역', ...STATION }],
      },
    ]);
  });

  it('반경이 따로 있는 종류(버스 정류장 500m)는 종류별 반경으로 남긴다', () => {
    const bus = { code: 'BUS', label: '버스 정류장', radiusM: 500, count: 1, places: [STATION] };
    const [complex] = listLocatedComplexes([
      { ...LOCATED, nearby: { radiusM: 1000, categories: [...LOCATED.nearby!.categories, bus] } },
    ]);

    expect(complex.radiusM).toBe(1000);
    expect(complex.categoryRadiusM).toEqual({ BUS: 500 });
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
  const complex = {
    index: 0,
    name: '단지',
    latitude: 1,
    longitude: 2,
    radiusM: 1000,
    categoryRadiusM: {},
    places: [],
  };
  const selection = { complexIndex: 0, categoryCode: 'SW8' };

  it('카카오 키가 있으면 카카오 지도 SDK, 없으면 OSM 타일을 쓴다', () => {
    const kakao = getComplexMapHtml([complex], selection, 'js-key');
    const osm = getComplexMapHtml([complex], selection);

    expect(kakao).toContain('dapi.kakao.com/v2/maps/sdk.js?appkey=js-key&autoload=false');
    expect(kakao).not.toContain('tile.openstreetmap.org');
    expect(osm).toContain('tile.openstreetmap.org');
    expect(osm).not.toContain('dapi.kakao.com');
  });

  it('지도 안 링크(출처 표시·카카오 로고)는 새 창으로 연다', () => {
    for (const html of [
      getComplexMapHtml([complex], selection, 'js-key'),
      getComplexMapHtml([complex], selection),
    ]) {
      expect(html).toContain('<base target="_blank">');
    }
    expect(getComplexMapHtml([complex], selection)).toContain('&copy; OpenStreetMap contributors');
  });

  it('처음 고른 단지·종류를 넣는다', () => {
    const html = getComplexMapHtml([complex], { complexIndex: 0, categoryCode: 'CE7' });

    expect(html).toContain('var state = {"complexIndex":0,"categoryCode":"CE7"};');
  });

  it('데이터 안의 </script>가 스크립트를 끊지 않는다', () => {
    const html = getComplexMapHtml(
      [
        {
          index: 0,
          name: '</script><b>x',
          latitude: 1,
          longitude: 2,
          radiusM: null,
          categoryRadiusM: {},
          places: [],
        },
      ],
      selection,
    );

    expect(html).not.toContain('</script><b>');
    expect(html).toContain('\\u003c/script>');
    expect(html).toContain('tile.openstreetmap.org');
  });
});

describe('지도 메시지', () => {
  it('우리 지도가 보낸 단지 순번만 읽는다(앱은 문자열, 웹은 객체)', () => {
    const message = { source: 'oinkoink-complex-map', type: 'select-complex', index: 2 };

    expect(parseComplexMapMessage(JSON.stringify(message))).toBe(2);
    expect(parseComplexMapMessage(message)).toBe(2);
    expect(parseComplexMapMessage({ ...message, source: 'other' })).toBeNull();
    expect(parseComplexMapMessage({ ...message, index: -1 })).toBeNull();
    expect(parseComplexMapMessage('not json')).toBeNull();
    expect(parseComplexMapMessage(null)).toBeNull();
  });

  it('지도에 고른 값을 넣는 스크립트와 메시지', () => {
    const selection = { complexIndex: 1, categoryCode: 'PM9' };

    expect(getSelectPlacesScript(selection)).toBe(
      'window.selectPlaces && window.selectPlaces(1, "PM9"); true;',
    );
    expect(getSelectPlacesMessage(selection)).toEqual({
      source: 'oinkoink-complex-map',
      type: 'select-places',
      complexIndex: 1,
      categoryCode: 'PM9',
    });
  });
});

describe('isMapFrameUrl', () => {
  const base = 'https://portfolio.example/';

  it('처음 그린 지도 HTML과 빈 문서만 지도 칸에서 연다', () => {
    expect(isMapFrameUrl(base, base)).toBe(true);
    expect(isMapFrameUrl('about:blank', base)).toBe(true);
    expect(isMapFrameUrl('https://www.openstreetmap.org/copyright', base)).toBe(false);
    expect(isMapFrameUrl('https://map.kakao.com/', base)).toBe(false);
    expect(isMapFrameUrl('https://portfolio.example/notices/1', base)).toBe(false);
  });
});

describe('처음 고르기·종류 유지', () => {
  const cafe = { code: 'CE7', label: '카페', count: 0, places: [] };

  it('좌표가 있는 첫 단지의 첫 종류를 고른다', () => {
    const missing: NoticeComplex = { name: '부산모라' };

    expect(getInitialSelection([missing, LOCATED])).toEqual({
      complexIndex: 1,
      categoryCode: 'SW8',
    });
    expect(getInitialSelection([missing])).toEqual({ complexIndex: 0, categoryCode: 'SW8' });
  });

  it('바꾼 단지에 고른 종류가 없으면 첫 종류로 바꾼다', () => {
    const cafeOnly: NoticeComplex = { ...LOCATED, nearby: { radiusM: 1000, categories: [cafe] } };

    expect(keepCategoryCode(LOCATED, 'SW8')).toBe('SW8');
    expect(keepCategoryCode(cafeOnly, 'SW8')).toBe('CE7');
    expect(keepCategoryCode(undefined, 'SW8')).toBe('SW8');
  });
});

describe('findComplexForUnit', () => {
  it('서버가 이은 단지 순번이 있으면 이름과 상관없이 그 단지다(-785)', () => {
    const complexes: NoticeComplex[] = [
      { complexIndex: 0, name: '평택고덕AB-10(공임리츠) Ab-10' },
      { complexIndex: 1, name: '평택고덕국제화계획 Aab1(공임리츠) A-1' },
    ];

    expect(findComplexForUnit(complexes, '고덕 A-10', 0)).toBe(complexes[0]);
    expect(findComplexForUnit(complexes, '고덕 A-10', 1)).toBe(complexes[1]);
    // 순번이 목록에 없으면 이름으로 맞춘다(지명이 둘에 걸려 고르지 않는다)
    expect(findComplexForUnit(complexes, '고덕', 5)).toBeNull();
    // 순번 칸이 없는 옛 응답은 목록 자리로 본다
    expect(findComplexForUnit([{ name: '가' }, { name: '나' }], '다', 1)?.name).toBe('나');
  });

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

  it('블록 번호가 같은 단지를 고른다(실서버 화성동탄2)', () => {
    const dongtan = [
      { name: '화성동탄2 A-53블록 행복주택' },
      { name: '화성동탄2 A-54블록 행복주택' },
      { name: '화성동탄2 A4-1블록 행복주택' },
      { name: '화성동탄2 지원6-2블록 지역전략산업지원주택' },
    ];
    expect(findComplexForUnit(dongtan, 'A4-1블록')).toBe(dongtan[2]);
    expect(findComplexForUnit(dongtan, '화성동탄2 A4-1블록')).toBe(dongtan[2]);
    expect(findComplexForUnit(dongtan, 'A53블록')).toBe(dongtan[0]);
    expect(findComplexForUnit(dongtan, '지원6-2블록')).toBe(dongtan[3]);
    expect(findComplexForUnit(dongtan, 'C26블록')).toBeNull();
  });

  it('공고의 단지가 하나뿐이면 이름이 달라도 그 단지다', () => {
    expect(findComplexForUnit([guri], '행복주택')).toBe(guri);
  });

  it('하나뿐인 단지라도 주소가 모집단위 지역과 다르면 고르지 않는다(실서버 청년매입 20900, -822)', () => {
    const pocheon: NoticeComplex = { name: null, address: '경기도 포천시 포천로1585번길 8' };

    expect(
      findComplexForUnit([pocheon], '김포시 구래동(더럭스나인)', null, '경기도 김포시'),
    ).toBeNull();
    expect(findComplexForUnit([pocheon], '포천시 신읍동(헤리센트)', null, '경기도 포천시')).toBe(
      pocheon,
    );
    // 지역을 모르면 지금처럼 그 단지다
    expect(findComplexForUnit([pocheon], '헤리센트', null, null)).toBe(pocheon);
  });

  it('이름이 빈 모집단위도 서버가 이은 단지를 찾는다(실서버 932, -822)', () => {
    const complex: NoticeComplex = {
      complexIndex: 0,
      name: '도청이전신도시 RH10-2BL 국민임대',
      address: '충청남도 홍성군 홍북읍 홍예로 163',
    };

    expect(findComplexForUnit([complex], '', 0, '충청남도 홍성군')).toBe(complex);
    expect(getUnitDisplayName('', complex.name)).toBe('도청이전신도시 RH10-2BL 국민임대');
  });
});

describe('getUnitDisplayName', () => {
  it('코드뿐인 이름은 기관 단지명(「블록」까지) 뒤에 코드를 붙인다(실서버 과천 S12)', () => {
    expect(getUnitDisplayName('B04-1', '과천지식정보타운 S12블록 행복주택')).toBe(
      '과천지식정보타운 S12블록 B04-1',
    );
    // 기관 단지명의 괄호 부분은 뗀다
    expect(getUnitDisplayName('A24', '구리갈매(09,보금4) S1')).toBe('구리갈매 S1 A24');
  });

  it('기관 단지명에 같은 블록 번호가 있으면 코드를 다시 붙이지 않는다', () => {
    expect(getUnitDisplayName('A4-1블록', '화성동탄2 A4-1블록 행복주택')).toBe(
      '화성동탄2 A4-1블록',
    );
  });

  it('지명이 있는 이름이나 이어진 단지가 없으면 그대로 둔다', () => {
    expect(getUnitDisplayName('강동리엔파크 11단지', '강동리엔파크 11단지 행복주택')).toBe(
      '강동리엔파크 11단지',
    );
    expect(getUnitDisplayName('B04-1', null)).toBe('B04-1');
  });
});

describe('formatDistance', () => {
  it('1km 미만은 m, 이상은 km로 적는다', () => {
    expect(formatDistance(624)).toBe('624m');
    expect(formatDistance(1000)).toBe('1km');
    expect(formatDistance(1250)).toBe('1.3km');
  });
});

describe('getComplexDisplayName', () => {
  it('기관 단지명의 괄호 부분을 빼고 띄어쓰기를 정리한다', () => {
    expect(getComplexDisplayName('구리갈매(09,보금4) S1')).toBe('구리갈매 S1');
    expect(getComplexDisplayName('남양주별내 (11,국임) A1-2')).toBe('남양주별내 A1-2');
    expect(getComplexDisplayName('화성동탄2 A4-1블록 행복주택')).toBe(
      '화성동탄2 A4-1블록 행복주택',
    );
  });

  it('괄호뿐이면 원값을 쓴다', () => {
    expect(getComplexDisplayName('(가칭)')).toBe('(가칭)');
  });
});
