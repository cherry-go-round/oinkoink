# S15P31A303-575 — [BE][COM·FUT] 카카오톡 앱 로그인(SDK 액세스 토큰) API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-575
- 브랜치: `feat/S15P31A303-575-kakao-app-login` (origin/develop `ec60586c`에서 분리, worktree `.claude/worktrees/S15P31A303-575`)
- 크기: 보통. 인증 경로에 새 API가 생기고 서버 환경 변수가 하나 늘어난다
- 완료 기준:
  - [ ] 액세스 토큰으로 로그인하는 요청 형식을 확정한다. 기존 API를 넓힐지 새 경로를 둘지 결정한다
  - [ ] 토큰 정보 조회로 앱 ID를 검증해, 다른 앱에서 받은 토큰은 거부한다
  - [ ] 신규 회원은 가입 필요, 기존 회원은 토큰과 온보딩 완료 여부를 응답한다
  - [ ] 기존 인가 코드 로그인이 그대로 동작한다
  - [ ] 테스트 작성·통과(카카오 호출은 모킹), FE-BE API 명세 반영
- 관련: FE S15P31A303-609(네이티브 SDK 연동), -166(카카오 로그인·JWT), -335(로그인 주소 발급), -471(로그인 트랜잭션 경계)

## 왜 필요한가

앱의 카카오 로그인은 지금 Custom Tab으로 카카오계정 웹 화면을 연다. 카카오톡 앱으로 로그인하려면 FE가 네이티브 카카오 SDK를 쓴다(-609). SDK는 인가 코드 대신 **액세스 토큰**을 준다. 그런데 `/api/auth/kakao/login`은 인가 코드만 받는다. BE가 액세스 토큰을 받아 카카오 회원 번호를 확인하고, 기존 가입·로그인 분기에 그대로 태운다.

액세스 토큰은 클라이언트가 보낸 값이다. 다른 카카오 앱에서 발급된 토큰으로도 `/v2/user/me`는 회원 번호를 돌려준다. 그래서 그 토큰이 **우리 앱의 토큰인지** 먼저 확인해야 한다. 확인하지 않으면 다른 앱이 받은 토큰으로 그 사람 계정에 로그인할 수 있다.

## 설계

### 요청 형식 — 새 경로(제안)

| | 기존 | 새로 |
| --- | --- | --- |
| 경로 | `POST /api/auth/kakao/login` | `POST /api/auth/kakao/token-login` |
| 요청 | `authorizationCode`(필수), `redirectUri`, `deviceId` | `accessToken`(필수), `deviceId` |
| 응답 | `KakaoLoginResponse` | 같은 `KakaoLoginResponse`(`AUTHENTICATED` / `SIGNUP_REQUIRED`) |
| 실패 | 401 `KakaoLoginFailed`, 503 카카오 장애 | 같은 예외·상태 코드 |

새 경로를 제안하는 이유:

- 기존 요청을 넓히면 `authorizationCode`의 `@NotBlank`를 풀고 "둘 중 하나만" 검증을 새로 넣어야 한다. 기존 계약과 테스트를 건드리지 않는 쪽이 완료 기준 "기존 로그인이 그대로 동작"을 지키기 쉽다.
- `redirectUri`는 토큰 로그인에 의미가 없다. 요청 모양이 달라 한 DTO에 섞으면 필드마다 "이 경우에만"이라는 설명이 붙는다.
- `/api/auth/**`는 이미 공개 경로라 보안 설정은 바꾸지 않는다.

### 검증 순서

1. `GET https://kapi.kakao.com/v1/user/access_token_info`(Bearer 토큰)로 토큰 정보를 조회한다. 응답의 `id`(회원 번호)와 `app_id`를 받는다.
2. `app_id`가 설정의 우리 앱 ID와 다르면 `KakaoLoginFailedException`(401)이다.
3. 같으면 `id`를 카카오 회원 번호로 쓴다. `/v2/user/me`를 다시 부르지 않는다. 토큰 정보 응답에 회원 번호가 있다.
4. 이후는 `kakaoLogin`과 같다. 회원이 있으면 토큰을 발급하고, 없으면 가입용 임시 토큰을 준다.

카카오 응답 구분은 기존 방식을 따른다.

- 토큰 정보 조회가 401(만료·잘못된 토큰)이면 `INVALID_GRANT` → 401이다.
- 응답 없음·5xx·본문 오류는 `UNAVAILABLE` → 503이다.
- 실제 오류 코드·필드 이름은 구현할 때 카카오 공식 문서(REST API → 사용자 관리 → 토큰 정보 보기)로 다시 확인하고 결과 문서에 출처를 적는다.

### 앱 ID 설정

- `oinkoink.kakao.app-id`(`KAKAO_APP_ID`)를 추가한다. 카카오 콘솔 → 앱 설정 → 앱 키 화면의 **앱 ID**(숫자)다. 비밀값이 아니다.
- 기본값을 두지 않는다. 없으면 서버가 뜨지 않는다(열린 질문 2 결정).

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/member/infrastructure/client/KakaoAuthClient.java`: 액세스 토큰으로 토큰 정보를 조회해 앱 ID를 확인하고 회원 번호를 돌려주는 메서드 추가. 이름은 네이밍 문서를 따른다(예: `fetchKakaoSubjectByAccessToken`)
- `.../infrastructure/client/dto/KakaoTokenInfoResponse.java`(새 파일): 토큰 정보 응답 계약(`id`, `app_id`)
- `.../infrastructure/client/KakaoApiException.java`: 앱 ID가 다른 경우를 나타낼 이유가 필요하면 추가. 기존 `INVALID_GRANT`로 충분하면 그대로 둔다
- `.../infrastructure/config/KakaoProperties.java`: `appId` 추가, Javadoc 갱신
- `backend/src/main/resources/application.yml`: `app-id: ${KAKAO_APP_ID...}`와 주석
- `.../application/AuthService.java`: `kakaoTokenLogin(accessToken, deviceId)` 추가. 트랜잭션 경계는 `kakaoLogin`과 같다(카카오 호출 중에 커넥션을 잡지 않는다, -471)
- `.../presentation/dto/KakaoTokenLoginRequest.java`(새 파일): `@NotBlank accessToken`, `@Nullable deviceId`
- `.../presentation/api/AuthApi.java`: 새 경로와 OpenAPI 설명(용도: 앱 SDK 로그인, 실패 응답)
- `.../presentation/AuthController.java`: 새 경로 구현
- `.../application/exception/KakaoLoginFailedException.java`: 메시지가 "인가 코드"로 고정돼 있어, 토큰 거부에도 맞게 고칠지 구현 때 판단한다(응답 코드는 그대로)
- 테스트
  - `KakaoAuthClientTest`: 가짜 서버로 토큰 정보 조회. 앱 ID 일치 → 회원 번호, 불일치 → 거부, 401 → `INVALID_GRANT`, 5xx → `UNAVAILABLE`
  - `AuthServiceTest`: 토큰 로그인 신규(가입 필요)·기존(토큰과 온보딩 여부)·거부·장애
  - `AuthControllerTest`: 새 경로 성공 응답, `accessToken` 빈 값은 검증 오류
  - `KakaoLoginTransactionBoundaryTest`: 토큰 로그인도 카카오 호출 중 트랜잭션이 없는지 같은 방식으로 확인
  - 기존 인가 코드 로그인 테스트는 바꾸지 않고 통과해야 한다
- 배포 설정: `.env.example`, `compose.yaml`(backend 환경 변수 전달), `infra/deploy/README.md`(환경 변수 표)에 `KAKAO_APP_ID` 추가
- 문서
  - 인증 API는 `docs/api/notice-analysis-api.md`에 없고 OpenAPI(`AuthApi`)로만 문서화돼 있다. 이번에도 `AuthApi`에 반영한다(열린 질문 3 결정)
  - 결과 문서 `docs/result/backend/S15P31A303-575-kakao-app-login.md`
- Jira: -609에 새 경로·요청·응답을 공유하는 댓글(내용 확인받은 뒤)

## 검증 — 단계 → 확인 방법

- 대상 테스트 → `./gradlew test --tests '*KakaoAuthClientTest' --tests '*AuthServiceTest' --tests '*AuthControllerTest' --tests '*KakaoLoginTransactionBoundaryTest'`
- 전체 검사 → `backend/README.md`의 검사 명령(checkstyle·NullAway·전체 테스트, Testcontainers)
- OpenAPI 문서 → `OpenApiDocumentationTest` 통과, 새 경로가 문서에 나오는지
- 실제 카카오 호출 → 자동 검사에서는 하지 않는다. -609 개발 빌드에서 받은 실제 토큰으로 개발 서버에 요청해 확인하고 결과 문서에 적는다. 하지 못하면 미확인으로 남긴다

## 하지 않을 것

- FE 네이티브 SDK 연동, 카카오 콘솔의 키 해시 등록(-609)
- 기존 인가 코드 로그인의 요청·응답·동작 변경
- 카카오 액세스 토큰 저장, 카카오 로그아웃·연결 끊기
- 서버 `.env`에 실제 `KAKAO_APP_ID` 값 넣기(배포 담당자가 한다. 결과 문서와 MR에 필요하다고 적는다)

## 열린 질문

1. ~~경로~~ → **결정(사용자 확인): 새 경로 `POST /api/auth/kakao/token-login`.** 기존 `/api/auth/kakao/login`은 그대로 둔다.
2. ~~`KAKAO_APP_ID`가 비었을 때~~ → **결정(사용자 확인): 필수 환경 변수.** 기본값 없이 `${KAKAO_APP_ID}`로 두어 없으면 서버가 뜨지 않는다. 사용자가 서버 `/opt/oinkoink/env/backend.env`에 값을 먼저 넣는다.
3. ~~API 명세~~ → **결정(사용자 확인): OpenAPI(`AuthApi`, Swagger)로 반영**하고 -609에 댓글로 공유한다. `notice-analysis-api.md`에는 인증 절을 만들지 않는다.
