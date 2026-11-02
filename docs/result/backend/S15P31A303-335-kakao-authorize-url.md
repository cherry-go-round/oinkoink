# S15P31A303-335 — [BE][COM] 카카오 로그인 주소 발급 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-335
- 브랜치: `feat/S15P31A303-335-kakao-authorize-url`
- 계획서: [docs/plan/backend/S15P31A303-335-kakao-authorize-url.md](../../plan/backend/S15P31A303-335-kakao-authorize-url.md)
- 한 줄 요약: 서버가 카카오 로그인(인가) 주소를 만들어 주는 `GET /api/auth/kakao/authorize-url`을 추가하고, 로그인 요청에 `redirectUri`가 없으면 서버 설정의 Redirect URI로 토큰을 교환하게 했다. 카카오 키·Redirect URI를 서버 한 곳에서만 관리한다. `./gradlew build` 통과.

## 2. 구조

- 설정
  - `backend/src/main/resources/application.yml`: `oinkoink.kakao.authorize-uri`(기본 `https://kauth.kakao.com/oauth/authorize`), `redirect-uri`(`KAKAO_REDIRECT_URI`, 기본 `https://oinkoink.kr/auth/kakao/callback`) 추가.
  - `backend/src/test/resources/application-test.yml`: 테스트용 가짜 `authorize-uri`·`redirect-uri`.
  - `.env.example`, `compose.yaml`: `KAKAO_REDIRECT_URI`(선택) 추가.
- member 모듈
  - `infrastructure/config/KakaoProperties`: `authorizeUri`, `redirectUri` 필드.
  - `infrastructure/client/KakaoAuthClient`: `createAuthorizeUrl()` 추가, 토큰 교환의 `redirect_uri` 선택 규칙 변경.
  - `application/AuthService`: `getKakaoAuthorizeUrl()`.
  - `application/dto/response/KakaoAuthorizeUrlResponse`(신규): `{ "url": "..." }`.
  - `application/dto/request/KakaoLoginRequest`: `redirectUri` 설명만 수정(필드·이름 유지).
  - `presentation/AuthApi`, `AuthController`: `GET /api/auth/kakao/authorize-url`.
- 테스트
  - `KakaoAuthClientTest`(신규), `AuthServiceTest`, `AuthControllerTest`, `SecurityConfigTest`, `OpenApiDocumentationTest`(경로 수 4 → 5).
- 문서
  - `infra/deploy/README.md`: "백엔드 비밀값 (`/opt/oinkoink/env/backend.env`)" 절 추가.
  - `backend/src/main/java/com/oinkoink/domain/README.md`: member 상태에 -335 추가.

## 3. 코드

- **인가 주소 생성**: `client_id`(REST API 키)·`redirect_uri`·`response_type=code`를 붙인다. 값은 `URLEncoder`로 인코딩한 뒤 `UriComponentsBuilder.build(true)`로 다시 인코딩하지 않게 했다. 결과 예: `https://kauth.kakao.com/oauth/authorize?client_id=<키>&redirect_uri=https%3A%2F%2Foinkoink.kr%2Fauth%2Fkakao%2Fcallback&response_type=code`.
- **redirectUri 선택(열린 질문 2, 승인)**: 로그인 요청이 `redirectUri`를 보내면 그 값을, 없으면 설정값을 카카오 토큰 교환에 보낸다. 전에는 없으면 `redirect_uri`를 아예 보내지 않았는데, 카카오는 인가 요청과 같은 값을 요구하므로 이제 항상 보낸다. 기존 요청 계약(필드 이름·선택 여부)은 그대로라 FE가 이미 보내던 요청도 동작한다.
- **기본값(열린 질문 1, 승인)**: Redirect URI는 비밀값이 아니고 카카오 콘솔에 등록한 값이라 `application.yml`에 기본값을 뒀다. 개발 서버 `backend.env`는 고칠 필요가 없다. `compose.yaml`은 `.env`에서 비워 둔 경우 빈 문자열이 Spring 기본값을 덮어쓰지 않도록 같은 기본값을 직접 넘긴다.
- **state(열린 질문 3, 승인)**: 이번에는 넣지 않았다.
- **공개 경로**: 새 경로는 기존 `/api/auth/**` 공개 규칙에 포함되어 `SecurityConfig`는 바꾸지 않았다. `SecurityConfigTest`로 토큰 없이 200을 확인한다.
- **배포 안내**: -166 머지 뒤 개발 서버에 `JWT_SECRET`이 없어 `deploy-backend`가 `Illegal base64 character 24`로 실패하고 되돌아간 일이 있었다(2026-11-02). 같은 일이 생기지 않게 `backend.env` 변수 표와 "필수 값은 머지 전에 서버에 먼저 넣는다", 원인 판별법을 배포 README에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (`backend`, compileJava[NullAway] + checkstyleMain/Test + test + assemble) | 성공. 테스트 150개, 실패·오류·건너뜀 0 |
| `KakaoAuthClientTest` (가짜 카카오 서버) | 인가 주소 형식·인코딩, redirectUri 생략 시 설정값 전송, 전달 시 그 값 전송 통과 |
| `AuthServiceTest` | 인가 주소 응답 조립 통과 |
| `AuthControllerTest` | `GET /api/auth/kakao/authorize-url` 응답 JSON(`success`, `data.url`) 통과 |
| `SecurityConfigTest` (전체 컨텍스트) | 새 경로가 토큰 없이 200, 설정의 키로 주소 생성 통과 |
| `OpenApiDocumentationTest` | 경로 5개, 새 경로 요약 "카카오 로그인 주소" 통과 |

- 위 검사는 `origin/develop` `711f7e9` 기준이다. 검사 뒤 develop에 -295(`15bfaf9`, 백엔드 마이그레이션 `V202611012300__set_sh_supply_type_codes.sql` 포함)가 머지되었다. 작업 파일과 겹치지는 않지만 Flyway 테스트에 영향이 있을 수 있어, 커밋 후 `git rebase origin/develop`을 하고 `./gradlew build`를 다시 실행한다.
- 실제 카카오 로그인(인가 화면 → 콜백 → 로그인)은 FE 콜백 페이지(-193)가 없어 확인하지 못했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 실제 카카오 호출은 위 이유로 미확인이다.
- 남은 작업·위험:
  - FE(-193): 콜백 페이지 `https://oinkoink.kr/auth/kakao/callback`에서 `eodisalka://auth/kakao?code=...`로 넘기기, 로그인 버튼에서 새 API로 주소 받기.
  - 개발 서버 `backend.env`의 `KAKAO_CLIENT_ID`가 실제 REST API 키인지 확인해야 실제 로그인이 된다.
  - `state`(CSRF 방지)는 후속 검토 대상이다.
- 전달 상태: 로컬 변경만 있다. 커밋·push·MR·머지 모두 미수행.
