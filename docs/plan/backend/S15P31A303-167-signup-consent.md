# S15P31A303-167 — 회원가입·약관·민감정보 동의 저장 API

## 티켓·완료 기준

- 티켓: [S15P31A303-167](https://ssafy.atlassian.net/browse/S15P31A303-167)
- 브랜치: `feat/S15P31A303-167-signup-consent` (origin/develop `104ab02`에서 새로 만듦. 기존 작업 트리의 미커밋 변경을 건드리지 않으려고 worktree `.claude/worktrees/S15P31A303-167`에서 작업한다)
- 완료 기준:
  - [ ] 회원가입 API (동의 항목·시각·약관 버전 저장)
  - [ ] 필수 동의 누락 시 가입 미완료
  - [ ] 중복 가입 방지
  - [ ] 동의 내역 조회 API
  - [ ] 테스트 작성·통과
  - [ ] FE H2 화면이 실 API로 동작 → FE 연동(-322)이 필요해 이 MR만으로는 충족하지 않는다. 결과 문서에 남긴다

크기: 큼(SP 2). DB 마이그레이션(새 테이블·GRANT)과 인증 흐름(`global/security`의 `JwtProvider`)을 함께 바꾼다.

## 왜 필요한가

-166으로 카카오 로그인은 되지만, 신규 사용자는 `SIGNUP_REQUIRED`와 가입용 임시 토큰만 받고 계정을 만들 수 없다. `member` 행이 없으면 -281(온보딩 프로필)을 비롯한 회원 API를 쓸 수 없다. 가입 때 약관·민감정보 동의를 받아 근거를 남기고(결정 21), 11-1 화면에서 동의 내역을 다시 보여 준다.

## 현재 상태 (확인한 사실)

- `housing.member`에 동의 관련 컬럼은 `sensitive_consent_version`·`sensitive_consented_at`(둘 다 NOT NULL)뿐이다. 약관 항목별 동의를 저장할 테이블은 없다.
- `Member` 엔티티는 `member_id`·`kakao_subject`·`profile_completed_at`만 매핑한다. `profile_json`·`history_awareness` 등은 DB 기본값이 있어 INSERT에서 빼도 된다.
- `JwtProvider.issueSignupToken(kakaoSubject)`은 있지만, 가입용 토큰을 검증하는 메서드는 없다.
- `/api/auth/**`는 이미 공개 경로다. 인증 주체(principal)는 `Long memberId`다.
- 회원·프로필이 없으면 판정은 이미 `NOT_EVALUATED`를 돌려준다(`NoticeAssessmentService`). 가입 직후에는 `profile_completed_at`을 NULL로 두기만 하면 된다.
- FE(-193)는 목으로 동작한다. 약관 3개(`service`·`privacy`·`sensitive`)는 모두 필수이고, 임시 요청 형식은 `SignupRequest { signupToken, agreedTermIds }`, 임시 응답 형식은 `TokenResponse`다.

## 결정(제안)

1. **약관 항목 목록은 서버 코드에 둔다.** enum `TermType`에 `SERVICE`("service", 서비스 이용약관), `PRIVACY`("privacy", 개인정보 수집·이용), `SENSITIVE`("sensitive", 민감정보 수집·이용)를 두고, 항목마다 필수 여부와 현재 버전을 지정한다. 클라이언트는 동의한 항목 id만 보내고, 버전·시각은 서버가 정한다(클라이언트가 보낸 버전은 믿지 않는다). 버전 값은 열린 질문 2.
2. **항목별 동의는 새 테이블 `housing.member_term_agreement`에 저장한다.** 컬럼: `member_term_agreement_id`(identity PK), `member_id`(FK, ON DELETE CASCADE, -248 계정 삭제 시 함께 삭제), `term_code`(CHECK `SERVICE`/`PRIVACY`/`SENSITIVE`), `term_version`, `agreed`(boolean), `decided_at`, `created_at`. UNIQUE(`member_id`, `term_code`, `term_version`). `backend`에 SELECT·INSERT·UPDATE·DELETE를 GRANT한다(열린 질문 1).
3. **`member.sensitive_consent_*`도 함께 채운다.** NOT NULL이므로 `SENSITIVE` 항목의 버전과 동의 시각을 그대로 넣는다. 두 곳의 값이 같은 트랜잭션에서 저장된다.
4. **필수 항목이 빠지면 400 `REQUIRED_TERMS_NOT_AGREED`로 거부한다.** 이때 회원 행도, 동의 행도 만들지 않는다. 모르는 항목 id → 400 `VALIDATION_FAILED`. 가입용 토큰 없음·만료·위조, 또는 Access 토큰을 보낸 경우 → 401 `SIGNUP_TOKEN_INVALID`.
5. **중복 가입은 멱등으로 처리한다.** 같은 `kakao_subject`의 회원이 이미 있으면 새로 만들지 않고, 기존 회원으로 토큰을 발급한다. 이때 동의 내역은 바꾸지 않는다. 동시에 들어온 요청은 `uq_member__kakao_subject` 위반을 잡아 기존 회원을 다시 조회한다. 그래서 요청을 재시도해도 계정은 하나다(열린 질문 3).
6. **가입 응답은 기존 `TokenResponse`(`accessToken`, `refreshToken`)를 그대로 쓴다.** 가입 직후에는 항상 온보딩 미완료라 따로 표시하지 않는다. FE 임시 계약과 같아서 -322의 수정이 줄어든다.

## API (초안)

| 메서드·주소 | 인증 | 요청 | 응답 |
| --- | --- | --- | --- |
| `POST /api/auth/signup` | 공개(가입용 토큰) | `{ "signupToken", "agreedTermIds": ["service","privacy","sensitive"], "deviceId"? }` | `ApiResponse<TokenResponse>` |
| `GET /api/members/me/term-agreements` | Access 토큰 | 없음 | `ApiResponse<List<{ termId, title, required, version, agreed, decidedAt }>>` |

## 할 일 — 파일 단위

경로의 `…`은 `backend/src/main/java/com/oinkoink`이다.

- `backend/src/main/resources/db/migration/V<작성 시각>__create_member_term_agreement.sql`: 새 테이블, 제약, COMMENT, 인덱스(`member_id`), GRANT. 기존 `refresh_token` 마이그레이션과 같은 형식으로 쓴다.
- `…/domain/member/domain/TermType.java`: 약관 항목 enum(id·제목·필수 여부·현재 버전). id 문자열을 enum으로 바꾸는 메서드를 둔다.
- `…/domain/member/domain/entity/Member.java`: `sensitive_consent_version`·`sensitive_consented_at` 매핑과 가입용 생성 메서드를 추가한다.
- `…/domain/member/domain/entity/MemberTermAgreement.java`: 새 엔티티.
- `…/domain/member/infrastructure/persistence/MemberTermAgreementRepository.java`: 회원별 조회.
- `…/global/security/JwtProvider.java`: `parseKakaoSubject(signupToken)`를 추가한다. `type=signup`만 받는다.
- `…/domain/member/application/AuthService.java`: `signup(SignupRequest)`를 추가한다. 토큰 검증 → 필수 동의 확인 → 회원·동의 저장(중복이면 기존 회원) → 토큰 발급. 기존 `issueRefreshToken`을 재사용한다.
- `…/domain/member/application/MemberSignupWriter.java`(필요한 경우): 회원 INSERT를 별도 트랜잭션으로 분리한다. UNIQUE 위반으로 트랜잭션이 깨져도 다시 조회할 수 있게 하기 위해서다. 구현할 때 더 단순한 방법이 있으면 그쪽을 쓰고 결과 문서에 남긴다.
- `…/domain/member/application/TermAgreementService.java`: 내 동의 내역 조회.
- `…/domain/member/application/InvalidSignupTokenException.java`, `RequiredTermsNotAgreedException.java`, `UnknownTermException.java`: 업무 예외.
- `…/domain/member/application/dto/request/SignupRequest.java`, `dto/response/TermAgreementResponse.java`: 요청·응답 record.
- `…/domain/member/presentation/AuthApi.java`, `AuthController.java`: 가입 API와 Swagger 설명.
- `…/domain/member/presentation/AuthExceptionHandler.java`: 새 예외를 400·401로 바꾼다.
- `…/domain/member/presentation/MemberApi.java`, `MemberController.java`: 동의 내역 조회(`@AuthenticationPrincipal Long memberId`).
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: 새 테이블을 권한 분류에 추가한다.
- `backend/src/main/resources/db/migration/README.md`: 계정·권한 절에 새 테이블을 적는다.
- `backend/src/main/java/com/oinkoink/domain/README.md`: member 모듈의 주요 클래스·구현 상태를 갱신한다.
- 테스트
  - `JwtProviderTest`: 가입용 토큰 정상 해석, Access 토큰·만료·위조 거부.
  - `AuthServiceTest`: 정상 가입(회원·동의 3건·민감정보 컬럼), 필수 누락 시 저장 없음, 모르는 id, 무효 토큰, 이미 가입된 회원에게 토큰 발급(동의 내역은 바뀌지 않음).
  - `AuthControllerTest`: 응답 형식과 400·401 오류 형식.
  - `SignupIntegrationTest`(Testcontainers): 실제 DB에 저장되는지, 같은 계정으로 두 번 가입해도 회원이 1명인지, 동의 내역 응답, 토큰 없이 요청하면 401인지 확인한다(동의 내역 API는 별도 Controller 테스트 대신 여기서 본다).

## 검증 — 단계 → 확인 방법

- 단위·통합 테스트 → `./gradlew test` 전체 통과(Testcontainers로 마이그레이션·권한 포함).
- 코드 스타일 → `./gradlew checkstyleMain checkstyleTest` 경고 0.
- 수동 확인 → 로컬에서 `bootTestRun`으로 띄우고, 테스트에서 발급한 가입용 토큰으로 Swagger에서 가입 → 동의 내역 조회. 실제 카카오 연동까지는 확인하지 않고, 확인하지 못한 것은 결과 문서에 적는다.

## 하지 않을 것

- FE `api.ts`·`types.ts`의 실제 API 연동(-322)
- 약관 본문 제공, 약관 개정 시 재동의 흐름, 선택 약관(마케팅 등) 추가
- 동의 철회 API(철회 = 계정 삭제 -248)
- 온보딩 프로필 저장(-281)
- 카카오 연결 끊기(unlink)

## 열린 질문

없음. 사용자 확인 결과(2026-11-03):

1. 새 테이블 `member_term_agreement`를 만든다. DB 변경이라 MR에서 DB 담당자 승인을 받는다.
2. 회원약관 동의 대장에 정해진 버전이 없다. FE와 같은 3개 항목에 시행일 형식 `2026-11-01`을 버전으로 쓴다. 대장이 정리되면 enum 값만 바꾼다.
3. 이미 가입된 카카오 계정의 가입 요청은 기존 회원으로 토큰을 발급한다(동의 내역은 바꾸지 않음).
4. 동의 내역 조회는 약관 본문 보기가 아니라 "내가 어떤 약관 몇 버전에 언제 동의했는지"를 돌려주는 API다. 약관 본문은 범위 밖이다. 주소는 `GET /api/members/me/term-agreements`로 한다.
5. 기존 작업 트리는 그대로 두고 worktree에서 진행한다.
