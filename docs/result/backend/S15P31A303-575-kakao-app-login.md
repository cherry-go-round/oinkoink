# S15P31A303-575 — [BE][COM·FUT] 카카오톡 앱 로그인(SDK 액세스 토큰) API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-575
- 브랜치: `feat/S15P31A303-575-kakao-app-login` (origin/develop `ec60586c`에서 분리)
- 계획서: [S15P31A303-575-kakao-app-login.md](../../plan/backend/S15P31A303-575-kakao-app-login.md)
- 한 줄 요약: 앱이 카카오 SDK로 받은 액세스 토큰으로 로그인하는 `POST /api/auth/kakao/token-login`을 추가했다. 카카오 토큰 정보로 토큰이 우리 앱의 것인지(`app_id`) 확인한 뒤, 기존 카카오 로그인과 같은 가입·로그인 분기를 탄다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `member/presentation/api/AuthApi.java` | 새 경로 `POST /api/auth/kakao/token-login`과 Swagger 설명(401 응답 포함) |
| `member/presentation/dto/KakaoTokenLoginRequest.java`(새) | `accessToken`(필수), `deviceId`(선택). `toString`에서 토큰을 가린다 |
| `member/presentation/AuthController.java` | 새 경로 실행 |
| `member/application/AuthService.java` | `kakaoTokenLogin` 추가. 회원 분기(`loginByKakaoSubject`)와 카카오 실패 분류(`callKakao`)를 인가 코드 로그인과 함께 쓴다 |
| `member/infrastructure/client/KakaoAuthClient.java` | `fetchKakaoSubjectByAccessToken`: 토큰 정보 조회, 앱 ID 비교, 회원 번호 반환 |
| `member/infrastructure/client/dto/KakaoTokenInfoResponse.java`(새) | 카카오 토큰 정보 응답 계약(`id`, `app_id`) |
| `member/infrastructure/config/KakaoProperties.java` | `tokenInfoUri`, `appId` 추가 |
| `application.yml` | `token-info-uri`(기본 `https://kapi.kakao.com/v1/user/access_token_info`), `app-id: ${KAKAO_APP_ID}`(기본값 없음) |
| `KakaoApiException`, `KakaoLoginFailedException` | 설명·메시지가 인가 코드뿐 아니라 액세스 토큰도 가리키게 고침. 응답 코드(`KAKAO_LOGIN_FAILED`, 401)는 그대로 |
| `compose.yaml`, `.env.example`, `infra/deploy/README.md` | `KAKAO_APP_ID` 전달·안내·환경 변수 표 |
| `backend/.../domain/README.md` | member 모듈 구현 목록에 -575 추가 |

기존 `POST /api/auth/kakao/login`의 요청·응답·동작은 바꾸지 않았다.

## 3. 코드

### 검증 순서

1. `GET {token-info-uri}`에 `Authorization: Bearer {accessToken}`으로 토큰 정보를 조회한다.
2. 카카오 응답 401(오류 코드 -401, 만료·무효 토큰) → `INVALID_GRANT` → `KakaoLoginFailedException`(401).
3. 그 밖의 비정상 응답·연결 실패·본문 오류·`id`/`app_id` 없음 → `UNAVAILABLE` → `AuthProviderUnavailableException`(503).
4. `app_id`가 설정의 앱 ID와 다르면 `INVALID_GRANT`(401). 다른 카카오 앱에서 받은 토큰으로 그 사람 계정에 로그인하는 것을 막는다.
5. 같으면 응답의 `id`를 카카오 회원 번호로 쓴다. 토큰 정보 응답에 회원 번호가 있어 `/v2/user/me`는 다시 부르지 않는다.
6. 이후는 인가 코드 로그인과 같다. 회원이 있으면 Access·Refresh 토큰과 온보딩 완료 여부, 없으면 가입용 임시 토큰.

카카오 API 계약은 공식 문서(developers.kakao.com → 카카오 로그인 REST API "토큰 정보 보기", REST API 레퍼런스의 오류 코드 표)에서 확인했다. 경로·메서드와 오류 코드 표(-401은 HTTP 401)는 원문으로 확인했다. 응답 필드 이름(`id`, `expires_in`, `app_id`)은 문서 요약으로 확인해, 실제 토큰으로 한 번 더 확인해야 한다(5절).

### 선택 이유

- **새 경로**: 기존 요청을 넓히면 `authorizationCode`의 `@NotBlank`를 풀고 "둘 중 하나" 검증을 넣어야 한다. 기존 웹 로그인 계약을 건드리지 않으려고 경로를 나눴다(사용자 결정).
- **`KAKAO_APP_ID` 필수**: 기본값 없이 두어 설정이 빠지면 서버가 시작하지 않는다. 앱 ID 비교 없이 토큰 로그인이 열리는 상태를 만들지 않는다(사용자 결정). `appId`는 `long`이라 숫자가 아닌 값도 시작 때 걸린다.
- **트랜잭션 경계**: `kakaoTokenLogin`도 메서드 트랜잭션을 두지 않아, 카카오 응답을 기다리는 동안 DB 커넥션을 잡지 않는다(-471과 같은 방식).
- **분기 공유**: 회원 조회·토큰 발급·가입 토큰 분기(`loginByKakaoSubject`)와 카카오 실패 분류(`callKakao`)를 두 로그인이 같이 쓴다. 두 로그인의 결과 규칙이 같다는 완료 기준을 코드 한 곳에서 지킨다.

### 가독성 검토

- 새 메서드는 기존 `fetchSubject`·`post`와 같은 `exchange` 패턴과 예외 분류를 따라, 인가 코드 경로를 아는 사람이 같은 순서로 읽을 수 있다.
- `AuthService`는 두 로그인이 "회원 번호를 얻는 방법"만 다르고 나머지는 같다는 것이 메서드 두 줄로 드러난다.
- 한계: `KakaoApiException.Reason.INVALID_GRANT`라는 이름은 OAuth 인가 코드 용어인데, 이제 액세스 토큰 거부와 다른 앱 토큰도 뜻한다. 이름을 바꾸면 기존 코드·테스트가 넓게 바뀌어 Javadoc 설명만 고쳤다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*KakaoAuthClientTest' --tests '*AuthServiceTest' --tests '*AuthControllerTest' --tests '*KakaoLoginTransactionBoundaryTest' --tests '*OpenApiDocumentationTest' --tests '*SecurityConfigTest'` | 78개 중 1개 실패: `OpenApiDocumentationTest`의 경로 수(62 → 63). 새 경로 때문이라 기대값과 새 경로 summary 확인을 추가했다 |
| `./gradlew build` (1차) | 실패: `checkstyleTest` 줄 길이 경고 2건(`KakaoAuthClientTest` 53·54행). 줄을 나눠 고쳤다 |
| `./gradlew build` (2차) | 성공(exit 0). checkstyle·NullAway 컴파일·전체 테스트 1,287개 통과(실패·오류·건너뜀 0, 테스트 결과 XML 134개 합계) |

추가한 테스트:

- `KakaoAuthClientTest`(가짜 카카오 서버): 우리 앱 토큰 → 회원 번호와 `Bearer` 헤더, 다른 앱 토큰 → `INVALID_GRANT`, 만료 토큰(401) → `INVALID_GRANT`, 카카오 500 → `UNAVAILABLE`
- `AuthServiceTest`: 토큰 로그인 신규(가입 필요, Refresh 토큰 저장 없음)·기존(토큰·온보딩 여부·기기 ID)·거부(401 예외)·장애(503 예외)
- `AuthControllerTest`: 새 경로 기존 회원·신규 응답 JSON, 빈 `accessToken` 검증 오류, 로그인 실패 401 `KAKAO_LOGIN_FAILED`
- `KakaoLoginTransactionBoundaryTest`: 토큰 정보 조회 중 트랜잭션 없음(실제 Spring 프록시, Testcontainers)
- 기존 인가 코드 로그인 테스트는 고치지 않고 그대로 통과했다

- 생략·실행 불가 항목과 이유: 실제 카카오 토큰으로 개발 서버에 요청하는 확인은 하지 못했다. FE(-609) 개발 빌드가 아직 없고, 서버에 `KAKAO_APP_ID`도 아직 없다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `ec60586c`에서 분리했다. 검사 뒤 `git fetch`로 보니 develop이 `115826f9`(-549 머지)로 바뀌었고, 바뀐 파일은 `ai/`와 -549 문서 6개뿐이라 이 변경과 겹치지 않는다. 커밋 뒤 MR 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - "FE-BE API 명세 반영": Swagger(`AuthApi`)에는 반영했다. -609에 공유하는 댓글은 아직 남기지 않았다(내용 확인 뒤 남긴다).
- 남은 작업·위험
  - **배포 전 필수**: 서버 `/opt/oinkoink/env/backend.env`에 `KAKAO_APP_ID`(카카오 콘솔의 숫자 앱 ID)를 머지 **전에** 넣어야 한다. 2026-11-09 사용자가 넣었다고 알렸다(AI는 서버를 직접 확인하지 않았다). 없으면 백엔드가 뜨지 않아 배포가 이전 버전으로 되돌아간다. 값이 틀리면 서버는 뜨지만 토큰 로그인이 모두 401이 된다.
  - **로컬 Docker**: 머지 뒤에는 루트 `.env`에 `KAKAO_APP_ID`가 없으면 `docker compose up`이 멈춘다. 팀에 알려야 한다.
  - 실제 카카오 토큰으로 응답 필드(`app_id`)와 401 동작을 확인하는 일은 -609 개발 빌드가 나온 뒤에 한다.
- 전달 상태: 커밋·push·MR 전. 커밋은 확인받은 뒤 한다.
