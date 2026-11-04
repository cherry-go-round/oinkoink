# S15P31A303-399 — 아이디·비밀번호 로그인과 테스트 계정 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-399](https://ssafy.atlassian.net/browse/S15P31A303-399)
- 브랜치: `feat/S15P31A303-399-id-password-login` (origin/develop `88e2c88`에서 새로 만듦)
- 완료 기준:
  - [ ] 아이디·비밀번호 로그인 API (성공 → 토큰 + 온보딩 완료 여부 / 실패 → 401)
  - [ ] 테스트 계정이 DB에 들어 있고 그 계정으로 로그인된다
  - [ ] 시작 화면에서 아이디·비밀번호로 로그인해 다음 화면으로 이동한다
  - [ ] 테스트 작성·통과

크기: 보통(SP 2). 다만 DB 마이그레이션·인증 코드를 바꾸므로 머지 전 DB 담당자 승인이 필요하다. 영향 범위: backend(주), frontend(시작 화면).

## 왜 필요한가

카카오 계정·카카오 앱 설정 없이도 시연·테스트할 수 있어야 한다. 회원가입은 만들지 않고, 미리 넣어 둔 테스트 계정으로만 아이디·비밀번호 로그인을 한다.

## 결정

1. **DB**: `housing.member`에 `login_id varchar(64)`(UNIQUE, NULL 허용)·`password_hash varchar(100)`(NULL 허용)를 추가한다. 둘은 함께 있거나 함께 없어야 한다(CHECK). 기존 카카오 회원은 둘 다 NULL로 영향이 없다.
2. **테스트 계정**: 같은 Flyway 파일에서 INSERT한다(사용자 결정: 배포 DB에도 들어감). 추가 요청(11/04)으로 QA용 계정 `qx15`~`qx12`을 새 Flyway 파일(`V202611041030__seed_qa_test_accounts.sql`)로 더한다. 앞 파일은 로컬 DB에 이미 적용되어 고치지 않는다. `kakao_subject`가 NOT NULL·UNIQUE라 `test-login:<login_id>` 같은 가짜 값을 넣는다. 민감정보 동의 컬럼은 현재 약관 버전과 `clock_timestamp()`로 채운다. 비밀번호는 BCrypt 해시만 넣는다.
3. **비밀번호 확인**: `spring-boot-starter-security`에 이미 있는 `BCryptPasswordEncoder`를 쓴다. 의존성을 추가하지 않는다.
4. **API**: `POST /api/auth/login` `{ loginId, password, deviceId? }` → `TokenResponse`에 `onboardingCompleted`를 더한 응답. 아이디가 없거나 비밀번호가 틀리면 똑같이 401 `LOGIN_FAILED`(어느 쪽이 틀렸는지 알리지 않음). `/api/auth/**`라 이미 공개 경로다.
   - 응답은 카카오 로그인의 `KakaoLoginResponse.authenticated(...)`를 그대로 써서 FE가 같은 처리(토큰 저장·온보딩 분기)를 재사용한다.
5. **FE**: 시작 화면(H0)의 소개 문구 아래에 아이디·비밀번호 입력칸(`TextInput`, 비밀번호는 `secureTextEntry`)과 "로그인" 버튼을 넣는다. 성공하면 `AuthProvider`가 로그인 상태로 바꾸고 루트 레이아웃이 Home/온보딩으로 옮긴다. 실패하면 버튼 위 오류 문구에 서버 메시지를 보여 준다. "시작하기"·카카오 로그인 링크는 그대로 둔다.

## 할 일 — 파일 단위

### backend

- `src/main/resources/db/migration/V202611040900__add_member_login_credentials.sql`(시각은 작성 시점으로): 컬럼·UNIQUE·CHECK·COMMENT 추가, 테스트 계정 INSERT. 권한은 기존 회원 테이블 GRANT로 충분하다.
- `domain/member/domain/entity/Member.java`: `loginId`·`passwordHash` 매핑(읽기만).
- `domain/member/infrastructure/persistence/MemberRepository.java`: `findByLoginId`.
- `domain/member/application/dto/request/PasswordLoginRequest.java`: `@NotBlank loginId`, `@NotBlank password`, `@Nullable deviceId`.
- `domain/member/application/PasswordLoginFailedException.java`.
- `domain/member/application/AuthService.java`: `passwordLogin` — 회원 조회·`matches` 확인 후 기존 `authenticatedResponse` 재사용.
- `global/config/SecurityConfig.java`: `PasswordEncoder` 빈(BCrypt).
- `domain/member/presentation/AuthApi.java`·`AuthController.java`: `POST /api/auth/login` 추가·문서화.
- `domain/member/presentation/AuthExceptionHandler.java`: `LOGIN_FAILED` 401.
- 테스트: `AuthServiceTest`(성공·온보딩 여부, 아이디 없음, 비밀번호 틀림, 비밀번호 없는 카카오 회원), `AuthControllerTest`(응답 형식·401·입력 검증 400). 마이그레이션은 기존 `FlywayMigrationTest`·Testcontainers 통과로 확인하고, 테스트 계정 행으로 실제 로그인되는지 통합 테스트 1건을 둔다.

### frontend

- `src/features/auth/types.ts`: `PasswordLoginRequest`.
- `src/features/auth/api.ts`: `loginWithPassword`.
- `src/features/auth/AuthProvider.tsx`: `loginWithPassword` 추가. 토큰 저장·온보딩 분기는 카카오 로그인과 같은 코드를 쓴다.
- `src/features/auth/screens/StartScreen.tsx`: 입력칸 2개·로그인 버튼·오류 문구. 둘 중 하나라도 비면 버튼 비활성.
- mock 모드: `api/mocks`에 `/auth/login` 응답(기존 `member` 시나리오) 추가.

### 문서

- `backend/src/main/resources/db/migration/README.md`: 테스트 계정 항목(아이디, 넣은 파일).
- `docs/result/backend/S15P31A303-399-id-password-login.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- BE 테스트 → `./gradlew test` 전체 통과.
- BE 스타일 → `./gradlew checkstyleMain checkstyleTest` 경고 0.
- FE 검사 → `package.json`에 정의된 lint·타입 검사·테스트 스크립트를 확인해 실행.
- 실제 동작 → 로컬 `docker compose up`(또는 backend 단독 실행) 후 웹 번들에서 테스트 계정으로 로그인해 Home/온보딩으로 이동하는지 브라우저로 확인. 틀린 비밀번호로 오류 문구 확인.

## 하지 않을 것

- 아이디·비밀번호 회원가입, 비밀번호 변경·찾기, 로그인 시도 횟수 제한
- 카카오 로그인 흐름 변경, 시작 화면의 "시작하기"·카카오 링크 제거
- 테스트 계정의 프로필(온보딩 답) 채우기

## 열린 질문

1. **테스트 계정 수·상태**: 온보딩 미완료 계정 1개(`qx001`)만 넣을까요? (추천) `profile_completed_at`만 채운 "완료" 계정은 프로필이 비어 있어 Home·판정 화면이 실제 사용자와 다르게 보일 수 있습니다.
2. **테스트 비밀번호 기록 위치**: 배포 DB에도 들어가는 계정이라 비밀번호 원문을 저장소 문서에 적으면 누구나 로그인할 수 있습니다. 원문은 migration README에 적을까요, 아니면 팀에만 따로 공유할까요? (추천: 시연용이라 README에 적되, 계정에 개인정보를 넣지 않음)
