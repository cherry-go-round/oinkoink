# S15P31A303-436 — member 모듈에 패키지 배치·명칭 규칙 적용 (MR 3/5)

## 1. 머리말

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436)
- 브랜치: `refactor/S15P31A303-436-member-package-rules` (!271의 끝 커밋 5616ce9에서 분리)
- 계획서: [docs/plan/backend/S15P31A303-436-member-package-rules.md](../../plan/backend/S15P31A303-436-member-package-rules.md)
- 한 줄 요약: `member` 모듈의 요청 DTO를 `presentation`으로 옮기고 서비스가 값이나 서비스 입력을 받게 바꿨다. 예외와 `*Api`도 하위 패키지로 옮기고 검사의 적용 모듈에 `member`를 넣었다. OpenAPI 문서와 JSON 응답은 그대로다.

## 2. 구조

`member` 모듈의 바뀐 배치다. 괄호 안에 옮기거나 새로 만든 것을 적었다.

```text
member/
├── presentation/
│   ├── Controller 4개, 예외 핸들러 3개
│   ├── api/   AuthApi, HouseholdApi, MemberApi, ProfileApi     (presentation 루트에서 옮김)
│   └── dto/   *Request 9개                                     (application/dto/request에서 옮김)
├── application/
│   ├── 서비스와 조립 클래스
│   ├── MemberProfileQueryService                               (MemberProfileQuery에서 이름 변경)
│   ├── dto/request/    OnboardingStepServiceRequest, HouseholdMemberServiceRequest   (새 파일)
│   ├── dto/response/   (변경 없음)
│   └── exception/      예외 12개                               (application 루트에서 옮김)
├── domain/             (변경 없음)
└── infrastructure/     (변경 없음)
```

| 종류 | 수 |
| --- | --- |
| 옮기거나 이름을 바꾼 파일(요청 DTO 9, 예외 12, `*Api` 4, 서비스 1) | 26 |
| 새 파일(서비스 입력 2, `package-info.java` 3) | 5 |
| 고친 `member` main 파일(서비스 3, Controller 4, 예외 핸들러 3 등) | 13 |
| import·타입 이름만 바뀐 `judgment` main 파일 | 4 |
| 고친 테스트 파일(`member` 4, `judgment` 2, 검사 1) | 7 |
| 문서(도메인 README, `judgment` README) | 2 |

## 3. 코드

### 서비스 입력

요청 DTO 9개를 `presentation/dto`로 옮겼고, 서비스 3개의 공개 메서드 10개가 요청 DTO를 받지 않는다.

| 서비스 메서드 | 받는 것 |
| --- | --- |
| `AuthService.kakaoLogin` | `authorizationCode`, `redirectUri`, `deviceId` |
| `AuthService.passwordLogin` | `loginId`, `password`, `deviceId` |
| `AuthService.signup` | `signupToken`, `agreedTermIds`, `deviceId` |
| `AuthService.register` | `loginId`, `password`, `agreedTermIds`, `deviceId` |
| `AuthService.refresh`, `logout` | `refreshToken` |
| `HouseholdMemberService.createHouseholdMember`, `updateHouseholdMember` | `HouseholdMemberServiceRequest` |
| `HouseholdMemberService.addChild` | `birthDate`, `isResidentTogether` |
| `OnboardingService.saveOnboardingStep` | `OnboardingStepServiceRequest` |

- 기준은 "중첩 타입이 없고 값이 네 개 이하이면 Controller가 꺼내 넘긴다"이다. 비밀번호는 `String` 인자로 넘어가므로 `toString()` 가림은 요청 DTO에만 있으면 된다.
- 서비스 입력 두 개는 요청 DTO와 필드가 같고 검증 애너테이션이 없다. 요청 DTO의 `toServiceRequest()`가 중첩 타입까지 옮겨 담는다.
- 서비스 본문은 `request.값()`을 인자 이름으로 바꾼 것 말고 그대로다. `AuthService.refresh`는 인자 이름이 지역 변수 `refreshToken`과 겹쳐 지역 변수를 `newRefreshToken`으로 바꿨다.

### 하위 패키지와 이름

- application 루트의 예외 12개를 `application/exception`으로, `*Api` 4개를 `presentation/api`로 옮겼다. 본문은 그대로다.
- `MemberProfileQuery` → `MemberProfileQueryService`. 조회 전용 `@Service`다.
- `application/dto/request/package-info.java`의 설명을 "서비스 입력"으로 고쳤다.

### 옮긴 파일의 본문 대조

옮기거나 이름을 바꾼 26개 파일을 옮기기 전 내용과 대조했다. 24개는 package·import·이름 말고 같다. 2개(`HouseholdMemberRequest`, `OnboardingStepRequest`)에는 `toServiceRequest()`가 추가됐다.

### 계획과 달라진 점

- 세대원 추가·수정의 서비스 입력: 계획서는 요청 DTO가 도메인 값 `HouseholdMember.Fields`를 만들어 넘긴다고 적었다. 그렇게 하면 변환이 Controller에서 먼저 일어나 예외 순서가 바뀐다. `Fields.of`가 값이 맞지 않으면 `InvalidHouseholdMemberException`을 던지기 때문이다. 없는 세대원에 잘못된 값을 보내면 지금은 404인데 400이 된다. 그래서 `HouseholdMemberServiceRequest`를 만들고 `toFields`를 서비스에 그대로 뒀다. 계획서도 고쳤다.
- `AuthControllerTest`: 계획서에 없던 파일이다. 서비스 스텁 9곳의 `any()`를 새 시그니처의 인자 수에 맞췄다.
- `judgment` main 파일: 계획서는 `MemberProfileQuery`를 쓰는 2개로 셌다. 예외의 패키지가 바뀌면서 import가 바뀐 2개까지 4개다.
- `*Api`의 주석 링크: Controller를 가리키는 `{@link}`가 없어서 고칠 것이 없었다.

### 가독성 검토

- `AuthService.register`는 값 네 개를 위치 인자로 받는다. `loginId`와 `password`가 둘 다 `String`이라 순서를 바꿔 넘겨도 컴파일된다. 부르는 곳은 `AuthController` 한 곳이다.
- 남은 한계: 서비스 입력 두 개가 요청 DTO와 필드가 같아 옮겨 담는 코드가 생겼다. ADR 0014가 받아들인 비용이다.

## 4. 검증 결과

모두 5616ce9 위의 작업 트리에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | 성공(2분 19초). 테스트 108개 묶음 1,089건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건 |
| `PackagePlacementRulesTest`(`APPLIED_MODULES`가 `preparation`, `notice`, `member`) | 11건 통과. 옮기기 전에는 P3 12건, P4 9건, P7 4건, P8 227건으로 실패했다 |
| `DependencyRulesTest` | 5건 통과. `backend/config/archunit/`에 변경이 없다 |
| `member` 테스트 18개 묶음 | 124건 통과 |
| 테스트 애너테이션·파일 수를 작업 전후로 세어 비교 | 662개, 111개로 같다 |
| `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교 | 차이 0건. 경로 48개, 스키마 172개로 같다 |
| `member`의 application에서 `presentation` import와 `ServiceRequest`가 아닌 `*Request` 검색 | 0건 |
| 풀리지 않는 주석 링크, 쓰지 않는 `member` import, 120자를 넘는 줄 검색 | 0건 |

- 테스트 단언: 값은 고치지 않았다. 서비스 호출 20곳에서 `new …Request(인자)`를 인자만 남기도록 바꿨고, 스텁 9곳의 인자 수를 맞췄다.
- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: **아직 반영하지 않았다.** `origin/develop`은 ce54768(!271 머지)로 1커밋 앞에 있다. 그 커밋은 이 브랜치의 기준인 5616ce9를 합친 머지 커밋이다. 미커밋 변경이 있어 rebase하지 않았다. 커밋 뒤 rebase하고, `backend/` 내용이 달라지면 빌드를 다시 실행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 이 MR의 기준은 rebase 전 기준으로 모두 충족했다. 티켓 전체로는 두 모듈(`housingapplication`, `judgment`) 적용, `HomeApplications*` 이름 변경, 적용 모듈 목록 제거, MR 두 개가 남아 있다.
- 남은 작업·위험:
  - !270(S15P31A303-242)이 `judgment`의 `MemberProfileSnapshotReader`를 고치고 있다. 이 MR은 같은 파일의 `MemberProfileQuery` import와 타입 이름을 바꿨다. 나중에 머지되는 쪽이 충돌을 풀어야 한다.
  - "값이 네 개 이하이면 꺼내 넘긴다"는 이 MR에서 잡은 기준이고 규칙 문서에는 숫자가 없다.
  - `housingapplication`에는 application에 요청 DTO 2개(`LinkedApplicationRequest`, `ManualApplicationRequest`)가 있고, 서비스가 구현하는 `MultipleApplicationNoticeQuery`가 있다. 그 MR의 계획서에서 정해야 한다.
- 전달 상태: 커밋하지 않았다. 커밋·push·MR 모두 승인이 필요하다.
