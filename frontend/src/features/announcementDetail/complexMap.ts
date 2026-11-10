// 주택 탭·주택 상세의 단지 지도(ComplexMap)가 WebView·iframe에 띄우는 HTML과, 단지 목록을 다루는 함수.
// 카카오 지도 JavaScript 키가 있으면 카카오 지도, 없으면 Leaflet + OSM 타일이다(로컬·목 데이터 확인용).
// 데이터는 HTML 안에 처음 한 번 넣는다. 고른 단지·시설 종류는 메시지로 주고받아 점만 다시 그린다(-520).
// 지도 → 화면: 단지 핀을 누르면 그 단지 순번. 화면 → 지도: `getSelectPlacesScript`(앱)·`postMessage`(웹).
// 좌표가 없는 단지는 지도에서 빠진다. 마커는 두 지도 모두 같은 HTML(이름표 단지 핀, 종류별 색 점)이다.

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
  CS2: '#13A89E', // 편의점
  CE7: '#8D6E63', // 카페
  PM9: '#D94C8A', // 약국
  BK9: '#B08900', // 은행
  PO3: '#546E7A', // 공공기관
  BUS: '#5C940D', // 버스 정류장(-522)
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
  CS2: 'M19 7V4H5v3H2v13h8v-4h4v4h8V7h-3zm-8 3H9v1h2v1H8V9h2V8H8V7h3v3zm5 2h-1v-2h-2V7h1v2h1V7h1v5z',
  BUS: 'M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z',
  CE7: 'M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.89 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z',
  PM9: 'M21 5h-2.64l1.14-3.14L17.15 1l-1.46 4H3v2l2 6-2 6v2h18v-2l-2-6 2-6V5zm-5 9h-3v3h-2v-3H8v-2h3V9h2v3h3v2z',
  BK9: 'M4 10h3v7H4zm6.5 0h3v7h-3zM2 19h20v3H2zm15-9h3v7h-3zm-5-9L2 6v2h20V6z',
  PO3: 'M15 11V5l-3-3-3 3v2H3v14h18V11h-6zm-8 8H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm6 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm6 12h-2v-2h2v2zm0-4h-2v-2h2v2z',
};

export function getPlaceColor(code: string): string {
  return PLACE_COLORS[code] ?? PLACE_COLOR_FALLBACK;
}

/** 지도에 그릴 수 있는(좌표가 있는) 단지. */
export interface LocatedComplex {
  /** A28 단지 목록에서의 순번. 핀을 누르면 이 값을 화면에 보낸다 */
  index: number;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number | null;
  /** 단지 반경과 다른 종류의 반경(m). 버스 정류장 500 (-522) */
  categoryRadiusM: Record<string, number>;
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
  return complexes.flatMap((complex, index) => {
    if (complex.latitude == null || complex.longitude == null) {
      return [];
    }
    const categories = complex.nearby?.categories ?? [];
    return [
      {
        index,
        name: complex.name ?? complex.address ?? '단지',
        latitude: complex.latitude,
        longitude: complex.longitude,
        radiusM: complex.nearby?.radiusM ?? null,
        categoryRadiusM: Object.fromEntries(
          categories.flatMap((category) =>
            category.radiusM != null ? [[category.code, category.radiusM]] : [],
          ),
        ),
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

/** 단지 이름의 지명 부분. 평면도 단지 맞추기(-628)도 같은 규칙을 쓴다. */
export function getNameCore(name: string): string {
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

/** 지도와 화면이 주고받는 메시지의 출처 표시. 다른 iframe·확장 프로그램의 메시지와 구별한다. */
export const COMPLEX_MAP_MESSAGE_SOURCE = 'oinkoink-complex-map';

/** 지도에 그릴 단지와 시설 종류. `complexIndex`는 `LocatedComplex.index`(A28 목록 순번)다. */
export interface ComplexMapSelection {
  complexIndex: number;
  categoryCode: string;
}

/** 처음 고르는 칩. 주변 시설이 없으면 칩이 없어 아무 값이나 괜찮다. */
const DEFAULT_CATEGORY_CODE = 'SW8';

/**
 * 처음 고를 단지와 종류. 단지는 좌표가 있는 첫 단지(없으면 첫 단지), 종류는 그 단지의 첫 종류(지하철역)다.
 */
export function getInitialSelection(complexes: readonly NoticeComplex[]): ComplexMapSelection {
  const located = complexes.findIndex((c) => c.latitude != null && c.longitude != null);
  const complexIndex = Math.max(located, 0);
  return {
    complexIndex,
    categoryCode: complexes[complexIndex]?.nearby?.categories[0]?.code ?? DEFAULT_CATEGORY_CODE,
  };
}

/** 단지를 바꿨을 때 고른 종류가 그 단지에 없으면 첫 종류로 바꾼다. */
export function keepCategoryCode(complex: NoticeComplex | undefined, categoryCode: string): string {
  const categories = complex?.nearby?.categories ?? [];
  return categories.some((c) => c.code === categoryCode)
    ? categoryCode
    : (categories[0]?.code ?? categoryCode);
}

/**
 * 지도가 보낸 메시지(앱은 JSON 문자열, 웹은 객체)에서 누른 단지 순번. 우리 지도의 메시지가 아니면 null.
 */
export function parseComplexMapMessage(data: unknown): number | null {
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
  const { source, type, index } = message as Record<string, unknown>;
  if (source !== COMPLEX_MAP_MESSAGE_SOURCE || type !== 'select-complex') {
    return null;
  }
  return typeof index === 'number' && Number.isInteger(index) && index >= 0 ? index : null;
}

/** 앱 WebView에 넣는(`injectJavaScript`) 고르기 스크립트. 지도가 아직 안 떴으면 지도가 뜰 때 반영된다. */
export function getSelectPlacesScript(selection: ComplexMapSelection): string {
  const args = `${selection.complexIndex}, ${JSON.stringify(selection.categoryCode)}`;
  return `window.selectPlaces && window.selectPlaces(${args}); true;`;
}

/** 웹 iframe에 보내는(`postMessage`) 고르기 메시지. */
export function getSelectPlacesMessage(selection: ComplexMapSelection) {
  return { source: COMPLEX_MAP_MESSAGE_SOURCE, type: 'select-places', ...selection };
}

/**
 * 앱 지도 칸(WebView) 안에서 열어도 되는 주소인지. 처음 그린 지도 HTML(기준 주소)과 빈 문서뿐이고,
 * 나머지는 외부 브라우저로 연다(-553).
 */
export function isMapFrameUrl(url: string, baseUrl: string): boolean {
  return url === baseUrl || url.startsWith('about:') || url.startsWith('data:');
}

/**
 * 지도 HTML. 단지는 집 아이콘이 든 이름표 핀(고른 단지는 남색, 나머지는 흰색), 시설은 종류 아이콘이 든 색 원,
 * 반경은 고른 단지의 옅은 원이다. 시설은 고른 단지의 고른 종류만 그린다.
 * 처음에는 단지 핀 전부와 고른 단지의 반경이 보이게 맞춘다. 핀이나 종류 칩으로 고른 값이 바뀌면 고른 단지의
 * 반경(종류별 반경)에 다시 맞춘다. 시설 이름은 마우스를 올리거나 손가락을 대고 있는 동안만 단지 핀 위에 보인다.
 * 단지가 멀리 떨어져 크게 축소되면 시설은 숨긴다.
 * `kakaoMapKey`가 있으면 카카오 지도, 없으면 OSM이다.
 * `</script>`가 데이터에 섞여도 스크립트가 끊기지 않게 `<`를 바꿔 넣는다.
 */
export function getComplexMapHtml(
  complexes: readonly LocatedComplex[],
  selection: ComplexMapSelection,
  kakaoMapKey: string | null = null,
): string {
  const data = JSON.stringify(complexes).replace(/</g, '\\u003c');
  const initial = JSON.stringify(selection).replace(/</g, '\\u003c');
  const placeColors = JSON.stringify(PLACE_COLORS);
  const iconPaths = JSON.stringify(ICON_PATHS);
  const script = `
  var complexes = ${data};
  var state = ${initial};
  var placeColors = ${placeColors};
  var iconPaths = ${iconPaths};
  var MESSAGE_SOURCE = '${COMPLEX_MAP_MESSAGE_SOURCE}';
  // 이보다 멀리 보면 시설을 숨긴다. 카카오 레벨 7·OSM 줌 12 ≈ 반경 1km 원이 겨우 들어오는 정도.
  // 단지 하나의 반경에 맞추면 보이고, 멀리 떨어진 단지 여럿을 한 화면에 보면 숨는다
  var FAR_KAKAO_LEVEL = 7;
  var FAR_OSM_ZOOM = 12;
  var pins = {};
  // 지도가 뜨면 지도 종류별로 채운다. (단지가 바뀌었는지) → 점·반경 다시 그리기
  var redraw = function () {};
  // 단지나 종류가 바뀌면 고른 단지의 반경에 다시 맞춘다(같은 값이 다시 오면 그대로 둔다)
  window.selectPlaces = function (complexIndex, categoryCode) {
    var changed = complexIndex !== state.complexIndex || categoryCode !== state.categoryCode;
    state = { complexIndex: complexIndex, categoryCode: categoryCode };
    highlightPins();
    redraw(changed);
  };
  window.addEventListener('message', function (event) {
    var m = event.data;
    if (m && m.source === MESSAGE_SOURCE && m.type === 'select-places') {
      window.selectPlaces(m.complexIndex, m.categoryCode);
    }
  });
  function notifyComplex(index) {
    var message = { source: MESSAGE_SOURCE, type: 'select-complex', index: index };
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    } else if (window.parent !== window) {
      window.parent.postMessage(message, '*');
    }
  }
  function selectedComplex() {
    for (var i = 0; i < complexes.length; i += 1) {
      if (complexes[i].index === state.complexIndex) {
        return complexes[i];
      }
    }
    return null;
  }
  function selectedPlaces() {
    var c = selectedComplex();
    return c ? c.places.filter(function (p) { return p.code === state.categoryCode; }) : [];
  }
  // 반경 원의 네 모서리(위도 1도 ≈ 111.32km). 반경이 없으면 단지 점만
  // 고른 종류의 반경. 종류에 따로 없으면 단지 반경(버스 정류장은 500m)
  function selectedRadius(c) {
    return c.categoryRadiusM[state.categoryCode] || c.radiusM || 0;
  }
  function radiusCorners(c) {
    var r = selectedRadius(c);
    var dLat = r / 111320;
    var dLng = r / (111320 * Math.cos(c.latitude * Math.PI / 180));
    return [[c.latitude - dLat, c.longitude - dLng], [c.latitude + dLat, c.longitude + dLng]];
  }
  // 처음 범위: 단지 핀 전부 + 고른 단지의 반경
  function initialBoundsPoints() {
    var points = complexes.map(function (c) { return [c.latitude, c.longitude]; });
    var c = selectedComplex();
    return c ? points.concat(radiusCorners(c)) : points;
  }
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
    pin.addEventListener('click', function (event) {
      event.stopPropagation();
      if (c.index !== state.complexIndex) {
        window.selectPlaces(c.index, state.categoryCode);
        notifyComplex(c.index);
      }
    });
    pins[c.index] = pin;
    return pin;
  }
  function highlightPins() {
    Object.keys(pins).forEach(function (key) {
      pins[key].classList.toggle('dim', Number(key) !== state.complexIndex);
    });
  }
  // 놓친 leave(지도 밖으로 빠르게 나감, 지도 끌기)가 있어도 이름이 남지 않게 한꺼번에 숨긴다
  function hideAllLabels() {
    var open = document.querySelectorAll('.place-dot.open');
    for (var i = 0; i < open.length; i += 1) {
      open[i].show(false);
    }
  }
  document.documentElement.addEventListener('mouseleave', hideAllLabels);
  document.addEventListener('pointerup', function (event) {
    if (event.pointerType !== 'mouse') {
      hideAllLabels();
    }
  });
  // 시설은 종류 아이콘이 든 색 원. 마우스를 올리거나(웹) 손가락을 대고 있는 동안(앱)만 이름·거리 말풍선이
  // 보이고, 그동안은 단지 핀보다 위로 올린다(dot.raise는 지도 종류별로 붙인다)
  function placeDot(p) {
    var dot = document.createElement('div');
    dot.className = 'place-dot';
    dot.style.background = placeColors[p.code] || '${PLACE_COLOR_FALLBACK}';
    dot.appendChild(icon(p.code, '${colors.surface}'));
    var label = document.createElement('span');
    label.className = 'place-label';
    label.textContent = p.name + ' · ' + p.distanceM + 'm';
    dot.appendChild(label);
    dot.show = function (on) {
      dot.classList.toggle('open', on);
      if (dot.raise) {
        dot.raise(on);
      }
    };
    // 포인터 이벤트로 마우스와 손가락을 나눈다. 터치 뒤 브라우저가 따라 보내는 호환 마우스 이벤트
    // (mouseenter)는 포인터 이벤트를 만들지 않아서, 손을 뗀 뒤 이름이 다시 켜지지 않는다
    dot.addEventListener('pointerenter', function (event) {
      if (event.pointerType === 'mouse') {
        dot.show(true);
      }
    });
    dot.addEventListener('pointerleave', function (event) {
      if (event.pointerType === 'mouse') {
        dot.show(false);
      }
    });
    dot.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'mouse') {
        hideAllLabels();
        dot.show(true);
      }
    });
    dot.addEventListener('pointerup', function (event) {
      if (event.pointerType !== 'mouse') {
        dot.show(false);
      }
    });
    dot.addEventListener('pointercancel', function () {
      dot.show(false);
    });
    return dot;
  }`;
  return kakaoMapKey ? getKakaoMapHtml(script, kakaoMapKey) : getOsmMapHtml(script);
}

// 지도 안 링크(출처 표시·카카오 로고)는 새 창으로 연다. 지도 칸이 그 사이트로 바뀌지 않게 한다(-553)
const MAP_HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<base target="_blank">
<style>
  html, body, #map { margin: 0; height: 100%; background: ${colors.bgSubtle}; }
  body { font: 600 12px/18px -apple-system, 'Pretendard', 'Apple SD Gothic Neo', sans-serif; }
  /* Leaflet은 마커를 폭 0인 상자에 넣어서, 이름표 폭을 글자 길이로 고정한다 */
  .complex-pin { position: relative; display: flex; width: max-content; align-items: center; gap: 6px;
    transform: translate(-50%, calc(-100% - 9px)); padding: 3px 12px 3px 3px; border-radius: 999px;
    background: ${colors.textAccent}; color: ${colors.textInverse}; white-space: nowrap; cursor: pointer;
    border: 2px solid ${colors.surface}; box-shadow: 0 4px 12px rgba(25, 36, 77, 0.28); }
  .complex-pin::after { content: ''; position: absolute; left: 50%; bottom: -8px; transform: translateX(-50%);
    border: 7px solid transparent; border-bottom: 0; border-top-color: ${colors.textAccent}; }
  .complex-icon { display: flex; width: 22px; height: 22px; border-radius: 50%; background: ${colors.surface};
    align-items: center; justify-content: center; }
  .complex-icon svg { width: 15px; height: 15px; }
  /* 고르지 않은 단지는 흰 이름표 */
  .complex-pin.dim { background: ${colors.surface}; color: ${colors.textAccent}; border-color: ${colors.textAccent};
    box-shadow: 0 2px 6px rgba(25, 36, 77, 0.18); }
  .complex-pin.dim::after { border-top-color: ${colors.textAccent}; }
  .complex-pin.dim .complex-icon { background: ${colors.bgInfo}; }
  .place-dot { position: relative; display: flex; width: 20px; height: 20px; border-radius: 50%;
    align-items: center; justify-content: center; border: 2px solid ${colors.surface}; box-sizing: border-box;
    transform: translate(-50%, -50%); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22); cursor: pointer; }
  .place-dot svg { width: 11px; height: 11px; }
  .place-label { display: none; position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%);
    width: max-content;
    padding: 3px 8px; border-radius: 8px; background: ${colors.surface}; color: ${colors.textPrimary};
    white-space: nowrap; box-shadow: 0 2px 8px rgba(15, 23, 41, 0.16); }
  .place-dot.open .place-label { display: block; }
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
    function latLngBounds(points) {
      var bounds = new kakao.maps.LatLngBounds();
      points.forEach(function (point) {
        bounds.extend(new kakao.maps.LatLng(point[0], point[1]));
      });
      return bounds;
    }
    complexes.forEach(function (c) {
      new kakao.maps.CustomOverlay({ map: map, position: new kakao.maps.LatLng(c.latitude, c.longitude),
        content: complexPin(c), xAnchor: 0, yAnchor: 0, zIndex: 2, clickable: true });
    });
    highlightPins();
    var circle = null;
    var dots = [];
    redraw = function (refit) {
      if (circle) {
        circle.setMap(null);
      }
      dots.forEach(function (dot) { dot.setMap(null); });
      dots = [];
      var c = selectedComplex();
      if (!c) {
        return;
      }
      var center = new kakao.maps.LatLng(c.latitude, c.longitude);
      circle = selectedRadius(c)
        ? new kakao.maps.Circle({ map: map, center: center, radius: selectedRadius(c), strokeWeight: 1,
            strokeColor: '${colors.borderChoice}', strokeOpacity: 1, fillColor: '${colors.bgInfo}', fillOpacity: 0.4 })
        : null;
      dots = selectedPlaces().map(function (p) {
        var dot = placeDot(p);
        var overlay = new kakao.maps.CustomOverlay({ map: map, position: new kakao.maps.LatLng(p.latitude, p.longitude),
          content: dot, xAnchor: 0, yAnchor: 0, zIndex: 1, clickable: true });
        dot.raise = function (on) { overlay.setZIndex(on ? 3 : 1); };
        return overlay;
      });
      if (refit) {
        map.setBounds(latLngBounds([[c.latitude, c.longitude]].concat(radiusCorners(c))), 32, 16, 16, 16);
      }
    };
    redraw(false);
    // 탭이 숨겨진 채 그려지면 지도 크기가 0이라, 크기가 정해진 뒤(창 크기 변경 포함) 다시 맞춘다
    function fit() {
      map.relayout();
      if (complexes.length > 0) {
        map.setBounds(latLngBounds(initialBoundsPoints()), 32, 16, 16, 16);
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
  var padding = { paddingTopLeft: [16, 32], paddingBottomRight: [16, 16] };
  complexes.forEach(function (c) {
    L.marker([c.latitude, c.longitude], { icon: htmlIcon(complexPin(c)), zIndexOffset: 1000 }).addTo(map);
  });
  highlightPins();
  var layer = L.layerGroup().addTo(map);
  redraw = function (refit) {
    layer.clearLayers();
    var c = selectedComplex();
    if (!c) {
      return;
    }
    if (selectedRadius(c)) {
      L.circle([c.latitude, c.longitude], { radius: selectedRadius(c), color: '${colors.borderChoice}', weight: 1,
        fillColor: '${colors.bgInfo}', fillOpacity: 0.4, interactive: false }).addTo(layer);
    }
    selectedPlaces().forEach(function (p) {
      var dot = placeDot(p);
      var marker = L.marker([p.latitude, p.longitude], { icon: htmlIcon(dot) }).addTo(layer);
      // 단지 핀은 zIndexOffset 1000
      dot.raise = function (on) { marker.setZIndexOffset(on ? 2000 : 0); };
    });
    if (refit) {
      map.fitBounds([[c.latitude, c.longitude]].concat(radiusCorners(c)), padding);
    }
  };
  redraw(false);
  function fit() {
    map.invalidateSize();
    if (complexes.length > 0) {
      map.fitBounds(initialBoundsPoints(), padding);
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
