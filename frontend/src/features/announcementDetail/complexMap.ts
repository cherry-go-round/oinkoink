// 주택 탭 단지 지도(ComplexMap)가 WebView·iframe에 띄우는 HTML. Leaflet으로 OSM 타일 위에 단지와
// 반경 1km 생활시설을 그린다. 데이터는 HTML 안에 넣고, 앱과 메시지를 주고받지 않는다(보기만 한다).
// 좌표가 없는 단지는 지도에서 빼고 목록에만 보인다.

import type { NoticeComplex } from './types';

/** Leaflet 버전을 고정해 unpkg에서 불러온다. 바꾸면 폰·웹에서 다시 확인한다. */
export const LEAFLET_BASE_URL = 'https://unpkg.com/leaflet@1.9.4/dist/';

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
 * 지도 HTML. 단지는 파란 핀, 생활시설은 작은 점, 반경은 옅은 원이다. 단지가 하나면 반경이 보이게 확대하고,
 * 여럿이면 모두 보이게 맞춘다. `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getComplexMapHtml(complexes: readonly LocatedComplex[]): string {
  const data = JSON.stringify(complexes).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="${LEAFLET_BASE_URL}leaflet.css">
<script src="${LEAFLET_BASE_URL}leaflet.js"></script>
<style>
  html, body, #map { margin: 0; height: 100%; background: #F7F8FA; }
  .leaflet-tooltip { font: 12px/1.4 sans-serif; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var complexes = ${data};
  var colors = { '지하철역': '#2F6FDB', '대형마트': '#D9822B', '병원': '#C23B3B', '학교': '#3B8F5A', '어린이집·유치원': '#8A5CC2' };
  var map = L.map('map', { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  var bounds = [];
  complexes.forEach(function (c) {
    L.marker([c.latitude, c.longitude]).addTo(map).bindTooltip(c.name);
    bounds.push([c.latitude, c.longitude]);
    if (c.radiusM) {
      L.circle([c.latitude, c.longitude], { radius: c.radiusM, color: '#8A94A6', weight: 1, fillOpacity: 0.05 }).addTo(map);
    }
    c.places.forEach(function (p) {
      L.circleMarker([p.latitude, p.longitude], { radius: 4, weight: 1, color: colors[p.label] || '#5C6370', fillOpacity: 0.8 })
        .bindTooltip(p.label + ' · ' + p.name + ' · ' + p.distanceM + 'm').addTo(map);
    });
  });
  if (bounds.length === 1) {
    map.setView(bounds[0], 15);
  } else if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [24, 24] });
  }
</script>
</body>
</html>`;
}
