# S15P31A303-167 — [BE][COM] 회원가입·약관·민감정보 동의 저장 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-167
- 브랜치: `feat/S15P31A303-167-signup-consent` (origin/develop `104ab02`에서 만듦, worktree `.claude/worktrees/S15P31A303-167`)
- 계획서: [docs/plan/backend/S15P31A303-167-signup-consent.md](../../plan/backend/S15P31A303-167-signup-consent.md)
- 한 줄 요약: 가입용 임시 토큰과 약관 동의로 회원을 만들고 토큰을 발급하는 `POST /api/auth/signup`, 내 약관 동의 내역 `GET /api/members/me/term-agreements`, 동의 내역 테이블 `housing.member_term_agreement`를 추가했다. origin/develop `f03b038`로 rebase한 뒤 `./gradlew build` 통과(테스트 292개).

## 2. 구조

- DB
  - `backend/src/main/resources/db/migration/V202611030930__create_member_term_agreement.sql`: `housing.member_term_agreement` 생성(항목 코드 CHECK, `(member_id, term_code, term_version)` UNIQUE, 회원 FK ON DELETE CASCADE) + `backend` 전용 GRANT.
  - `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: 새 테이블의 기대 권한 추가.
  - `backend/src/main/resources/db/migration/README.md`: 계정·권한 절에 회원 업무 전용 테이블(`refresh_token`·`member_term_agreement`) 설명 추가.
- member 도메인(`backend/src/main/java/com/oinkoink/domain/member`)
  - `domain/TermType.java`(새 패키지, `@NullMarked`): 약관 항목 3개(id·제목·필수·현재 버전)와 필수 누락 판단.
  - `domain/entity/Member.java`: 민감정보 동의 컬럼 매핑과 가입용 생성자 추가.
  - `domain/entity/MemberTermAgreement.java`: 새 엔티티.
  - `infrastructure/persistence/MemberTermAgreementRepository.java`: 회원별 조회.
  - `application/AuthService.java`: `signup` 추가. `MemberSignupWriter`를 생성자로 받는다.
  - `application/MemberSignupWriter.java`: 회원·동의 내역 저장 트랜잭션.
  - `application/TermAgreementService.java`: 동의 내역 조회.
  - `application/InvalidSignupTokenException`·`RequiredTermsNotAgreedException`·`UnknownTermException`: 업무 예외.
  - `application/dto/request/SignupRequest.java`, `application/dto/response/TermAgreementResponse.java`.
  - `presentation/AuthApi`·`AuthController`: 가입 API. `AuthExceptionHandler`: 새 예외 3종의 HTTP 변환.
  - `presentation/MemberApi`·`MemberController`: 동의 내역 API.
  - `package-info.java`(application·presentation): 설명 문구 갱신.
- global
  - `global/security/JwtProvider.java`: 가입용 토큰 검증 `parseKakaoSubject` 추가. 토큰 용도 검사를 `parseClaims`로 묶어 Access 토큰 검증과 함께 쓴다.
- 문서
  - `backend/src/main/java/com/oinkoink/domain/README.md`: member 모듈 주요 클래스·구현 상태 갱신.
- 테스트
  - `AuthServiceTest`(가입 6개 추가), `AuthControllerTest`(가입 5개 추가), `JwtProviderTest`(가입용 토큰 3개 추가), `OpenApiDocumentationTest`(경로 수 16 → 18, 새 경로 확인), 새 `SignupIntegrationTest`(5개, Testcontainers).

## 3. 코드

### API 계약

| 메서드·주소 | 인증 | 요청 | 성공 응답 | 오류 |
| --- | --- | --- | --- | --- |
| `POST /api/auth/signup` | 공개(가입용 토큰) | `{ signupToken, agreedTermIds[], deviceId? }` | `{ accessToken, refreshToken }` | 400 `REQUIRED_TERMS_NOT_AGREED`·`VALIDATION_FAILED`, 401 `SIGNUP_TOKEN_INVALID` |
| `GET /api/members/me/term-agreements` | Access 토큰 | 없음 | `[{ termId, title, required, version, agreed, decidedAt }]` | 401 `UNAUTHORIZED`·`TOKEN_EXPIRED` |

요청·응답 모양은 FE(-193)가 목으로 쓰는 `SignupRequest { signupToken, agreedTermIds }` → `TokenResponse`와 같다. 약관 id(`service`·`privacy`·`sensitive`)도 FE `terms.ts`와 같다. 그래서 -322에서는 `api.ts`의 목 호출을 실제 호출로 바꾸기만 하면 된다.

### 결정과 이유

- **약관 목록과 버전은 서버가 정한다(`TermType`).** 클라이언트는 동의한 id만 보내고, 버전·시각은 서버가 채운다. 클라이언트가 보낸 버전을 저장하면 동의 근거가 될 수 없기 때문이다. 회원약관 동의 대장에 정해진 버전이 없어서, 시행일 형식 `2026-11-01`을 쓴다(사용자 확인). 약관을 개정하면 enum의 버전을 올리고, 항목을 더하면 DB CHECK 제약도 새 마이그레이션으로 바꾼다.
- **항목별 동의는 새 테이블에, 민감정보 동의는 `member`에도 남긴다.** `member.sensitive_consent_*`가 NOT NULL이라 회원을 만들 때 채워야 한다. 같은 버전·시각을 같은 트랜잭션에서 두 곳에 쓴다.
- **필수 누락 판단은 domain(`TermType.findMissingRequiredTerms`)에 두었다.** application은 토큰 검증 → id 변환 → 필수 확인 → 저장 → 토큰 발급 순서만 조율한다. 필수 확인이 저장보다 앞이라, 누락되면 회원도 동의 행도 생기지 않는다.
- **중복 가입은 멱등이다(사용자 확인).** 먼저 `kakao_subject`로 회원을 찾고, 있으면 그 회원으로 토큰을 발급한다. 이때 동의 내역은 바꾸지 않는다. 동시에 두 요청이 들어와 둘 다 "없음"을 보면, 늦은 쪽의 INSERT가 `uq_member__kakao_subject`에 걸린다. 회원 저장을 `MemberSignupWriter`라는 별도 빈의 트랜잭션으로 분리했으므로, 실패한 트랜잭션만 롤백되고 `AuthService`가 다시 조회해 먼저 저장된 회원으로 이어 간다. `AuthService.signup`에는 트랜잭션을 걸지 않았다. 롤백된 트랜잭션 안에서는 재조회가 불가능하기 때문이다(PostgreSQL은 오류 후 같은 트랜잭션의 쿼리를 거부한다).
- **가입용 토큰 검증은 `JwtProvider.parseKakaoSubject`.** `type=signup`만 받아서, Access 토큰으로 가입을 시도하면 401이다(통합 테스트로 확인). 만료와 위조를 구분하지 않고 모두 `SIGNUP_TOKEN_INVALID`로 돌려준다. FE는 두 경우 모두 카카오 로그인부터 다시 해야 하기 때문이다.
- **모르는 약관 id는 400 `VALIDATION_FAILED`.** Bean Validation에 약관 id 목록을 중복해서 적지 않으려고 `TermType.findById`로 변환하면서 판단한다.
- **동의 내역 정렬**: 가입 화면과 같은 약관 순서(enum 순서), 같은 약관 안에서는 결정 시각 순이다. 개정 후 같은 약관에 행이 여러 개 생겨도 순서가 정해진다.
- **동의 내역 API는 `MemberController`로 분리했다.** 인증 API(`/api/auth/**`)는 모두 공개 경로이고, 이 API는 Access 토큰이 필요하다. `SecurityConfig`의 공개 경로 정책을 바꾸지 않으려고 주소와 Controller를 나눴다.

### 가독성 검토

- `MemberTermAgreement`는 public 생성자 대신 `agree(memberId, termType, agreedAt)` 팩터리만 열었다. 호출부에서 `agreed=true`를 위치 인자로 넘기지 않아도 되고, 버전은 `termType`에서 꺼내서 버전과 약관이 어긋날 수 없다.
- `Member` 생성자의 인자 3개(`kakaoSubject`, `sensitiveConsentVersion`, `sensitiveConsentedAt`)는 문자열 두 개가 이웃해 있다. 호출부가 `MemberSignupWriter` 한 곳뿐이고, 거기서 `TermType.SENSITIVE.getCurrentVersion()`으로 의미를 드러내므로 별도 VO는 만들지 않았다. 호출부가 늘어나면 묶음을 다시 검토한다.
- `JwtProvider`는 두 parse 메서드가 같은 서명 검증·용도 검사를 하므로 `parseClaims(token, expectedType)`로 묶었다. 기존 `parseMemberId`의 동작과 예외 종류는 유지된다(기존 `JwtProviderTest` 통과로 확인).
- 남은 한계: `AuthService`가 로그인·가입·재발급·로그아웃을 모두 맡아 의존성이 6개다. 가입과 로그인이 Refresh 토큰 발급을 공유해서 이번에는 나누지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava` (NullAway 포함) | 성공 |
| `./gradlew checkstyleMain checkstyleTest` | 첫 실행에서 `MemberSignupWriter` 한 줄 길이 초과(121자) 1건 → 줄을 나눈 뒤 재실행해 경고 0 |
| `./gradlew test --tests AuthServiceTest --tests JwtProviderTest --tests AuthControllerTest` | 37개 통과(17·7·13). Docker 없이 실행 |
| `./gradlew build` (Docker 켠 뒤) | 테스트 286개 중 285개 통과, 1개 실패: `OpenApiDocumentationTest.generatedDocumentDescribesPublicApiContract`가 경로 수 15를 기대했으나 17(새 API 2개). `SignupIntegrationTest` 5개, `DbRolePermissionTest` 5개, `FlywayMigrationTest`, `SecurityConfigTest` 6개 통과 |
| `./gradlew test --tests OpenApiDocumentationTest` (경로 수 17로 수정, 새 경로 확인 추가) | 3개 통과 |
| `git rebase origin/develop` (`f03b038`) | 충돌 2곳 해결: `domain/README.md`(-357의 notice 행과 이번 member 행 모두 유지), `OpenApiDocumentationTest`(-357 선정 방식 1개 + 이번 2개 → 경로 수 18, -357의 A5 확인 유지). 마이그레이션 버전 `V202611030930`은 develop의 최신(`V202611021800`)보다 뒤 |
| `./gradlew build` (rebase 후) | 성공. 테스트 39개 클래스·292개 통과, 실패·건너뜀 0. checkstyle 포함 |

`SignupIntegrationTest`로 실제 DB·보안 필터에서 확인한 것:

- 가입하면 회원 1명, 민감정보 버전 `2026-11-01`, `profile_completed_at` NULL(온보딩 미완료 → 판정 `NOT_EVALUATED`)이다. 동의 내역 API가 3건을 약관 순서대로 돌려준다.
- 같은 계정으로 두 번 가입해도 회원 1명, 동의 행 3건이다.
- 민감정보 동의가 빠지면 400이고, 회원이 생기지 않는다.
- Access 토큰을 가입용 토큰으로 쓰면 401 `SIGNUP_TOKEN_INVALID`다.
- 토큰 없이 동의 내역을 조회하면 401이다.

- 생략·실행 불가 항목과 이유
  - 진짜 동시 요청(두 스레드)으로 UNIQUE 위반 경로를 재현하지는 않았다. 위반 시 다시 조회하는 분기는 `AuthServiceTest.signupRaceFallsBackToMemberSavedFirst`(모킹)로만 확인했다.
  - 실제 카카오 로그인 → 가입 연동은 확인하지 않았다. 가입용 토큰은 테스트에서 `JwtProvider`로 직접 발급했다.
- 최신 기준 브랜치 반영 여부: 반영함. 커밋 후 origin/develop `f03b038`(-357 A5 선정 방식 API, -370 문서 포함)로 rebase하고 `./gradlew build`를 다시 돌려 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - **FE H2 화면이 실 API로 동작**: FE 연동 티켓(-322)에서 `features/auth/api.ts`의 `signup`을 실제 호출로 바꿔야 한다. 계약은 FE 임시 타입과 같다.
- 남은 작업·위험
  - **DB 변경 승인**: 새 테이블·GRANT가 있어 MR에서 DB 담당자 승인이 필요하다. 머지 후에는 개발 서버 기동 시 Flyway가 적용한다.
  - **ADR**: 동의 내역을 별도 테이블로 저장한 결정을 ADR로 남길지 정해야 한다. 이번 MR에는 포함하지 않았다.
  - **약관 버전**: 회원약관 동의 대장에 버전이 정해지면 `TermType`의 버전 값을 맞춘다. 이미 저장된 행은 그대로 두고, 재동의 흐름은 별도 티켓이다.
  - **선택 약관·동의 철회**: 지금은 모든 약관이 필수라 `agreed=false` 행을 만들지 않는다. 선택 약관을 더할 때 거부 내역 저장 방식을 함께 정한다.
- 전달 상태: 로컬 커밋 3개(feat·test·docs), push·MR은 하지 않았다. 원래 작업 트리(`docs/S15P31A303-291-...`)의 미커밋 변경은 건드리지 않았다.
