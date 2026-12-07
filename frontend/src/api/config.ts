// API 설정을 모으는 한 곳. 실 API 주소와 mock 사용 여부는 여기서만 정한다.
// 값은 frontend/.env의 EXPO_PUBLIC_ 환경변수에서 읽는다(.env.example 참고). 바꾼 뒤에는 Metro를 다시 띄운다.

/** 실 API 기본 주소. 예: http://10.0.2.2:8080 */
export const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

/**
 * mock JSON으로 응답할지. 값이 'false'일 때만 실 API를 부른다.
 * 지금 화면은 대부분 목 데이터라서 설정하지 않으면 mock으로 동작한다.
 * client.ts가 mock 응답 표를 불러오는 조건도 같은 식이다. 바꾸면 둘을 같이 고친다.
 */
export const isMockApi = process.env.EXPO_PUBLIC_USE_MOCK !== 'false';

/**
 * 카카오가 로그인 뒤 돌려보낼 주소(로컬 확인용, 선택). 예: http://localhost:8081/auth/kakao/callback
 * 비우면 연결한 백엔드의 콜백 설정을 쓴다. 카카오 콘솔에 등록된 주소여야 한다.
 */
export const kakaoRedirectUri = process.env.EXPO_PUBLIC_KAKAO_REDIRECT_URI || undefined;

/**
 * 카카오 지도 JavaScript 키(공개용, 선택). 카카오 콘솔에 등록한 웹 도메인에서만 열린다.
 * 비우면 주택 탭 단지 지도를 OSM으로 그린다(A28, -505).
 */
export const kakaoMapJsKey = process.env.EXPO_PUBLIC_KAKAO_MAP_JS_KEY || null;

/** 지도 WebView와 카카오톡 공유에 사용하는 새 배포 웹 주소. */
export const webBaseUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL?.trim().replace(/\/+$/, '') || null;
