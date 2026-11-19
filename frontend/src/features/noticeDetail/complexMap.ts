// 주택 탭·주택 상세의 단지 지도(ComplexMap)가 WebView·iframe에 띄우는 HTML과, 단지 목록을 다루는 함수.
// 카카오 지도 JavaScript 키가 있으면 카카오 지도, 없으면 Leaflet + OSM 타일이다(로컬·목 데이터 확인용).
// 데이터는 HTML 안에 처음 한 번 넣는다. 고른 단지·시설 종류는 메시지로 주고받아 점만 다시 그린다(-520).
// 지도 → 화면: 단지 핀을 누르면 그 단지 순번. 화면 → 지도: `getSelectPlacesScript`(앱)·`postMessage`(웹).
// 좌표가 없는 단지는 지도에서 빠진다. 마커는 두 지도 모두 같은 HTML(이름표 단지 핀, 종류별 색 점)이다.

import type { TossfaceName } from '@/components/Tossface';
import { colors } from '@/theme/colors';

import type { NoticeComplex } from './types';

/** Leaflet 버전을 고정해 unpkg에서 불러온다. 바꾸면 폰·웹에서 다시 확인한다. */
export const LEAFLET_BASE_URL = 'https://unpkg.com/leaflet@1.9.4/dist/';

/** 카카오 지도 Web SDK. 키에 등록한 웹 도메인에서만 열린다(앱 WebView는 기준 주소 https://oinkoink.kr). */
export const KAKAO_MAP_SDK_URL = 'https://dapi.kakao.com/v2/maps/sdk.js';

/** 생활시설 종류(카카오 카테고리 코드)별 색. 지도 점과 시설 표의 점이 같은 색이다. */
const PLACE_COLORS: Record<string, string> = {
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

/**
 * 종류 코드별 칩 그림(토스페이스, Figma 「주변 시설 칩 · 11종」 `2169:5733`, -746). 지도는 그대로 아래 Lucide 선 아이콘이다.
 */
export const PLACE_TOSSFACE_NAMES = {
  SW8: 'station',
  BUS: 'bus-stop',
  MT1: 'cart',
  CS2: 'convenience-store',
  CE7: 'coffee',
  HP8: 'hospital',
  PM9: 'pill',
  BK9: 'bank',
  PO3: 'classical-building',
  SC4: 'school',
  PS3: 'teddy-bear',
} as const satisfies Record<string, TossfaceName>;

/** 칩 그림 이름. 모르는 종류면 null(그림 없이 글자만) */
export function getPlaceTossface(code: string): TossfaceName | null {
  return PLACE_TOSSFACE_NAMES[code as keyof typeof PLACE_TOSSFACE_NAMES] ?? null;
}

// 지도(WebView) 안 아이콘. `assets/icons/lucide`의 같은 Lucide SVG(1.72.0, ISC) 내용이고, 선 색만 바꿔 그린다.
export const ICON_MARKUP: Record<string, string> = {
  HOME: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />',
  SW8: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1" /><path d="m9 15-1-1" /><path d="m15 15 1-1" /><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z" /><path d="m8 19-2 3" /><path d="m16 19 2 3" />',
  BUS: '<path d="M8 6v6" /><path d="M15 6v6" /><path d="M2 12h19.6" /><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3" /><circle cx="7" cy="18" r="2" /><path d="M9 18h5" /><circle cx="16" cy="18" r="2" />',
  MT1: '<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" /><path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" /><circle cx="18" cy="20" r="2" /><circle cx="8" cy="20" r="2" />',
  CS2: '<path d="M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5" /><path d="M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244" /><path d="M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05" />',
  CE7: '<path d="M10 2v2" /><path d="M14 2v2" /><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" /><path d="M6 2v2" />',
  HP8: '<path d="M12 7v4" /><path d="M14 21v-3a2 2 0 0 0-4 0v3" /><path d="M14 9h-4" /><path d="M18 11h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2" /><path d="M18 21V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16" />',
  PM9: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" /><path d="m8.5 8.5 7 7" />',
  BK9: '<path d="M10 18v-7" /><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z" /><path d="M14 18v-7" /><path d="M18 18v-7" /><path d="M3 22h18" /><path d="M6 18v-7" />',
  PO3: '<path d="M10 12h4" /><path d="M10 8h4" /><path d="M14 21v-3a2 2 0 0 0-4 0v3" /><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" /><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />',
  SC4: '<path d="M14 21v-3a2 2 0 0 0-4 0v3" /><path d="M18 4.933V21" /><path d="m4 6 7.106-3.79a2 2 0 0 1 1.788 0L20 6" /><path d="m6 11-3.52 2.147a1 1 0 0 0-.48.854V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a1 1 0 0 0-.48-.853L18 11" /><path d="M6 4.933V21" /><circle cx="12" cy="9" r="2" />',
  PS3: '<path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5" /><path d="M15 12h.01" /><path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1" /><path d="M9 12h.01" />',
};

/** 반경 원: 선 없이 옅은 남색 면(Figma `2167:5320`, 남색 8%) */
const RADIUS_FILL_OPACITY = 0.08;

/** 단지 핀 물방울(Figma `2169:5610`, 36×46). 머리(원) 중심이 (18, 18)이다 */
export const PIN_PATH =
  'M18 0C8.06 0 0 8.06 0 18C0 30.4 18 46 18 46C18 46 36 30.4 36 18C36 8.06 27.94 0 18 0Z';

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
        name: complex.name ? getComplexDisplayName(complex.name) : (complex.address ?? '단지'),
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

/**
 * 화면에 보일 단지 이름. 기관 단지명 원값의 괄호 부분(사업 연도·지구 차수 등, 「구리갈매(09,보금4) S1」)을 빼고
 * 띄어쓰기를 정리한다(「구리갈매 S1」). 괄호를 빼면 남는 게 없으면 원값을 그대로 쓴다.
 */
export function getComplexDisplayName(name: string): string {
  const cleaned = name
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || name.trim();
}

/**
 * 화면에 보일 모집단위 이름(-767). 추출은 공고문 표가 단지를 코드로만 적으면 그 코드를 이름으로 둔다(「B04-1」).
 * 지명 부분(`getNameCore`)이 없는 이름이고 이어진 기관 단지가 있으면 「기관 단지명 코드」로 보인다
 * (「과천지식정보타운 S12블록 B04-1」). 기관 단지명은 「블록」까지만 쓰고 뒤의 상품명(「행복주택」)은 뺀다
 * (11/13 결정). 같은 단지에 코드만 다른 모집단위가 있어 코드는 남기고, 기관 단지명에 같은 블록 번호가 이미
 * 있으면 붙이지 않는다. 찜 키가 이름이라 데이터는 바꾸지 않고 보이는 이름만 바꾼다.
 *
 * @param complexName 이 모집단위에 이은 기관 단지(A28)의 이름. 잇지 못했으면 null
 */
export function getUnitDisplayName(
  unitName: string,
  complexName: string | null | undefined,
): string {
  const code = unitName.trim();
  if (!complexName || getNameCore(code).length > 0) {
    return unitName;
  }
  const fullName = getComplexDisplayName(complexName);
  const blockEnd = fullName.indexOf('블록');
  const complexDisplayName = blockEnd >= 0 ? fullName.slice(0, blockEnd + '블록'.length) : fullName;
  const unitBlock = getBlockCode(code);
  const hasCode =
    complexDisplayName.includes(code) ||
    (unitBlock !== null && getBlockCode(complexDisplayName) === unitBlock);
  return hasCode ? complexDisplayName : `${complexDisplayName} ${code}`;
}

/** 단지 이름의 지명 부분. 평면도 단지 맞추기(-628)도 같은 규칙을 쓴다. */
export function getNameCore(name: string): string {
  let core = name.replace(/\([^)]*\)/g, '').replace(/[^가-힣]/g, '');
  for (const word of NAME_NOISE_WORDS) {
    core = core.replaceAll(word, '');
  }
  return core;
}

/**
 * 이름의 블록 번호(「A4-1블록」 → `A4-1`, 「A-53블록」 → `A53`, 「지원6-2블록」 → `지원6-2`). 없으면 null.
 * 지명 부분(`getNameCore`)은 한글만 남기므로 블록 번호만 다른 단지끼리는 이것으로 가른다.
 */
export function getBlockCode(name: string): string | null {
  const match = /([A-Za-z]+|[가-힣]{1,3})?-?(\d+(?:-\d+)?)\s*블록/.exec(name);
  return match ? `${match[1] ?? ''}${match[2]}`.toUpperCase() : null;
}

/**
 * 모집단위(A15)에 맞는 기관 단지(A28) 하나. 서버가 이은 단지(`complexIndex`, -785)가 있으면 그 단지다.
 * 없으면(SH·GH·매입, 서버가 잇지 못한 모집단위) 이름으로 맞춘다. 블록 번호가 같은 단지가 딱 하나면 그 단지, 아니면 이름의
 * 지명 부분이 서로 포함되는 단지가 딱 하나면 그 단지, 하나도 맞지 않는데 공고의 단지가 하나뿐이면 그 단지다. 여럿이 맞거나
 * 고를 수 없으면 null(잘못된 위치를 보여 주지 않는다).
 * 단지가 하나뿐이어도 모집단위 지역(시·군·구)이 그 단지 주소에 없으면 null이다. 청년매입 김포 주택에 공고의 하나뿐인
 * 포천 단지 주소가 붙었다(-822).
 */
export function findComplexForUnit(
  complexes: readonly NoticeComplex[],
  unitName: string,
  complexIndex: number | null = null,
  regionLabel: string | null = null,
): NoticeComplex | null {
  if (complexIndex !== null) {
    const linked = complexes.find(
      (complex, position) => (complex.complexIndex ?? position) === complexIndex,
    );
    if (linked) {
      return linked;
    }
  }
  const unitBlock = getBlockCode(unitName);
  if (unitBlock) {
    const sameBlock = complexes.filter((complex) => getBlockCode(complex.name ?? '') === unitBlock);
    if (sameBlock.length === 1) {
      return sameBlock[0];
    }
  }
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
  if (matched.length > 0 || complexes.length !== 1) {
    return null;
  }
  return isInRegion(complexes[0], regionLabel) ? complexes[0] : null;
}

/** 단지 주소에 모집단위 지역의 마지막 이름(「경기도 김포시」 → 「김포시」)이 있는지. 지역이나 주소를 모르면 막지 않는다. */
function isInRegion(complex: NoticeComplex, regionLabel: string | null): boolean {
  const district = regionLabel?.trim().split(/\s+/).pop();
  if (!district || !complex.address) {
    return true;
  }
  return complex.address.includes(district);
}

/** 지도와 화면이 주고받는 메시지의 출처 표시. 다른 iframe·확장 프로그램의 메시지와 구별한다. */
const COMPLEX_MAP_MESSAGE_SOURCE = 'oinkoink-complex-map';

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
  const iconMarkup = JSON.stringify(ICON_MARKUP);
  const script = `
  var complexes = ${data};
  var state = ${initial};
  var placeColors = ${placeColors};
  var iconMarkup = ${iconMarkup};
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
  // Lucide 선 아이콘(지도 안). 색은 선 색으로 칠한다
  function icon(code, color) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', color);
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = iconMarkup[code] || '';
    return svg;
  }
  // 단지 핀: 위 흰 이름표 + 남색 물방울(흰 집). 물방울 머리 중심이 단지 좌표(반경 원 정가운데)에 온다.
  // 처음 보일 때 위에서 8px 내려앉는다(Figma 동작 주석 ⑥)
  function complexPin(c) {
    var pin = document.createElement('div');
    pin.className = 'complex-pin';
    var body = document.createElement('div');
    body.className = 'complex-body';
    var name = document.createElement('span');
    name.className = 'complex-name';
    name.textContent = c.name;
    var marker = document.createElement('div');
    marker.className = 'complex-marker';
    marker.innerHTML = '<svg class="complex-shape" viewBox="0 0 36 46"><path d="${PIN_PATH}"/></svg>';
    var house = icon('HOME', '${colors.textInverse}');
    house.setAttribute('class', 'complex-house');
    marker.appendChild(house);
    body.appendChild(name);
    body.appendChild(marker);
    pin.appendChild(body);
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
    dot.appendChild(icon(p.code, '${colors.textInverse}'));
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
  /* 단지 핀(Figma 주택 상세 확정 \`2169:5607\`). Leaflet은 마커를 폭 0인 상자에 넣어서 폭을 글자 길이로 둔다.
     이름표 28 + 사이 6 + 물방울 머리 중심 18 = 52px 위로 올려, 물방울 머리 중심이 단지 좌표에 온다 */
  .complex-pin { position: relative; width: max-content; transform: translate(-50%, -52px); cursor: pointer; }
  .complex-body { display: flex; flex-direction: column; align-items: center; gap: 6px;
    animation: pin-drop 0.3s ease-out; }
  @keyframes pin-drop { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
  .complex-name { box-sizing: border-box; height: 28px; padding: 4px 10px; border-radius: 999px;
    border: 1px solid ${colors.border}; background: ${colors.surface}; color: ${colors.textPrimary};
    font-weight: 700; white-space: nowrap; box-shadow: 0 2px 6px rgba(25, 36, 77, 0.12); }
  .complex-marker { position: relative; width: 36px; height: 46px;
    filter: drop-shadow(0 2px 2px rgba(25, 36, 77, 0.2)); }
  /* 물방울에만 건다(.complex-marker > svg로 쓰면 집 아이콘까지 36×46·남색 채움이 된다) */
  .complex-shape { display: block; width: 36px; height: 46px; fill: ${colors.textAccent}; }
  .complex-house { position: absolute; left: 9px; top: 8.5px; width: 18px; height: 18px; }
  /* 고르지 않은 단지는 옅은 핀 */
  .complex-pin.dim .complex-shape { fill: ${colors.borderChoice}; }
  .complex-pin.dim .complex-name { color: ${colors.textSecondary}; }
  /* 주변 시설: 종류 색 원 26 + 흰 아이콘 15, 외곽선 없음. 새로 그릴 때 작게 → 제 크기(0.15초), 지울 때 0.1초 (⑤) */
  .place-dot { position: relative; display: flex; width: 26px; height: 26px; border-radius: 50%;
    align-items: center; justify-content: center; box-sizing: border-box;
    transform: translate(-50%, -50%); box-shadow: 0 1px 3px rgba(25, 36, 77, 0.18); cursor: pointer;
    animation: dot-in 0.15s ease-out; }
  @keyframes dot-in { from { opacity: 0; transform: translate(-50%, -50%) scale(0.6); }
    to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
  .place-dot.leaving { opacity: 0; transition: opacity 0.1s; }
  .place-dot svg { width: 15px; height: 15px; }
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
      // 이전 표시는 0.1초 동안 사라진 뒤 지운다(⑤)
      dots.forEach(function (overlay) {
        overlay.getContent().classList.add('leaving');
        setTimeout(function () { overlay.setMap(null); }, 100);
      });
      dots = [];
      var c = selectedComplex();
      if (!c) {
        return;
      }
      var center = new kakao.maps.LatLng(c.latitude, c.longitude);
      circle = selectedRadius(c)
        ? new kakao.maps.Circle({ map: map, center: center, radius: selectedRadius(c), strokeWeight: 0,
            strokeOpacity: 0, fillColor: '${colors.textAccent}', fillOpacity: ${RADIUS_FILL_OPACITY} })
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
    // 이전 표시는 0.1초 동안 사라진 뒤 지운다(⑤)
    var oldLayer = layer;
    oldLayer.eachLayer(function (item) {
      var element = item.getElement && item.getElement();
      var dot = element && element.querySelector('.place-dot');
      if (dot) {
        dot.classList.add('leaving');
      } else {
        oldLayer.removeLayer(item);
      }
    });
    setTimeout(function () { map.removeLayer(oldLayer); }, 100);
    layer = L.layerGroup().addTo(map);
    var c = selectedComplex();
    if (!c) {
      return;
    }
    if (selectedRadius(c)) {
      L.circle([c.latitude, c.longitude], { radius: selectedRadius(c), stroke: false,
        fillColor: '${colors.textAccent}', fillOpacity: ${RADIUS_FILL_OPACITY}, interactive: false }).addTo(layer);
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
