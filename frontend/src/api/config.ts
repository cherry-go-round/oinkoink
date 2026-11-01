// API 설정을 모으는 한 곳. 실 API 주소와 mock 사용 여부는 여기서만 정한다.
// 값은 frontend/.env의 EXPO_PUBLIC_ 환경변수에서 읽는다(.env.example 참고). 바꾼 뒤에는 Metro를 다시 띄운다.

/** 실 API 기본 주소. 예: http://10.0.2.2:8080 */
export const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? '';

/**
 * mock JSON으로 응답할지. 값이 'false'일 때만 실 API를 부른다.
 * 지금 화면은 대부분 목 데이터라서 설정하지 않으면 mock으로 동작한다.
 */
export const isMockApi = process.env.EXPO_PUBLIC_USE_MOCK !== 'false';
