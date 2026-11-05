# S15P31A303-426 — ArchUnit 의존 규칙 테스트 추가(현재 위반 동결)

## 1. 머리말

- 티켓: [S15P31A303-426](https://ssafy.atlassian.net/browse/S15P31A303-426)
- 브랜치: `chore/S15P31A303-426-archunit-rules`
- 계획서: [S15P31A303-426-archunit-rules.md](../../plan/backend/S15P31A303-426-archunit-rules.md)
- 한 줄 요약: 모듈·계층 의존 규칙 네 가지를 ArchUnit 테스트로 만들고, 모듈 순서를 어기는 `notice`의 기존 참조 79건을 동결했다. 제품 코드는 바꾸지 않았다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `backend/build.gradle` | `archunit-junit6` 1.5.1 테스트 의존성 추가, 동결 목록을 다시 적는 옵션 `-PrefreezeArchRules`, 동결 목록을 `test` 작업의 입력으로 선언 |
| `backend/src/test/java/com/oinkoink/architecture/DependencyRulesTest.java` | 의존 규칙 테스트 5개 |
| `backend/src/test/resources/archunit.properties` | 동결 목록 위치, 목록 자동 생성·자동 변경 금지 |
| `backend/config/archunit/` | 동결 목록. `stored.rules`(규칙 이름과 파일의 대응)와 위반 79줄이 든 파일 하나 |
| `backend/AGENTS.md` | "의존과 계약"을 금지 규칙 네 가지와 모듈 순서로 교체 |
| `backend/README.md` | 테스트 절에 의존 규칙 테스트와 동결 목록 갱신 방법 추가. README 전체에서 낡은 내용과 중복 정리(3절 "README 정리") |

테스트와 규칙의 대응은 다음과 같다.

| 테스트 | 규칙 | 현재 위반 |
| --- | --- | --- |
| `DOMAIN_LAYER_DOES_NOT_DEPEND_ON_OTHER_LAYERS` | 모듈의 `domain` 계층은 다른 계층을 참조하지 않는다 | 0건 |
| `presentationIsUsedOnlyByItsOwnPresentation` | `presentation`은 다른 계층과 다른 모듈에서 참조하지 않는다 | 0건 |
| `GLOBAL_DOES_NOT_DEPEND_ON_BUSINESS_MODULES` | `global`은 업무 모듈을 참조하지 않는다 | 0건 |
| `modulesDependOnlyOnEarlierModules` | 모듈은 순서에서 앞에 있는 모듈만 참조한다 | 79건(`notice`), 동결 |
| `EVERY_BUSINESS_CLASS_BELONGS_TO_AN_ORDERED_MODULE` | 모든 업무 클래스는 순서 목록에 있는 모듈에 속한다 | 0건 |

## 3. 코드

### 규칙을 네 가지로 줄인 이유

기존 AGENTS의 의존 규칙 중 DDD나 계층형 아키텍처가 요구하지 않는 내용은 삭제했다. 삭제한 문장과 이유는 다음과 같다.

| 삭제한 문장 | 이유 |
| --- | --- |
| 다른 모듈의 내부 Entity·Repository에 직접 의존하지 않고 application 계약으로 협력한다 | Evans의 [DDD Reference](https://www.domainlanguage.com/ddd/reference/)와 Vernon의 [Effective Aggregate Design](https://www.dddcommunity.org/library/vernon_2011/)에 다른 애그리거트의 Repository를 쓰지 말라는 규칙이 없다. Vernon은 application 서비스가 여러 Repository를 함께 쓰는 방식을 권한다. 이 문장으로는 모듈 순환도 막지 못한다 |
| `presentation`은 application을 호출한다, application은 domain과 infrastructure 구현을 조합한다 등 계층별 호출 설명 | 금지가 아니라 허용을 설명한 문장이다. 금지 규칙에 걸리지 않는 참조는 허용한다는 한 문장으로 대신했다 |

"계층은 아래 계층에만 의존한다"는 규칙으로 두지 않았다. `infrastructure`가 `application`의 인터페이스를 구현하는 의존성 역전과 맞지 않기 때문이다. 같은 모듈 안에서는 금지 규칙 두 가지(`domain` 격리, `presentation` 참조 금지)에 걸리지 않는 참조를 모두 허용한다.

### 모듈 순서

순서는 새로 정한 것이 아니라 [애그리거트 구조](../../../backend/docs/애그리거트구조.mmd)의 참조 방향을 모듈 단위로 옮긴 것이다. 판정 기록은 회원과 공고를, 신청 기록은 회원·공고·판정 기록을 참조한다. 그래서 `member`·`notice` → `judgment` → `housingapplication` 순이 되고, 테스트의 `MODULE_ORDER`에 그대로 적었다. 순서를 지키면 순환이 생길 수 없으므로 순환을 따로 검사하지 않는다.

애그리거트 구조에 없는 `preparation`은 네 번째에 두었다. 할 일은 신청 기록에 연결될 수 있고([ADR 0010](../../../backend/docs/adr/0010-custom-task-ownership.md)), 현재 코드도 `housingapplication`과 `notice`만 참조한다.

ADR은 쓰지 않았다. 처음에는 ADR 0011을 작성했지만 이미 있던 방향을 옮긴 것이어서 삭제했다. 순서를 어기는 `notice`의 네 기능을 이동으로 풀지 의존성 역전으로 풀지는 S15P31A303-443에서 정하며, 그 티켓의 완료 기준에 ADR 작성이 있다.

순서 목록에 없는 모듈은 순서 규칙이 검사하지 못한다. 그래서 모든 업무 클래스가 목록의 모듈에 속하는지 검사하는 테스트를 하나 더 두었다. 계획서에는 없던 항목이라 계획서에 추가해 두었다.

### 동결

동결은 `notice`의 순서 규칙에만 적용했다(`MODULES_WITH_FROZEN_VIOLATIONS`). 나머지 규칙과 모듈은 위반이 0건이라 동결 없이 강제한다.

동결된 79건은 ArchUnit이 바이트코드에서 센 참조 하나하나다. `import` 문으로는 15건이었다.

| 참조 대상 | 건수 | 기능 |
| --- | --- | --- |
| `judgment` | 73건 | 공고 목록·건수의 판정 배지와 결과 필터(A11·A13), 임대조건 해당 여부(A17) |
| `housingapplication` | 6건 | 홈 공고 일정(A21), 신청 기록용 공고 검색(B8) |

73건 중 15건은 `judgment.infrastructure.client.dto` 타입을 직접 쓰는 참조다. 출발 클래스별로는 `NoticeListService` 42건, `NoticePageAssembler` 16건, `NoticeDetailService` 9건이고 나머지 네 클래스가 3건씩이다.

동결 규칙에는 `.as(...)`로 고정된 이름을 붙였다. ArchUnit은 규칙 설명을 동결 목록의 열쇠로 쓰는데, 기본 설명에는 금지 패키지 목록이 들어가 모듈이 추가되면 열쇠가 바뀌기 때문이다.

동결 목록은 Checkstyle 설정과 같은 `backend/config/` 아래에 두었다.

### 동결 목록이 저절로 바뀌지 않게 한 이유

ArchUnit의 기본 설정은 사라진 위반을 목록에서 자동으로 지운다. 이 동작에는 두 가지 문제가 있었다.

- 동결된 참조가 든 메서드의 이름만 바꿔도 목록의 문장과 달라져 새 위반으로 보고된다. 그 실패한 실행이 기존 줄을 목록에서 지우므로, 이름을 되돌려도 원래 코드가 실패한다. `NoticeListService.isRequestFailure`의 이름을 바꿔 실제로 확인했다(79줄 → 76줄).
- 위반을 없애고 줄어든 목록을 커밋하지 않아도 CI는 통과한다.

그래서 `allowStoreCreation`과 `allowStoreUpdate`를 모두 `false`로 두었다. 목록이 없거나 목록과 현재 위반이 어긋나면 테스트가 실패하고, 목록은 `-PrefreezeArchRules`를 붙인 실행으로만 바뀐다. 이 옵션은 `build.gradle`에서 ArchUnit 시스템 속성 세 개를 켠다. 설정 파일을 손으로 고쳤다가 되돌리는 절차를 피하려고 옵션으로 만들었다. 설정 파일에 다시 동결을 켠 채 커밋하면 검사가 꺼지기 때문이다.

비용은 다시 동결이 새 참조도 함께 받아들인다는 점이다. 목록의 diff를 리뷰에서 확인해야 한다. S15P31A303-437처럼 동결된 클래스의 패키지를 옮기는 작업은 79줄이 모두 바뀌므로 다시 동결이 필요하다.

### README 정리

이 작업으로 `backend/README.md`가 늘어난 김에 README 전체를 함께 정리했다. 작업 전 303줄이던 문서가 의존 규칙 테스트 절이 들어가며 328줄이 됐고, 정리 뒤 282줄이다. 다른 문서가 링크하는 제목(`#검사-명령`, `#테스트`, `#null-계약과-정적-검사`, `#공통-api-응답예외-처리`, `#의존-규칙-테스트`)은 그대로다.

| 절 | 바꾼 내용 | 이유 |
| --- | --- | --- |
| 로컬 실행 | "인증·배치 등은 해당 기능 티켓에서 추가한다"가 든 구성 문장 삭제 | 인증은 이미 들어가 있다 |
| API 문서 | 사용 방법의 실행 단계 삭제 | "로컬 실행" 절과 중복 |
| API 문서 | "인터페이스 분리의 근거와 검증" 삭제 | 규칙은 바로 위 "활성화와 문서 작성 기준"에 있고, 이 부분은 그 근거와 외부 자료 링크였다 |
| Null 계약 | 적용 패키지 표 삭제. `package-info.java`로 확인한다는 문장으로 대체 | 표에는 3개가 있었지만 실제로는 27개 패키지에 적용되어 있다 |
| Null 계약 | 검사 조합의 버전과 옵션 설명 삭제 | `build.gradle`과 ADR 0004에 있다 |
| Null 계약 | "application 서비스·조립 코드는 표시하지 않는다" 삭제 | 여러 모듈의 `application` 패키지가 이미 표시되어 있다 |
| 공통 API 응답 | 성공 예시의 필드를 현재 판정 응답(`assessmentState`, `freshness`)으로 변경. 이전 형식과 비교하는 설명 삭제 | 예시의 `judgmentStatus`는 현재 응답에 없다 |
| 공통 API 응답 | 실패 예시·표·로그 예시의 `NOTICE_VERSION_NOT_FOUND`를 실제 코드로 교체하고 `JudgmentExceptionHandler` 설명 삭제 | 제품 코드에 이 코드와 예시 경로가 없다 |
| 공통 API 응답 | 공통 코드 표에 `UNAUTHORIZED`·`TOKEN_EXPIRED`·`FORBIDDEN` 추가. 인증 오류를 "향후" 연동한다는 문장을 현재 처리 위치로 변경 | `ErrorCode`와 `global/security`에 이미 구현되어 있다 |
| 의존 규칙 테스트 | 단독 실행 안내, 비교 방식 설명, 설정 파일 위치 삭제. 목록이 없을 때의 설명은 표의 한 행으로 축소 | 실패했을 때 필요한 내용만 남겼다 |
| 패키지 구조 | 디렉터리 그림과 "나머지 모듈은 빈 패키지" 설명을 한 문장과 링크로 대체 | 모든 모듈에 코드가 있고 `preparation`이 빠져 있었다. 구조는 AGENTS와 도메인 README에 있다 |

그대로 둔 것은 다음과 같다.

- API 문서 작성 기준, 공통 오류 코드 표, 예외 로깅 정책: 지켜야 할 규칙이거나 FE가 참고하는 계약이다. 다른 문서로 옮길지는 따로 정해야 한다.
- API 문서의 "개발 서버 주소는 이 변경을 배포한 뒤 사용할 수 있다": 작업 시점의 설명으로 보이지만 실제 배포 상태를 확인하지 못했다.

### 가독성 검토

- 모듈 순서는 목록의 목록 하나로 적어, AGENTS의 번호 목록과 줄 단위로 대조할 수 있다.
- 순서 규칙의 반복문은 인덱스 없이 향상된 for문으로 쓰고, 지나온 줄의 모듈을 `earlierModules`에 쌓는다. 금지 대상은 전체 모듈에서 앞 모듈과 자기 자신을 뺀 목록이라 "앞에 있는 모듈만 참조한다"는 규칙 문장과 같은 모양이다.
- 패키지 문자열 조립은 `modulePackage`·`modulePackages` 두 메서드로 모았다.
- 남은 한계: 모듈별 규칙을 반복문으로 검사해서, 한 모듈에서 실패하면 그 뒤 모듈의 위반은 같은 실행에서 보이지 않는다. 테스트는 어느 경우에도 실패한다.

## 4. 검증 결과

실행 위치는 `backend`, 셸은 Git Bash다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| 규칙 하나만 넣고 `./gradlew test --tests "*DependencyRulesTest"` | 성공. 테스트 리포트에 1건 실행으로 기록됐다. 테스트 클래스패스의 JUnit은 6.0.3, ArchUnit은 `archunit-junit6` 1.5.1이다 |
| 규칙 전체를 넣고 같은 명령(목록 생성 허용) | 성공. 5건 실행, 동결 목록에 79줄 생성 |
| `allowStoreCreation=false`로 바꾸고 같은 명령 | 성공. 5건 실행, 동결 목록 파일 변화 없음 |
| 규칙마다 위반하는 임시 클래스를 넣고 같은 명령 | 5건 모두 실패. `domain` → `application`, `application` → `presentation`, `global` → 업무 모듈, `member` → `notice`, 순서 목록에 없는 모듈을 각각 잡았다. 임시 클래스는 삭제했다 |
| `notice`에 `judgment` 참조를 하나 더 넣고 같은 명령 | 순서 규칙 1건 실패. 새 참조만 위반으로 보고했고 동결 목록은 바뀌지 않았다. 임시 클래스는 삭제했다 |
| 동결 목록 디렉터리를 치우고 같은 명령 | 순서 규칙 1건 실패(`StoreInitializationFailedException`). 목록이 새로 생기지 않았다. 디렉터리는 되돌렸다 |
| `NoticeListService` 맨 위에 두 줄을 넣은 뒤 같은 명령 | 성공. 줄 번호가 밀린 기존 항목은 그대로 맞았다. 변경은 되돌렸다 |

위 표는 목록 자동 변경을 끄기 전의 실행이다. 아래는 `allowStoreUpdate=false`와 향상된 for문으로 바꾼 최종 코드에서 다시 실행한 결과다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*DependencyRulesTest"` | 성공. 5건 실행, 동결 목록 변화 없음 |
| `notice`에 `judgment` 참조를 하나 더 넣고 같은 명령 | 순서 규칙 1건 실패(`Architecture Violation`, 1건). 목록 변화 없음. 임시 클래스는 삭제했다 |
| 목록에 없는 참조 한 줄을 목록에 넣고 같은 명령 | 순서 규칙 1건 실패(`StoreUpdateFailedException`). 목록은 80줄 그대로 |
| 그 상태에서 `-PrefreezeArchRules`를 붙여 실행 | 성공. 넣은 줄이 빠져 원래 목록과 같아졌다 |
| `NoticeListService.isRequestFailure`의 이름만 바꾸고 옵션 없이 실행 | 순서 규칙 1건 실패(`StoreUpdateFailedException`). 목록 변화 없음 |
| 이름을 바꾼 상태에서 `-PrefreezeArchRules`를 붙여 실행하고, 옵션 없이 다시 실행 | 둘 다 성공. 목록은 79줄이고 바뀐 이름의 항목이 3줄이다. 이름과 목록은 되돌렸다 |
| 목록 디렉터리를 지우고 `-PrefreezeArchRules`를 붙여 실행 | 성공. 목록이 새로 생겼고 위반 79줄의 내용은 원래와 같다. 파일 이름만 새로 정해진다. 원래 목록으로 되돌렸다 |
| `./gradlew build` | 성공(2분 4초). 테스트 78개 묶음 515건 중 실패·오류·건너뜀 0건이고, 그중 `DependencyRulesTest`는 5건이다. Checkstyle `main`·`test` 리포트의 위반은 0건이다. 빌드 뒤 동결 목록은 바뀌지 않았다 |
| 새 파일과 수정한 파일의 줄바꿈 확인 뒤 `./gradlew test --tests "*DependencyRulesTest"` | 성공. CR 바이트는 모두 0개다. ArchUnit이 Windows에서 CRLF로 쓴 `stored.rules`만 LF로 고쳤고, 고친 뒤에도 5건이 통과했다 |
| ADR 0011을 삭제하고 테스트 주석·문서의 참조를 고친 뒤 `./gradlew checkstyleTest test --tests "*DependencyRulesTest"` | 성공. 5건 실행, Checkstyle `test` 위반 0건. 이 변경은 주석과 문서뿐이라 전체 빌드는 다시 돌리지 않았다 |
| README 정리 뒤 바꾼 문장의 근거를 코드에서 확인 | 일치. 오류 코드·HTTP 상태(`ErrorCode`, `global/security`), 응답 필드(`AssessmentResponse`), 예시 경로(`NoticeAssessmentApi`), 로그 형식(`ApiErrorLogger`), `package-info.java` 27개와 미표시 Entity·계약 DTO 패키지를 대조했다 |
| README의 상대 링크와 다른 문서가 링크하는 제목 확인 | 상대 링크 14개가 모두 실제 파일을 가리키고, 링크된 제목 다섯 개가 그대로 있다. 문서만 바꿨으므로 Gradle 검사는 다시 돌리지 않았다 |
| 동결 목록에만 줄을 하나 넣고 `./gradlew test --tests "*DependencyRulesTest"`(입력 선언 전) | `test`가 `UP-TO-DATE`로 건너뛰어져 성공으로 끝났다. 목록이 `test` 작업의 입력이 아니어서 Gradle이 이전 결과를 재사용했다. develop의 CI는 Gradle 빌드 캐시를 켜고 있어(S15P31A303-457) CI에서도 같은 일이 생길 수 있다 |
| `build.gradle`에서 목록을 `test` 작업의 입력으로 선언한 뒤 같은 확인 | 목록만 바꿔도 `test`가 다시 실행되어 실패했다(`StoreUpdateFailedException`). 목록 디렉터리가 없을 때도 실행되어 실패했고(`StoreInitializationFailedException`), `-PrefreezeArchRules`로 다시 만들어졌다. 아무것도 바꾸지 않은 재실행은 그대로 `UP-TO-DATE`다. 입력 선언을 넣은 상태에서 `./gradlew build`도 성공했다(1분 53초, 테스트 518건 실패 0, Checkstyle 위반 0) |
| `git diff --check`, 변경 파일 범위 확인 | 공백 오류 없음. 변경은 2절의 파일과 계획서·결과 문서뿐이고 제품 코드(`src/main`)는 바뀌지 않았다 |

- 허용된 방향이 통과하는지는 기존 코드로 확인했다. `preparation` → `notice`, `judgment` → `notice` 등 순서에 맞는 참조가 있는 상태에서 테스트가 통과한다.
- 생략·실행 불가 항목과 이유: Docker를 끈 상태에서 `DependencyRulesTest`만 도는지는 실행하지 않았다. 이 테스트는 Spring과 DB를 쓰지 않지만 이 PC는 Docker가 켜져 있었다. CI(`be-test`)에서의 실행은 MR 파이프라인에서 확인해야 한다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 381df96에서 분리했다. 위 표의 검증은 381df96 기준이다. 커밋 뒤 `origin/develop` cfe616b(23커밋 앞)로 rebase했고 충돌은 없었다. rebase한 상태에서 `./gradlew build`를 다시 실행해 성공했다(2분). 테스트 78개 묶음 518건 중 실패·오류·건너뜀 0건, `DependencyRulesTest` 5건, Checkstyle `main`·`test` 위반 0건이다. 동결 목록은 그대로 79줄이다. README 정리 커밋 뒤 `origin/develop` 6e8882b로 한 번 더 rebase했다. 그사이 들어온 5커밋은 CI 설정·프런트·문서뿐이고 `backend` 소스와 빌드 설정은 518건이 통과한 커밋과 같다. 이 rebase 뒤에는 `DependencyRulesTest`만 다시 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 네 기준 모두 위 검증으로 확인했다. 단 CI에서의 실패 여부는 로컬 `./gradlew test`로 확인한 것이다.
- 남은 작업·위험:
  - 동결한 79건은 그대로 남아 있다. 해소는 S15P31A303-443의 범위이며, 현재 443 티켓은 `notice` ↔ `judgment`만 다룬다. `notice` → `housingapplication` 6건과 S15P31A303-435의 처리는 Jira에서 정리해야 한다.
  - 동결된 참조가 든 클래스·메서드의 이름을 바꾸거나 옮기면 테스트가 실패하고 다시 동결이 필요하다. 다시 동결은 새 참조도 받아들이므로 목록 diff를 리뷰에서 확인해야 한다.
  - 화면 이름(Home) 정리는 하지 않았다. 계획서의 "하지 않을 것"에 담당 티켓을 적었고 Jira에는 아직 반영하지 않았다.
- 전달 상태: push했고 MR [!201](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/201)을 만들었다. 담당자는 홍석호, 리뷰어는 지정하지 않았다. 머지는 사람이 하며, 머지 전에는 Jira를 완료로 바꾸지 않는다.
