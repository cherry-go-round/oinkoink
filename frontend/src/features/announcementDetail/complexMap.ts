// 주택 탭·주택 상세의 단지 지도(ComplexMap)가 WebView·iframe에 띄우는 HTML과, 단지 목록을 다루는 함수.
// 카카오 지도 JavaScript 키가 있으면 카카오 지도, 없으면 Leaflet + OSM 타일이다(로컬·목 데이터 확인용).
// 데이터는 HTML 안에 넣고, 앱과 메시지를 주고받지 않는다(보기만 한다). 좌표가 없는 단지는 지도에서 빼고
// 목록에만 보인다. 마커는 두 지도 모두 같은 HTML(남색 이름표 단지 핀, 종류별 색 점)이다.

import { colors } from '@/theme/colors';

import type { NoticeComplex } from './types';

/** Leaflet 버전을 고정해 unpkg에서 불러온다. 바꾸면 폰·웹에서 다시 확인한다. */
export const LEAFLET_BASE_URL = 'https://unpkg.com/leaflet@1.9.4/dist/';

/** 카카오 지도 Web SDK. 키에 등록한 웹 도메인에서만 열린다(앱 WebView는 기준 주소 https://oinkoink.kr). */
export const KAKAO_MAP_SDK_URL = 'https://dapi.kakao.com/v2/maps/sdk.js';

/** 생활시설 종류(카카오 카테고리 코드)별 색. 지도 점과 시설 표의 점이 같은 색이다. */
export const PLACE_COLORS: Record<string, string> = {
  SW8: '#2F6FDB', // 지하철역
  MT1: '#D9822B', // 대형마트
  HP8: colors.statusError, // 병원
  SC4: colors.statusSuccess, // 학교
  PS3: '#8A5CC2', // 어린이집·유치원
};

const PLACE_COLOR_FALLBACK = colors.textSecondary;

export function getPlaceColor(code: string): string {
  return PLACE_COLORS[code] ?? PLACE_COLOR_FALLBACK;
}

/** 지도에 그릴 수 있는(좌표가 있는) 단지. */
export interface LocatedComplex {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number | null;
  places: {
    code: string;
    label: string;
    name: string;
    distanceM: number;
    latitude: number;
    longitude: number;
  }[];
}

/** 좌표가 있는 단지만 지도용 모양으로 바꾼다. 이름이 없으면 주소를 쓴다. */
export function listLocatedComplexes(complexes: readonly NoticeComplex[]): LocatedComplex[] {
  return complexes.flatMap((complex) => {
    if (complex.latitude == null || complex.longitude == null) {
      return [];
    }
    const categories = complex.nearby?.categories ?? [];
    return [
      {
        name: complex.name ?? complex.address ?? '단지',
        latitude: complex.latitude,
        longitude: complex.longitude,
        radiusM: complex.nearby?.radiusM ?? null,
        places: categories.flatMap((category) =>
          category.places.map((place) => ({
            code: category.code,
            label: category.label,
            ...place,
          })),
        ),
      },
    ];
  });
}

// 단지 이름 맞추기에서 지우는 말. 기관 단지명(「구리갈매(09,보금4) S1」)과 모집단위 이름(「구리갈매역세권 A-1블록」)은
// 상품·블록 표기가 달라 지명 부분만 남겨 비교한다.
const NAME_NOISE_WORDS = [
  '통합공공임대',
  '공공임대',
  '국민임대',
  '영구임대',
  '행복주택',
  '아파트',
  '역세권',
  '블록',
  '단지',
];

function getNameCore(name: string): string {
  let core = name.replace(/\([^)]*\)/g, '').replace(/[^가-힣]/g, '');
  for (const word of NAME_NOISE_WORDS) {
    core = core.replaceAll(word, '');
  }
  return core;
}

/**
 * 모집단위(A15)에 맞는 기관 단지(A28) 하나. 이름의 지명 부분이 서로 포함되는 단지가 딱 하나면 그 단지, 하나도
 * 맞지 않는데 공고의 단지가 하나뿐이면 그 단지다. 여럿이 맞거나 고를 수 없으면 null(잘못된 위치를 보여 주지 않는다).
 */
export function findComplexForUnit(
  complexes: readonly NoticeComplex[],
  unitName: string,
): NoticeComplex | null {
  const unitCore = getNameCore(unitName);
  const matched =
    unitCore.length < 2
      ? []
      : complexes.filter((complex) => {
          const core = getNameCore(complex.name ?? '');
          return core.length >= 2 && (core.includes(unitCore) || unitCore.includes(core));
        });
  if (matched.length === 1) {
    return matched[0];
  }
  return matched.length === 0 && complexes.length === 1 ? complexes[0] : null;
}

/**
 * 지도 HTML. 단지는 남색 이름표 핀, 생활시설은 종류별 색 점, 반경은 옅은 원이다. 모든 단지의 반경 원이 다
 * 보이게 범위를 맞춘다. `kakaoMapKey`가 있으면 카카오 지도, 없으면 OSM이다.
 * `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getComplexMapHtml(
  complexes: readonly LocatedComplex[],
  kakaoMapKey: string | null = null,
): string {
  const data = JSON.stringify(complexes).replace(/</g, '\\u003c');
  const placeColors = JSON.stringify(PLACE_COLORS);
  const script = `
  var complexes = ${data};
  var placeColors = ${placeColors};
  function complexPin(c) {
    var pin = document.createElement('div');
    pin.className = 'complex-pin';
    pin.textContent = c.name;
    return pin;
  }
  // 반경 원이 다 보이게 범위에 넣을 네 모서리(위도 1도 ≈ 111.32km)
  function radiusCorners(c) {
    var r = c.radiusM || 0;
    var dLat = r / 111320;
    var dLng = r / (111320 * Math.cos(c.latitude * Math.PI / 180));
    return [[c.latitude - dLat, c.longitude - dLng], [c.latitude + dLat, c.longitude + dLng]];
  }
  function placeDot(p) {
    var dot = document.createElement('div');
    dot.className = 'place-dot';
    dot.style.background = placeColors[p.code] || '${PLACE_COLOR_FALLBACK}';
    dot.title = p.label + ' · ' + p.name + ' · ' + p.distanceM + 'm';
    return dot;
  }`;
  return kakaoMapKey ? getKakaoMapHtml(script, kakaoMapKey) : getOsmMapHtml(script);
}

const MAP_HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
  html, body, #map { margin: 0; height: 100%; background: ${colors.bgSubtle}; }
  .complex-pin { position: relative; transform: translate(-50%, calc(-100% - 8px)); padding: 4px 10px;
    border-radius: 999px; background: ${colors.textAccent}; color: ${colors.textInverse};
    font: 600 12px/18px -apple-system, 'Pretendard', 'Apple SD Gothic Neo', sans-serif; white-space: nowrap;
    box-shadow: 0 2px 6px rgba(25, 36, 77, 0.24); }
  .complex-pin::after { content: ''; position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%);
    border: 6px solid transparent; border-bottom: 0; border-top-color: ${colors.textAccent}; }
  .place-dot { width: 10px; height: 10px; border-radius: 50%; border: 2px solid ${colors.surface};
    box-sizing: border-box; transform: translate(-50%, -50%); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24); }
</style>`;

function getKakaoMapHtml(script: string, kakaoMapKey: string): string {
  const sdkUrl = `${KAKAO_MAP_SDK_URL}?appkey=${encodeURIComponent(kakaoMapKey)}&autoload=false`;
  return `<!doctype html>
<html lang="ko">
<head>
${MAP_HEAD}
<script src="${sdkUrl}"></script>
</head>
<body>
<div id="map"></div>
<script>${script}
  kakao.maps.load(function () {
    var map = new kakao.maps.Map(document.getElementById('map'), { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 });
    var bounds = new kakao.maps.LatLngBounds();
    complexes.forEach(function (c) {
      var position = new kakao.maps.LatLng(c.latitude, c.longitude);
      bounds.extend(position);
      radiusCorners(c).forEach(function (corner) {
        bounds.extend(new kakao.maps.LatLng(corner[0], corner[1]));
      });
      if (c.radiusM) {
        new kakao.maps.Circle({ map: map, center: position, radius: c.radiusM, strokeWeight: 1,
          strokeColor: '${colors.borderChoice}', strokeOpacity: 1, fillColor: '${colors.bgInfo}', fillOpacity: 0.4 });
      }
      c.places.forEach(function (p) {
        new kakao.maps.CustomOverlay({ map: map, position: new kakao.maps.LatLng(p.latitude, p.longitude),
          content: placeDot(p), xAnchor: 0, yAnchor: 0 });
      });
      new kakao.maps.CustomOverlay({ map: map, position: position, content: complexPin(c), xAnchor: 0, yAnchor: 0, zIndex: 1 });
    });
    // 탭이 숨겨진 채 그려지면 지도 크기가 0이라, 크기가 정해진 뒤(창 크기 변경 포함) 다시 맞춘다
    function fit() {
      map.relayout();
      if (complexes.length > 0) {
        map.setBounds(bounds, 32, 16, 16, 16);
      }
    }
    fit();
    setTimeout(fit, 300);
    window.addEventListener('resize', fit);
  });
</script>
</body>
</html>`;
}

function getOsmMapHtml(script: string): string {
  return `<!doctype html>
<html lang="ko">
<head>
${MAP_HEAD}
<link rel="stylesheet" href="${LEAFLET_BASE_URL}leaflet.css">
<script src="${LEAFLET_BASE_URL}leaflet.js"></script>
</head>
<body>
<div id="map"></div>
<script>${script}
  var map = L.map('map', { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  function htmlIcon(element) {
    return L.divIcon({ html: element, className: '', iconSize: [0, 0] });
  }
  var bounds = [];
  complexes.forEach(function (c) {
    bounds.push([c.latitude, c.longitude]);
    radiusCorners(c).forEach(function (corner) {
      bounds.push(corner);
    });
    if (c.radiusM) {
      L.circle([c.latitude, c.longitude], { radius: c.radiusM, color: '${colors.borderChoice}', weight: 1,
        fillColor: '${colors.bgInfo}', fillOpacity: 0.4 }).addTo(map);
    }
    c.places.forEach(function (p) {
      L.marker([p.latitude, p.longitude], { icon: htmlIcon(placeDot(p)) }).addTo(map);
    });
    L.marker([c.latitude, c.longitude], { icon: htmlIcon(complexPin(c)), zIndexOffset: 1000 }).addTo(map);
  });
  function fit() {
    map.invalidateSize();
    if (bounds.length > 0) {
      map.fitBounds(bounds, { paddingTopLeft: [16, 32], paddingBottomRight: [16, 16] });
    }
  }
  fit();
  setTimeout(fit, 300);
  window.addEventListener('resize', fit);
</script>
</body>
</html>`;
}
