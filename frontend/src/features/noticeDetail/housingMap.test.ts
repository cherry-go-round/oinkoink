import {
  getHousingMapHtml,
  getSelectHouseMessage,
  getSelectHouseScript,
  parseHousingMapMessage,
} from './housingMap';
import type { HousingPin } from './housingTabList';

const pins: HousingPin[] = [
  {
    recruitUnitId: 'ru-1',
    name: '강동리엔파크 14단지',
    latitude: 37.55,
    longitude: 127.15,
    isOffered: true,
  },
  {
    recruitUnitId: 'ru-4',
    name: '고덕강일 8단지',
    latitude: 37.56,
    longitude: 127.17,
    isOffered: false,
  },
];

describe('주택 지도 HTML', () => {
  it('카카오 키가 있으면 카카오 지도 SDK, 없으면 OSM 타일을 쓴다', () => {
    expect(getHousingMapHtml(pins, 'ru-1', 'key')).toContain('dapi.kakao.com/v2/maps/sdk.js');
    expect(getHousingMapHtml(pins, 'ru-1')).toContain('tile.openstreetmap.org');
  });

  it('핀과 처음 고른 주택을 넣고, 흐린 핀·고른 핀 모양을 둔다', () => {
    const html = getHousingMapHtml(pins, 'ru-1');

    expect(html).toContain('"recruitUnitId":"ru-4"');
    expect(html).toContain('"isOffered":false');
    expect(html).toContain('var selectedId = "ru-1"');
    expect(html).toContain('.house-pin.off .house-marker { opacity: 0.3; }');
    expect(html).toContain('.house-pin.selected .house-name');
  });

  it('데이터 안의 </script>가 스크립트를 끊지 않는다', () => {
    const html = getHousingMapHtml([{ ...pins[0], name: '</script><b>' }], null);

    expect(html).not.toContain('</script><b>');
  });
});

describe('주택 지도 메시지', () => {
  it('우리 지도가 보낸 모집단위 id만 읽는다(앱은 문자열, 웹은 객체)', () => {
    const message = { source: 'oinkoink-housing-map', type: 'select-house', recruitUnitId: 'ru-4' };

    expect(parseHousingMapMessage(JSON.stringify(message))).toBe('ru-4');
    expect(parseHousingMapMessage(message)).toBe('ru-4');
    expect(parseHousingMapMessage({ ...message, source: 'oinkoink-complex-map' })).toBeNull();
    expect(parseHousingMapMessage({ ...message, recruitUnitId: '' })).toBeNull();
    expect(parseHousingMapMessage('not json')).toBeNull();
  });

  it('지도에 고른 주택을 넣는 스크립트와 메시지', () => {
    expect(getSelectHouseScript('ru-1')).toBe(
      'window.selectHouse && window.selectHouse("ru-1"); true;',
    );
    expect(getSelectHouseMessage('ru-1')).toEqual({
      source: 'oinkoink-housing-map',
      type: 'select-house',
      recruitUnitId: 'ru-1',
    });
  });
});
