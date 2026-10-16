# src/api

백엔드와 통신하는 코드를 둔다.

- 둘 것: HTTP 클라이언트 설정(기본 URL·헤더·오류 변환), 백엔드 OpenAPI 문서에서 생성한 타입, 엔드포인트별 호출 함수.
- 두지 말 것: React 훅. 훅은 `features/<도메인>/hooks/`에서 이 폴더의 함수를 감싼다.
- 기본 URL은 `EXPO_PUBLIC_API_URL` 환경변수에서 읽는다. 코드에 주소를 직접 쓰지 않는다.
- 호출 함수 이름은 `getAnnouncement`, `listAnnouncements`, `createApplication`처럼 동사 + 대상으로 짓는다.
