// 주택 탭 지도 화면(-766)이 WebView·iframe에 띄우는 HTML. 주택 위치 핀만 그린다(출퇴근·생활시설·반경 없음).
// 카카오 지도 JavaScript 키가 있으면 카카오 지도, 없으면 Leaflet + OSM 타일이다(단지 지도 `complexMap.ts`와 같다).
// 핀 데이터는 HTML 안에 처음 한 번 넣는다. 지도 → 화면: 누른 핀의 모집단위 id. 화면 → 지도: 고른 id.
// 핀은 주택 상세 지도와 같은 남색 물방울이고, 고른 핀만 크게 + 이름표 + 그림자, 내 유형 모집이 없는 주택은 흐리게.

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';

import { ICON_MARKUP, KAKAO_MAP_SDK_URL, LEAFLET_BASE_URL, PIN_PATH } from './complexMap';
import type { HousingPin } from './housingTabList';

/** 지도와 화면이 주고받는 메시지의 출처 표시. 단지 지도 메시지와 구별한다. */
const HOUSING_MAP_MESSAGE_SOURCE = 'oinkoink-housing-map';

/** 흐린 핀 불투명도(Figma 주택 탭 확정 주석 ⑥): 고르지 않으면 30%, 고르면 45% */
const DIM_OPACITY = 0.3;
const DIM_SELECTED_OPACITY = 0.45;

/**
 * 지도가 보낸 메시지(앱은 JSON 문자열, 웹은 객체)에서 누른 핀의 모집단위 id. 우리 지도의 메시지가 아니면 null.
 */
export function parseHousingMapMessage(data: unknown): string | null {
  let message: unknown = data;
  if (typeof data === 'string') {
    try {
      message = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof message !== 'object' || message === null) {
    return null;
  }
  const { source, type, recruitUnitId } = message as Record<string, unknown>;
  if (source !== HOUSING_MAP_MESSAGE_SOURCE || type !== 'select-house') {
    return null;
  }
  return typeof recruitUnitId === 'string' && recruitUnitId !== '' ? recruitUnitId : null;
}

/** 앱 WebView에 넣는(`injectJavaScript`) 고르기 스크립트. 지도가 아직 안 떴으면 뜰 때 반영된다. */
export function getSelectHouseScript(recruitUnitId: string): string {
  return `window.selectHouse && window.selectHouse(${JSON.stringify(recruitUnitId)}); true;`;
}

/** 웹 iframe에 보내는(`postMessage`) 고르기 메시지. */
export function getSelectHouseMessage(recruitUnitId: string) {
  return { source: HOUSING_MAP_MESSAGE_SOURCE, type: 'select-house', recruitUnitId };
}

/**
 * 주택 지도 HTML. 처음에는 핀 전부가 보이게 맞추고, 그 뒤로는 고른 핀이 바뀌어도 지도를 움직이지 않는다.
 * 핀을 누르면 그 핀이 커지며 이름표가 나타나고(⑥), 화면에 그 모집단위 id를 보낸다.
 * `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getHousingMapHtml(
  pins: readonly HousingPin[],
  selectedRecruitUnitId: string | null,
  kakaoMapKey: string | null = null,
): string {
  const data = JSON.stringify(pins).replace(/</g, '\\u003c');
  const selected = JSON.stringify(selectedRecruitUnitId).replace(/</g, '\\u003c');
  const script = `
  var pins = ${data};
  var selectedId = ${selected};
  var MESSAGE_SOURCE = '${HOUSING_MAP_MESSAGE_SOURCE}';
  var elements = {};
  // 지도 종류별로 채운다: 고른 핀을 다른 핀 위로 올린다
  var raise = function () {};
  window.selectHouse = function (id) {
    selectedId = id;
    Object.keys(elements).forEach(function (key) {
      elements[key].classList.toggle('selected', key === id);
      raise(key, key === id);
    });
  };
  window.addEventListener('message', function (event) {
    var m = event.data;
    if (m && m.source === MESSAGE_SOURCE && m.type === 'select-house') {
      window.selectHouse(m.recruitUnitId);
    }
  });
  function notifyHouse(id) {
    var message = { source: MESSAGE_SOURCE, type: 'select-house', recruitUnitId: id };
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    } else if (window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }
  // 위 이름표(고른 핀만) + 남색 물방울(흰 집). 물방울 끝이 주택 좌표에 온다
  function housePin(p) {
    var pin = document.createElement('div');
    pin.className = 'house-pin' + (p.isOffered ? '' : ' off') + (p.recruitUnitId === selectedId ? ' selected' : '');
    var name = document.createElement('span');
    name.className = 'house-name';
    name.textContent = p.name;
    var marker = document.createElement('div');
    marker.className = 'house-marker';
    marker.innerHTML = '<svg class="house-shape" viewBox="0 0 36 46"><path d="${PIN_PATH}"/></svg>'
      + '<svg class="house-icon" viewBox="0 0 24 24" fill="none" stroke="${colors.textInverse}" stroke-width="2"'
      + ' stroke-linecap="round" stroke-linejoin="round">${ICON_MARKUP.HOME}</svg>';
    pin.appendChild(name);
    pin.appendChild(marker);
    pin.addEventListener('click', function (event) {
      event.stopPropagation();
      if (p.recruitUnitId !== selectedId) {
        window.selectHouse(p.recruitUnitId);
        notifyHouse(p.recruitUnitId);
      }
    });
    elements[p.recruitUnitId] = pin;
    return pin;
  }`;
  return kakaoMapKey ? getKakaoHousingHtml(script, kakaoMapKey) : getOsmHousingHtml(script);
}

const SMALL = sizes.housingPinSmall;
const LARGE = sizes.housingPinLarge;

// 지도 안 링크(출처 표시·카카오 로고)는 새 창으로 연다. 지도 칸이 그 사이트로 바뀌지 않게 한다(-553)
const HOUSING_MAP_HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<base target="_blank">
<style>
  html, body, #map { margin: 0; height: 100%; background: ${colors.bgSubtle}; }
  body { font: 700 12px/18px -apple-system, 'Pretendard', 'Apple SD Gothic Neo', sans-serif; }
  /* 핀 끝(물방울 아래 가운데)이 좌표에 오게 왼쪽 반, 위로 전체 높이만큼 올린다 */
  .house-pin { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px;
    width: max-content; transform: translate(-50%, -100%); cursor: pointer; }
  .house-name { box-sizing: border-box; height: 28px; padding: 4px 10px; border-radius: 999px;
    border: 1px solid ${colors.border}; background: ${colors.surface}; color: ${colors.textPrimary};
    white-space: nowrap; box-shadow: 0 2px 6px rgba(25, 36, 77, 0.12);
    display: none; opacity: 0; }
  /* 물방울 크기 바뀜 200ms 약한 스프링(⑥) */
  .house-marker { position: relative; width: ${SMALL}px; height: ${Math.round((SMALL * 46) / 36)}px;
    transition: width 0.2s cubic-bezier(0.34, 1.4, 0.64, 1), height 0.2s cubic-bezier(0.34, 1.4, 0.64, 1); }
  .house-shape { display: block; width: 100%; height: 100%; fill: ${colors.textAccent}; }
  .house-icon { position: absolute; left: 25%; top: 19%; width: 50%; height: 39%; }
  .house-pin.off .house-marker { opacity: ${DIM_OPACITY}; }
  .house-pin.selected .house-marker { width: ${LARGE}px; height: ${Math.round((LARGE * 46) / 36)}px;
    filter: drop-shadow(0 3px 3px rgba(25, 36, 77, 0.28)); }
  .house-pin.off.selected .house-marker { opacity: ${DIM_SELECTED_OPACITY}; }
  /* 이름표는 고른 핀에만, 150ms 페이드인 */
  .house-pin.selected .house-name { display: block; animation: name-in 0.15s ease-out forwards; }
  @keyframes name-in { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .house-marker { transition: none; }
    .house-pin.selected .house-name { animation: none; opacity: 1; }
  }
</style>`;

function getKakaoHousingHtml(script: string, kakaoMapKey: string): string {
  const sdkUrl = `${KAKAO_MAP_SDK_URL}?appkey=${encodeURIComponent(kakaoMapKey)}&autoload=false`;
  return `<!doctype html>
<html lang="ko">
<head>
${HOUSING_MAP_HEAD}
<script src="${sdkUrl}"></script>
</head>
<body>
<div id="map"></div>
<script>${script}
  kakao.maps.load(function () {
    var map = new kakao.maps.Map(document.getElementById('map'), { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 });
    var overlays = {};
    pins.forEach(function (p) {
      overlays[p.recruitUnitId] = new kakao.maps.CustomOverlay({ map: map,
        position: new kakao.maps.LatLng(p.latitude, p.longitude), content: housePin(p),
        xAnchor: 0, yAnchor: 0, zIndex: p.recruitUnitId === selectedId ? 3 : 1, clickable: true });
    });
    raise = function (id, on) { overlays[id].setZIndex(on ? 3 : 1); };
    // 탭이 숨겨진 채 그려지면 지도 크기가 0이라, 크기가 정해진 뒤(창 크기 변경 포함) 다시 맞춘다
    function fit() {
      map.relayout();
      if (pins.length === 1) {
        // 핀이 하나면 너무 확대되지 않게 동네가 보이는 높이(레벨 4)로 둔다
        map.setLevel(4);
        map.setCenter(new kakao.maps.LatLng(pins[0].latitude, pins[0].longitude));
      } else if (pins.length > 1) {
        var bounds = new kakao.maps.LatLngBounds();
        pins.forEach(function (p) { bounds.extend(new kakao.maps.LatLng(p.latitude, p.longitude)); });
        map.setBounds(bounds, 72, 32, 24, 32);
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

function getOsmHousingHtml(script: string): string {
  return `<!doctype html>
<html lang="ko">
<head>
${HOUSING_MAP_HEAD}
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
  var markers = {};
  pins.forEach(function (p) {
    markers[p.recruitUnitId] = L.marker([p.latitude, p.longitude], {
      icon: L.divIcon({ html: housePin(p), className: '', iconSize: [0, 0] }),
      zIndexOffset: p.recruitUnitId === selectedId ? 1000 : 0
    }).addTo(map);
  });
  raise = function (id, on) { markers[id].setZIndexOffset(on ? 1000 : 0); };
  function fit() {
    map.invalidateSize();
    if (pins.length > 0) {
      map.fitBounds(pins.map(function (p) { return [p.latitude, p.longitude]; }),
        { paddingTopLeft: [32, 72], paddingBottomRight: [32, 24], maxZoom: 16 });
    }
  }
  fit();
  setTimeout(fit, 300);
  window.addEventListener('resize', fit);
</script>
</body>
</html>`;
}
