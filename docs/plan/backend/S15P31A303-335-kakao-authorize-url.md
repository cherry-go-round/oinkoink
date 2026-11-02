# S15P31A303-335 — [BE][COM] 카카오 로그인 주소 발급 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-335
- 브랜치: `feat/S15P31A303-335-kakao-authorize-url`
- 완료 기준:
  - [ ] 인가 주소 발급 API 동작, Swagger 문서 반영
  - [ ] redirectUri 생략 시 서버 설정값으로 카카오 토큰 교환
  - [ ] Redirect URI 환경 변수 주입, 설정 안내 갱신
  - [ ] 테스트 작성·통과

## 왜 필요한가

-166은 FE가 카카오 REST API 키로 인가 주소를 직접 만들고, 로그인 요청에 같은 `redirectUri`를 보내야 동작한다. 그러면 키를 FE 개발자 PC·GitLab 변수·Expo 변수 여러 곳에 넣어야 하고, FE·BE의 Redirect URI가 한 글자만 달라도 카카오가 인가 코드를 거부한다.
서버가 인가 주소를 만들어 내려주고 토큰 교환에도 서버 설정의 Redirect URI를 쓰면, 키와 Redirect URI를 서버 `backend.env` 한 곳에서만 관리한다. FE는 받은 주소를 열고 돌아온 인가 코드만 보내면 된다(-193).

## 할 일 — 파일 단위

- 설정
  - `backend/src/main/resources/application.yml`: `oinkoink.kakao.authorize-uri`(기본 `https://kauth.kakao.com/oauth/authorize`), `redirect-uri: ${KAKAO_REDIRECT_URI:https://oinkoink.kr/auth/kakao/callback}` 추가. 비밀값이 아니고 콘솔에 등록한 값이라 기본값을 둔다(열린 질문 1).
  - `backend/src/test/resources/application-test.yml`: 테스트용 `authorize-uri`·`redirect-uri` 추가.
  - `.env.example`, `compose.yaml`: `KAKAO_REDIRECT_URI`(선택) 추가.
- member 모듈
  - `infrastructure/config/KakaoProperties.java`: `authorizeUri`, `redirectUri` 필드 추가.
  - `infrastructure/client/KakaoAuthClient.java`: 인가 주소 생성 메서드 추가(`client_id`·`redirect_uri`·`response_type=code`, URL 인코딩). 토큰 교환 시 요청의 redirectUri가 없으면 설정값을 쓴다.
  - `application/AuthService.java`: 인가 주소 조회 사용 사례 추가.
  - `application/dto/response/KakaoAuthorizeUrlResponse.java`(신규): `{ "url": "..." }`.
  - `application/dto/request/KakaoLoginRequest.java`: `redirectUri` 설명을 "생략하면 서버 설정값"으로 고친다(필드·이름은 유지).
  - `presentation/AuthApi.java`, `AuthController.java`: `GET /api/auth/kakao/authorize-url` 추가. `/api/auth/**`라 기존 공개 경로에 포함되어 `SecurityConfig` 변경은 없다.
- 테스트
  - `KakaoAuthClient` 인가 주소 생성 단위 테스트(신규): 파라미터·인코딩 확인.
  - `AuthServiceTest`: redirectUri 생략 시 설정값, 전달 시 그 값으로 교환.
  - `AuthControllerTest`: 인가 주소 응답 JSON.
  - `OpenApiDocumentationTest`: 경로 수 4 → 5, 새 경로 확인.
  - `SecurityConfigTest`: 새 경로가 토큰 없이 200인지 확인.
- 문서
  - `infra/deploy/README.md`: 백엔드 `backend.env`에 들어가는 인증 값(`JWT_SECRET`·`KAKAO_CLIENT_ID`·`KAKAO_CLIENT_SECRET`·`KAKAO_REDIRECT_URI`)과 "값 없이 머지하면 상태 확인 실패로 되돌아간다"는 안내를 추가한다. -166 배포 실패(2026-11-02, `Illegal base64 character 24`)의 재발 방지.
  - `backend/src/main/java/com/oinkoink/domain/README.md`: member 상태 갱신(필요한 경우만).
  - 결과 문서: `docs/result/backend/S15P31A303-335-kakao-authorize-url.md`.

## 검증 — 단계 → 확인 방법

- 단위·통합 테스트 → `backend`에서 `./gradlew build`(compileJava[NullAway]·checkstyle·test·assemble) 통과.
- 인가 주소 형식 → 테스트에서 `https://kauth.kakao.com/oauth/authorize?client_id=...&redirect_uri=https%3A%2F%2Foinkoink.kr%2Fauth%2Fkakao%2Fcallback&response_type=code` 형태 확인.
- 공개 경로 → `SecurityConfigTest`에서 토큰 없이 200.
- Swagger → `OpenApiDocumentationTest`에 새 경로 포함.
- 실제 카카오 로그인(인가 → 콜백 → 로그인)은 FE 콜백 페이지(-193)가 있어야 해서 이 티켓에서는 확인하지 못한다. 결과 문서에 남긴다.

## 하지 않을 것

- FE 콜백 페이지·로그인 버튼 구현(-193).
- 카카오 네이티브 SDK(액세스 토큰) 방식 지원.
- `state` 파라미터(CSRF 방지) 서버 저장·검증. 서버가 상태를 두지 않는 구조라 필요하면 FE가 만들고 확인하는 방식으로 후속에서 정한다(열린 질문 3).
- 판정 API의 JWT 전환, Refresh 토큰 정리 배치(-166 후속 과제).

## 열린 질문

1. `KAKAO_REDIRECT_URI` 기본값을 `https://oinkoink.kr/auth/kakao/callback`으로 둘까요? 두면 서버 `backend.env`를 고치지 않아도 되고, 로컬에서 다른 주소를 쓸 때만 덮어씁니다. (제안: 기본값 둠)
2. 로그인 요청에 FE가 `redirectUri`를 보내면 그 값을 우선할까요? 로컬 웹(`http://localhost:8081/...`) 테스트에 쓸 수 있습니다. 대신 콘솔에 등록하지 않은 주소면 카카오가 거부합니다. (제안: 보낸 값 우선, 없으면 설정값 — 기존 계약 유지)
3. 인가 주소에 `state`를 붙일지: 이번에는 FE가 `GET /api/auth/kakao/authorize-url?state=...`로 넘기면 그대로 붙여 주는 것까지만 할까요, 아예 빼둘까요? (제안: 이번에는 뺌)
