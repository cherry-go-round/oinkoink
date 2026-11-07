// 주택 탭 단지 지도(ComplexMap)가 WebView·iframe에 띄우는 HTML. 단지와 반경 1km 생활시설을 그린다.
// 카카오 지도 JavaScript 키가 있으면 카카오 지도, 없으면 Leaflet + OSM 타일이다(로컬·목 데이터 확인용).
// 데이터는 HTML 안에 넣고, 앱과 메시지를 주고받지 않는다(보기만 한다). 좌표가 없는 단지는 지도에서 빼고
// 목록에만 보인다.

import type { NoticeComplex } from './types';

/** Leaflet 버전을 고정해 unpkg에서 불러온다. 바꾸면 폰·웹에서 다시 확인한다. */
export const LEAFLET_BASE_URL = 'https://unpkg.com/leaflet@1.9.4/dist/';

/** 카카오 지도 Web SDK. 키에 등록한 웹 도메인에서만 열린다(앱 WebView는 기준 주소 https://oinkoink.kr). */
export const KAKAO_MAP_SDK_URL = 'https://dapi.kakao.com/v2/maps/sdk.js';

/** 생활시설 종류별 점 색. 화면 표의 이름과 같다. */
const PLACE_COLORS: Record<string, string> = {
  지하철역: '#2F6FDB',
  대형마트: '#D9822B',
  병원: '#C23B3B',
  학교: '#3B8F5A',
  '어린이집·유치원': '#8A5CC2',
};

/** 지도에 그릴 수 있는(좌표가 있는) 단지. */
export interface LocatedComplex {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number | null;
  places: { label: string; name: string; distanceM: number; latitude: number; longitude: number }[];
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
          category.places.map((place) => ({ label: category.label, ...place })),
        ),
      },
    ];
  });
}

/**
 * 지도 HTML. 단지는 핀과 이름표, 생활시설은 작은 점, 반경은 옅은 원이다. 단지가 하나면 반경이 보이게 확대하고,
 * 여럿이면 모두 보이게 맞춘다. `kakaoMapKey`가 있으면 카카오 지도, 없으면 OSM이다.
 * `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getComplexMapHtml(
  complexes: readonly LocatedComplex[],
  kakaoMapKey: string | null = null,
): string {
  const data = JSON.stringify(complexes).replace(/</g, '\\u003c');
  const colors = JSON.stringify(PLACE_COLORS);
  return kakaoMapKey ? getKakaoMapHtml(data, colors, kakaoMapKey) : getOsmMapHtml(data, colors);
}

const MAP_HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
  html, body, #map { margin: 0; height: 100%; background: #F7F8FA; }
  .complex-label { padding: 2px 6px; border-radius: 6px; background: #19244D; color: #FFFFFF;
    font: 12px/1.4 sans-serif; white-space: nowrap; transform: translateY(-46px); }
  .place-dot { width: 8px; height: 8px; border-radius: 50%; border: 1px solid #FFFFFF; }
</style>`;

function getKakaoMapHtml(data: string, colors: string, kakaoMapKey: string): string {
  const sdkUrl = `${KAKAO_MAP_SDK_URL}?appkey=${encodeURIComponent(kakaoMapKey)}&autoload=false`;
  return `<!doctype html>
<html lang="ko">
<head>
${MAP_HEAD}
<script src="${sdkUrl}"></script>
</head>
<body>
<div id="map"></div>
<script>
  var complexes = ${data};
  var colors = ${colors};
  kakao.maps.load(function () {
    var map = new kakao.maps.Map(document.getElementById('map'), { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 });
    var bounds = new kakao.maps.LatLngBounds();
    complexes.forEach(function (c) {
      var position = new kakao.maps.LatLng(c.latitude, c.longitude);
      new kakao.maps.Marker({ map: map, position: position, title: c.name });
      var label = document.createElement('div');
      label.className = 'complex-label';
      label.textContent = c.name;
      new kakao.maps.CustomOverlay({ map: map, position: position, content: label, yAnchor: 0 });
      bounds.extend(position);
      if (c.radiusM) {
        new kakao.maps.Circle({ map: map, center: position, radius: c.radiusM, strokeWeight: 1,
          strokeColor: '#8A94A6', strokeOpacity: 0.8, fillColor: '#8A94A6', fillOpacity: 0.05 });
      }
      c.places.forEach(function (p) {
        var dot = document.createElement('div');
        dot.className = 'place-dot';
        dot.style.background = colors[p.label] || '#5C6370';
        dot.title = p.label + ' · ' + p.name + ' · ' + p.distanceM + 'm';
        new kakao.maps.CustomOverlay({ map: map, position: new kakao.maps.LatLng(p.latitude, p.longitude), content: dot });
      });
    });
    // 탭이 숨겨진 채 그려지면 지도 크기가 0이라, 크기가 정해진 뒤(창 크기 변경 포함) 다시 맞춘다
    function fit() {
      map.relayout();
      if (complexes.length === 1) {
        map.setCenter(new kakao.maps.LatLng(complexes[0].latitude, complexes[0].longitude));
        map.setLevel(5);
      } else if (complexes.length > 1) {
        map.setBounds(bounds, 24, 24, 24, 24);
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

function getOsmMapHtml(data: string, colors: string): string {
  return `<!doctype html>
<html lang="ko">
<head>
${MAP_HEAD}
<link rel="stylesheet" href="${LEAFLET_BASE_URL}leaflet.css">
<script src="${LEAFLET_BASE_URL}leaflet.js"></script>
</head>
<body>
<div id="map"></div>
<script>
  var complexes = ${data};
  var colors = ${colors};
  var map = L.map('map', { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  var bounds = [];
  complexes.forEach(function (c) {
    L.marker([c.latitude, c.longitude]).addTo(map).bindTooltip(c.name, { permanent: true, direction: 'top', offset: [-15, -12] });
    bounds.push([c.latitude, c.longitude]);
    if (c.radiusM) {
      L.circle([c.latitude, c.longitude], { radius: c.radiusM, color: '#8A94A6', weight: 1, fillOpacity: 0.05 }).addTo(map);
    }
    c.places.forEach(function (p) {
      L.circleMarker([p.latitude, p.longitude], { radius: 4, weight: 1, color: colors[p.label] || '#5C6370', fillOpacity: 0.8 })
        .bindTooltip(p.label + ' · ' + p.name + ' · ' + p.distanceM + 'm').addTo(map);
    });
  });
  function fit() {
    map.invalidateSize();
    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [24, 24] });
    }
  }
  fit();
  setTimeout(fit, 300);
  window.addEventListener('resize', fit);
</script>
</body>
</html>`;
}
