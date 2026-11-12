# S15P31A303-436 — member 모듈에 패키지 배치·명칭 규칙 적용 (MR 3/5)

## 티켓·완료 기준

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436), 현재 진행 중. 담당자는 비어 있다.
- 브랜치: `refactor/S15P31A303-436-member-package-rules`. !271(notice, MR 2/5)의 끝 커밋 5616ce9에서 분리했다. !271은 자동 머지가 걸려 있다.
- 작업 크기: 큼. `member` main 파일 103개 가운데 26개를 옮기거나 이름을 바꾸고, 서비스 3개의 공개 메서드 10개의 시그니처를 바꾼다.
- 이 계획서의 범위: 티켓의 MR 다섯 개 중 세 번째다. 규칙은 첫 MR에서 정했고 여기서는 `member`에 적용한다. 규칙 문서와 ADR은 고치지 않는다.
- 순서 변경: 티켓은 세 번째를 `housingapplication`으로 적었다. 열려 있는 !270(S15P31A303-242, 신청 기록 수정·삭제)이 `housingapplication` main 파일 11개를 고치고 있어, 겹치지 않는 `member`를 먼저 한다. `housingapplication`과 `judgment`는 !270이 머지된 뒤에 한다.
- 이 MR에서 채우는 완료 기준(티켓):
  - [ ] ArchUnit 배치·명칭 규칙의 적용 모듈에 `member` 추가, 통과
  - [ ] ArchUnit 동결 목록에 새 항목 없음
  - [ ] 전체 테스트 통과, OpenAPI·JSON 변화 없음
- 이 MR에서 채우지 않는 기준: `housingapplication`·`judgment` 적용, `HomeApplications*` 이름 변경, MR 다섯 개 머지.

## 왜 필요한가

`member`는 요청 DTO를 application에 두고 서비스가 그대로 받는 모듈이다. ADR 0014가 버린 방식이 그대로 남아 있다. 적용 모듈에 `member`를 넣고 `PackagePlacementRulesTest`를 돌리면 아래처럼 실패한다(5616ce9 기준).

| 규칙 | 내용 | 위반 |
| --- | --- | --- |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | 12 |
| P4 | application의 `*Request`는 모두 `*ServiceRequest`다 | 9 |
| P7 | `*Api`는 `presentation.api`에 있다 | 4 |
| P8 | `presentation` 루트는 `io.swagger`를 참조하지 않는다 | 227(애너테이션 참조 수) |

## 할 일 — 파일 단위

경로의 `M`은 `backend/src/main/java/com/oinkoink/domain/member`, `T`는 `backend/src/test/java/com/oinkoink`다.

### 1. 요청 DTO를 presentation으로 옮기고 서비스 입력을 바꾼다

- `M/application/dto/request/`의 요청 DTO 9개를 `M/presentation/dto/`(새 패키지)로 옮긴다. 검증 애너테이션, 비밀번호를 가리는 `toString()`, `CredentialSignupRequest`의 패턴 상수는 그대로 둔다.
- 서비스는 요청 DTO 대신 값이나 서비스 입력을 받는다. 기준은 "중첩 타입이 없고 값이 네 개 이하이면 Controller가 꺼내 넘긴다"로 잡았다.

| 서비스 메서드 | 지금 받는 것 | 바꾼 뒤 |
| --- | --- | --- |
| `AuthService.kakaoLogin` | `KakaoLoginRequest` | `authorizationCode`, `redirectUri`, `deviceId` |
| `AuthService.passwordLogin` | `PasswordLoginRequest` | `loginId`, `password`, `deviceId` |
| `AuthService.signup` | `SignupRequest` | `signupToken`, `agreedTermIds`, `deviceId` |
| `AuthService.register` | `CredentialSignupRequest` | `loginId`, `password`, `agreedTermIds`, `deviceId` |
| `AuthService.refresh` | `TokenRefreshRequest` | `refreshToken` |
| `AuthService.logout` | `LogoutRequest` | `refreshToken` |
| `HouseholdMemberService.createHouseholdMember` | `memberId`, `HouseholdMemberRequest` | `memberId`, `HouseholdMemberServiceRequest` |
| `HouseholdMemberService.updateHouseholdMember` | 위와 같은 요청 | 요청 자리에 `HouseholdMemberServiceRequest` |
| `HouseholdMemberService.addChild` | `memberId`, `ChildAddRequest` | `memberId`, `birthDate`, `isResidentTogether` |
| `OnboardingService.saveOnboardingStep` | `memberId`, `step`, `OnboardingStepRequest` | `memberId`, `step`, `OnboardingStepServiceRequest` |

- `M/application/dto/request/HouseholdMemberServiceRequest.java` (새 파일): `relation`, `birthDate`, `isResidentTogether`와 중첩 record `DateAnswer`, `BooleanAnswer`를 가진다. `HouseholdMemberRequest.toServiceRequest()`가 옮겨 담고, 도메인 값으로 바꾸는 `toFields`는 서비스에 그대로 둔다. 처음에는 요청 DTO가 도메인 값 `HouseholdMember.Fields`를 만들어 넘기도록 적었는데, 구현하며 바꿨다. `Fields.of`가 값이 맞지 않으면 예외를 던지므로 변환을 Controller로 옮기면 예외 순서가 바뀐다. 없는 세대원에 잘못된 값을 보낼 때 지금은 404인데 400이 된다.
- `M/application/dto/request/OnboardingStepServiceRequest.java` (새 파일): `answers`, `children`과 중첩 record `AnswerInput`, `ChildInput`을 그대로 가진다. 검증 애너테이션은 넣지 않는다. `OnboardingStepRequest.toServiceRequest()`가 중첩 목록까지 옮겨 담는다. 답 변환에 문항 카탈로그가 필요해서 요청 DTO에서 도메인 값으로 바로 바꿀 수 없다.
- `M/application/ProfileAnswerInputs.java`, `M/application/OnboardingService.java`: `AnswerInput`, `ChildInput`의 import를 서비스 입력의 중첩 타입으로 바꾼다.
- `M/presentation/AuthController.java`, `HouseholdController.java`, `ProfileController.java`: 요청에서 값을 꺼내거나 `toFields()`·`toServiceRequest()`를 불러 서비스에 넘긴다.
- 비밀번호는 `String` 인자로 넘긴다. 서비스 입력 record를 만들지 않으므로 `toString()` 가림을 한 번 더 만들 필요가 없다.

### 2. application 하위 패키지와 이름

- `M/application/exception/` (새 패키지): application 루트의 예외 12개를 옮긴다.
- `M/application/MemberProfileQuery.java` → `MemberProfileQueryService.java`. 조회 전용 서비스(`@Service`)인데 이름이 조회 계약처럼 보인다. 쓰는 곳은 `judgment`의 `QuestionResolverFactory`, `MemberProfileSnapshotReader` 두 파일이다.
- `M/application/dto/response/`는 이미 규칙대로다. 옮길 것이 없다.

### 3. presentation 하위 패키지

- `M/presentation/api/` (새 패키지): `AuthApi`, `HouseholdApi`, `MemberApi`, `ProfileApi`를 옮긴다. 주석에 Controller를 가리키는 `{@link}`가 있으면 `{@code}`로 바꾼다.
- presentation 루트에 남는 것: Controller 4개, 예외 핸들러 3개.

### 4. 검사

- `T/architecture/PackagePlacementRulesTest.java`: `APPLIED_MODULES`에 `"member"`를 추가한다.
- 동결 목록(`backend/config/archunit/`)에는 `member` 클래스 이름이 없다. `DependencyRulesTest`가 그대로 통과하는지만 확인한다.

### 5. 테스트

- `T/domain/member/application/AuthServiceTest.java`(요청 DTO 사용 24곳), `KakaoLoginTransactionBoundaryTest.java`(2곳): 서비스 호출을 새 시그니처로 바꾼다. 단언은 고치지 않는다.
- `T/domain/member/presentation/AuthControllerTest.java`: 서비스 스텁의 인자 수를 새 시그니처에 맞춘다.
- 그 밖의 테스트: 옮긴 타입의 import만 바꾼다.

### 6. 문서

- `backend/src/main/java/com/oinkoink/domain/README.md`, `judgment/README.md`: `MemberProfileQuery` 이름.
- `docs/result/backend/S15P31A303-436-member-package-rules.md` (새 파일): 결과 문서.

### 커밋 단위(예정)

1. `refactor`: 코드 전체(요청 DTO 이동과 서비스 입력 변경, 예외·`*Api` 이동, 이름 변경)
2. `test`: 검사의 적용 모듈에 member 추가
3. `docs`: README의 이름 갱신
4. `docs`: 계획서와 결과 문서

## 검증 — 단계 → 확인 방법

- 전체 검사 → `./gradlew build` 성공. 테스트 애너테이션 수와 테스트 파일 수가 작업 전과 같다.
- 규칙 적용 → `./gradlew test --tests "*PackagePlacementRulesTest"` 통과(`APPLIED_MODULES`가 `preparation`, `notice`, `member`일 때).
- application이 요청 DTO를 모르는지 → `M/application`에서 `presentation`을 import하는 곳과 `Request`로 끝나는데 `ServiceRequest`가 아닌 타입을 검색해 0건인지 확인한다.
- 동결 목록 → `DependencyRulesTest` 통과. `backend/config/archunit/`에 변경이 없다.
- 공개 API → `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교한다. 요청·응답 클래스 이름을 바꾸지 않으므로 차이가 0건이어야 한다.
- JSON 응답과 입력 검증 → Controller 테스트가 단언 수정 없이 통과한다.
- 옮긴 파일 → 옮기기 전 내용과 대조해 package·import·이름 말고 달라진 파일을 가려낸다.

## 하지 않을 것

- 규칙 문서와 ADR 수정.
- `housingapplication`, `judgment` 적용. !270이 머지된 뒤 MR마다 계획서를 쓴다.
- 저장용 Repository(`infrastructure/persistence`) 정리. `MemberProfileRepository`는 읽기와 쓰기를 함께 해서 `*QueryRepository` 대상이 아니다.
- `domain/profile`의 예외 이동. P3는 application의 예외만 다룬다.
- 요청 필드, 검증 규칙, 응답, 서비스 로직 변경.
- 적용 모듈 목록 제거. 마지막 MR에서 한다.

## 열린 질문

1. **서비스에 값을 꺼내 넘기는 기준.** "중첩 타입이 없고 값이 네 개 이하"로 잡았다. 이 기준이면 `AuthService.register`가 값 네 개(`loginId`, `password`, `agreedTermIds`, `deviceId`)를 받는다. 값 세 개까지만 꺼내 넘기려면 `register`만 `CredentialSignupServiceRequest`를 받게 되고, 비밀번호를 가리는 `toString()`을 그 record에도 넣어야 한다.
2. **!270과 겹치는 한 파일.** !270이 `judgment`의 `MemberProfileSnapshotReader`를 고치고 있고, 이 MR은 같은 파일의 `MemberProfileQuery` import와 타입 이름을 바꾼다. 나중에 머지되는 쪽이 한 줄 충돌을 풀어야 한다.
