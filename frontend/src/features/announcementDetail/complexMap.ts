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

// 마커 아이콘(Material Symbols 모양, 24×24, Apache 2.0). 흰색으로 칠해 색 원 안에 넣는다.
const ICON_PATHS: Record<string, string> = {
  HOME: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
  SW8: 'M12 2c-4.42 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h12v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-6H6V6h5v5zm5.5 6c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6h-5V6h5v5z',
  MT1: 'M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1.003 1.003 0 0 0 20 4H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z',
  HP8: 'M19 3H5c-1.1 0-1.99.9-1.99 2L3 19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-1 11h-4v4h-4v-4H6v-4h4V6h4v4h4v4z',
  SC4: 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z',
  PS3: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM8.5 8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm7 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM12 17.5c-2.33 0-4.31-1.46-5.11-3.5h10.22c-.8 2.04-2.78 3.5-5.11 3.5z',
};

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
 * 지도 HTML. 단지는 집 아이콘이 든 남색 이름표 핀, 생활시설은 종류 아이콘이 든 색 원, 반경은 옅은 원이다.
 * 단지와 시설이 다 보이게 범위를 맞춘다(시설이 없으면 반경 원). 단지가 멀리 떨어져 크게 축소되면 시설은 숨기고,
 * 확대하면 다시 보인다. `kakaoMapKey`가 있으면 카카오 지도, 없으면 OSM이다.
 * `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getComplexMapHtml(
  complexes: readonly LocatedComplex[],
  kakaoMapKey: string | null = null,
): string {
  const data = JSON.stringify(complexes).replace(/</g, '\\u003c');
  const placeColors = JSON.stringify(PLACE_COLORS);
  const iconPaths = JSON.stringify(ICON_PATHS);
  const script = `
  var complexes = ${data};
  var placeColors = ${placeColors};
  var iconPaths = ${iconPaths};
  // 이보다 멀리 보면 시설을 숨긴다. 카카오 레벨 6·OSM 줌 13 ≈ 한 화면에 구 하나 정도
  var FAR_KAKAO_LEVEL = 6;
  var FAR_OSM_ZOOM = 13;
  function icon(code, color) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', iconPaths[code] || '');
    path.setAttribute('fill', color);
    svg.appendChild(path);
    return svg;
  }
  function complexPin(c) {
    var pin = document.createElement('div');
    pin.className = 'complex-pin';
    var badge = document.createElement('span');
    badge.className = 'complex-icon';
    badge.appendChild(icon('HOME', '${colors.textAccent}'));
    var name = document.createElement('span');
    name.textContent = c.name;
    pin.appendChild(badge);
    pin.appendChild(name);
    return pin;
  }
  // 지도 범위에 넣을 점. 시설이 있으면 단지와 시설만(가까이 보이게), 없으면 반경 원의 네 모서리
  // (위도 1도 ≈ 111.32km)
  function boundsPoints(c) {
    if (c.places.length > 0) {
      return c.places.map(function (p) { return [p.latitude, p.longitude]; });
    }
    var r = c.radiusM || 0;
    var dLat = r / 111320;
    var dLng = r / (111320 * Math.cos(c.latitude * Math.PI / 180));
    return [[c.latitude - dLat, c.longitude - dLng], [c.latitude + dLat, c.longitude + dLng]];
  }
  // 시설은 종류 아이콘이 든 색 원. 누르거나(앱) 마우스를 올리면(웹) 이름·거리 말풍선이 보인다
  function placeDot(p) {
    var dot = document.createElement('div');
    dot.className = 'place-dot';
    dot.style.background = placeColors[p.code] || '${PLACE_COLOR_FALLBACK}';
    dot.appendChild(icon(p.code, '${colors.surface}'));
    var label = document.createElement('span');
    label.className = 'place-label';
    label.textContent = p.name + ' · ' + p.distanceM + 'm';
    dot.appendChild(label);
    dot.addEventListener('click', function (event) {
      event.stopPropagation();
      dot.classList.toggle('open');
    });
    return dot;
  }`;
  return kakaoMapKey ? getKakaoMapHtml(script, kakaoMapKey) : getOsmMapHtml(script);
}

const MAP_HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
  html, body, #map { margin: 0; height: 100%; background: ${colors.bgSubtle}; }
  body { font: 600 12px/18px -apple-system, 'Pretendard', 'Apple SD Gothic Neo', sans-serif; }
  /* Leaflet은 마커를 폭 0인 상자에 넣어서, 이름표 폭을 글자 길이로 고정한다 */
  .complex-pin { position: relative; display: flex; width: max-content; align-items: center; gap: 6px;
    transform: translate(-50%, calc(-100% - 9px)); padding: 3px 12px 3px 3px; border-radius: 999px;
    background: ${colors.textAccent}; color: ${colors.textInverse}; white-space: nowrap;
    border: 2px solid ${colors.surface}; box-shadow: 0 4px 12px rgba(25, 36, 77, 0.28); }
  .complex-pin::after { content: ''; position: absolute; left: 50%; bottom: -8px; transform: translateX(-50%);
    border: 7px solid transparent; border-bottom: 0; border-top-color: ${colors.textAccent}; }
  .complex-icon { display: flex; width: 22px; height: 22px; border-radius: 50%; background: ${colors.surface};
    align-items: center; justify-content: center; }
  .complex-icon svg { width: 15px; height: 15px; }
  .place-dot { position: relative; display: flex; width: 20px; height: 20px; border-radius: 50%;
    align-items: center; justify-content: center; border: 2px solid ${colors.surface}; box-sizing: border-box;
    transform: translate(-50%, -50%); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22); cursor: pointer; }
  .place-dot svg { width: 11px; height: 11px; }
  .place-label { display: none; position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%);
    width: max-content;
    padding: 3px 8px; border-radius: 8px; background: ${colors.surface}; color: ${colors.textPrimary};
    white-space: nowrap; box-shadow: 0 2px 8px rgba(15, 23, 41, 0.16); }
  .place-dot:hover .place-label, .place-dot.open .place-label { display: block; }
  /* 멀리 볼 때(단지 여러 곳이 멀리 떨어져 크게 축소됨)는 시설을 숨기고 단지 핀만 보인다 */
  body.far .place-dot { display: none; }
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
      boundsPoints(c).forEach(function (corner) {
        bounds.extend(new kakao.maps.LatLng(corner[0], corner[1]));
      });
      if (c.radiusM) {
        new kakao.maps.Circle({ map: map, center: position, radius: c.radiusM, strokeWeight: 1,
          strokeColor: '${colors.borderChoice}', strokeOpacity: 1, fillColor: '${colors.bgInfo}', fillOpacity: 0.4 });
      }
      c.places.forEach(function (p) {
        new kakao.maps.CustomOverlay({ map: map, position: new kakao.maps.LatLng(p.latitude, p.longitude),
          content: placeDot(p), xAnchor: 0, yAnchor: 0, clickable: true });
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
    function updateFar() {
      document.body.classList.toggle('far', map.getLevel() > FAR_KAKAO_LEVEL);
    }
    kakao.maps.event.addListener(map, 'zoom_changed', updateFar);
    fit();
    setTimeout(fit, 300);
    window.addEventListener('resize', fit);
    updateFar();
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
    boundsPoints(c).forEach(function (corner) {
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
  function updateFar() {
    document.body.classList.toggle('far', map.getZoom() < FAR_OSM_ZOOM);
  }
  map.on('zoomend', updateFar);
  fit();
  setTimeout(fit, 300);
  window.addEventListener('resize', fit);
  updateFar();
</script>
</body>
</html>`;
}
