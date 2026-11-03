# S15P31A303-381 — 보증금 전환 예상 금액 계산 API

## 1. 머리말

- 티켓: [S15P31A303-381](https://ssafy.atlassian.net/browse/S15P31A303-381)
- 브랜치: `feat/S15P31A303-381-deposit-conversion`
- 계획서: [계획](../../plan/backend/S15P31A303-381-deposit-conversion.md)
- 한 줄 요약: A18 단계 일괄 계산·4종 상태·A8 전환 규칙 근거를 구현하고 전체 빌드와 회귀 검사를 통과했다. 절사 원문 확인·실제 건설 공고 표 대조·리뷰·머지는 남아 있다.

## 2. 구조

- `domain/DepositConversionRule`, `DepositConversionCalculator`: 추출 기준과 저장·HTTP에 의존하지 않는 금액 계산.
- `application/DepositConversionService`, `DepositConversionResponse`: 최신 공개 차수의 행·규칙 선택과 응답 조립.
- `NoticeQuery`, `JdbcNoticeQuery`: 기존 supporting_objects_json에서 전환 규칙 전체를 읽는다. A17용 적용 대상 조회는 유지했다.
- `NoticeDetailApi`·Controller·예외 처리: A18 GET과 없는 임대조건의 404 추가.
- `NoticeEvidenceService`·API 설명: A8 CONVERSION_RULE과 방향별 conversionRuleId 연결.
- 계산기·서비스·실제 추출 JSON 조회·근거·HTTP·SecurityConfig·OpenAPI 테스트와 API 명세 갱신.

## 3. 코드

- 금리는 BigDecimal로 읽고 최종 월임대료 분자에서만 12로 나누어 절사한다. 중간 전환액을 먼저 절사해 생기는 원 단위 오류를 피한다.
- 조정 단위는 기본 보증금 기준이며 기본값·한도 끝점을 합쳐 정렬한다. 표 끝점·비율 한도·하한을 모두 적용하고 기본값 밖의 끝점·음수 금액·불완전 기준은 계산하지 않는다.
- 기본금액 미확인 → 규칙 부재 → 규칙 불완전 순으로 상태를 결정한다. 없는 방향과 존재하지만 불완전한 방향을 구별하며 부분 결과는 제공하지 않는다.
- 대상 조건은 임대조건 applies_if_key를 사용한다. 일치 조건·주택형·모집단위·공고 순이며 동순위 복수 규칙은 RULE_INCOMPLETE다. 개인 판정은 없다.
- 지원 절사는 FLOOR_WON·ROUND_WON이며, 미기재만 FLOOR_WON으로 기본화한다. 다른 문자열은 RULE_INCOMPLETE다. formulaText는 그대로 반환하고 target_restriction은 존재 여부만 restricted로 표현한다.
- 근거 수는 전환 규칙에 연결된 조항 ID의 중복 제거 수다. A8은 현재 버전·차수에서 규칙 ID가 존재하는지 검증한 뒤 기존 근거 조립을 재사용한다.
- 가독성 검토: 계산은 domain, 조회·선택은 application, JSON 숫자 변환은 infrastructure에 분리했다. 응답 필수값은 계산 검증 뒤 한 메서드에서 조립한다. 남은 한계는 문자열 절사·한도 코드와 Long 금액을 연결하는 수동 검증이며 잘못된 값을 임의 기본값으로 숨기지 않는다.

## 4. 검증 결과

명령은 별도 표기 외에는 backend에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` | 최초 noticeDate nullable 계약 오류를 발견해 수정. 이후 전체 build의 NullAway 포함 컴파일 통과 |
| `.\gradlew.bat build` | 최종 성공. 전체 321개 테스트 실패·오류 0, Checkstyle main/test·컴파일·빌드 통과. Docker/Testcontainers 실제 실행 |
| `.\gradlew.bat test --tests com.oinkoink.domain.notice.application.DepositConversionServiceTest checkstyleTest` | 전체 검사 후 추가한 대상 조건 선택 테스트 포함 서비스 테스트 4개와 Checkstyle 통과 |
| 매입 증액·감액 및 경계 테스트 | 300만원 증액 월 15,000원 감소·감액 월 8,750원 증가, 24개월분·보증금 비율·60%·하한·최종 절사·반올림·단위 미정렬 끝점 통과 |
| 건설 표 끝점 | 명세 예시 31,200,000/120,000 → 46,800,000/42,000 검증. 실제 검수 공고 표 대조는 미실행 |
| 실제 추출 fixture 조회·근거 | 제주 conversion_rule 숫자 이율 0.06·한도 0.6·근거 조항 읽기 및 다른 공고 ID 거절 통과. 이 검사로 문자열 전용 헬퍼의 숫자 누락을 발견해 수정 |
| 인증·HTTP·문서 | 무인증 401, 유효 토큰 요청 처리, 없는 행 404, 응답 래핑, OpenAPI 경로 추가 통과 |
| `git fetch origin`, `git rev-parse HEAD origin/develop` | 최종 확인 시 둘 다 6448edcff93ef58a8bdbff858533e57080a7758b. 별도 rebase 불필요 |
| `git diff --check` | 통과 |

초기 검사에서 줄바꿈/import 정렬과 OpenAPI 경로 수 기대값을 수정했다. 근거 테스트의 공개 차수 변경은 DB 불변 규칙으로 거절되어 실제 읽기 표본 검증으로 바꿨다. 실패한 검사를 성공으로 간주하지 않았고 최종 수정 후 재검증했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - AI 담당자와 10원·100원 단위 등 rounding 원문 패턴 확인. 현재 저장소의 추출 지시·변환 코드·286 결과만 대조했으며 사람에게 연락하지 않았다.
  - 실제 검수한 건설 공고의 max_conversion_deposit/max_conversion_rent 표와 원 단위 대조. 커밋된 추출 fixture에 해당 표가 없어 명세 예시만 검증했다.
  - 리뷰와 사람의 실제 머지. Jira는 진행 중을 유지한다.
- 남은 위험: 소유자 등 조건을 해당 임대조건 key로 구별할 수 없으면 RULE_INCOMPLETE이며 계산을 추정하지 않는다. 미확인 절사 문자열도 같은 상태다. 단계 전체를 반환하므로 극단적으로 작은 조정 단위·큰 한도에서는 응답 크기가 커질 수 있다.
- 전달 상태: 사용자 요청에 따라 아래 세 단위로 로컬 커밋한다. 각 커밋은 개별 파일 stage 후 status·cached diff를 검토한다. 미push·MR 없음이며 push·MR은 별도 승인 대상이다.

## 커밋 검토안

- 사용자 승인: 기존 파일 범위를 유지하며 단위별 커밋 요청에 따라 다음 세 개로 분리한다.
- 커밋 1: `feat: [S15P31A303-381] 보증금 전환 계산 규칙 구현` — DepositConversionRule·DepositConversionCalculator·DepositConversionCalculatorTest.
- 커밋 2: `feat: [S15P31A303-381] 전환 계산 API와 근거 조회 연결` — 나머지 Java 구현·테스트 파일.
- 커밋 3: `docs: [S15P31A303-381] 전환 API 명세와 검증 결과 기록` — API 명세·계획서·이 결과 문서.
- 개별 add 대상(디렉터리·와일드카드 staging 없음):

- `backend/src/main/java/com/oinkoink/domain/notice/application/DepositConversionResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/DepositConversionService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeEvidenceService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeQuery.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/RentConditionNotFoundException.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionCalculator.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionRule.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeQuery.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeDetailExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeEvidenceApi.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/DepositConversionServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeEvidenceServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/domain/DepositConversionCalculatorTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/presentation/NoticeDetailControllerTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `backend/src/test/java/com/oinkoink/global/security/SecurityConfigTest.java`
- `docs/api/notice-analysis-api.md`
- `docs/plan/backend/S15P31A303-381-deposit-conversion.md`
- `docs/result/backend/S15P31A303-381-deposit-conversion.md`

## 후속 리팩터링 — 세 메서드 코드 스멜

### 구조와 코드

- `DepositConversionCalculator.calculateSteps`: 검증한 Criteria 생성 → 최대 조정액 계산 → 단계 생성 순서로 정리했다. Criteria는 이율·단위·한도·방향·절사 모드를 한 번 해석하며 nullable 원본과 구별한다. 규칙 한도·표 한도·금액 하한을 독립된 업무 메서드로 읽을 수 있게 했다. 결과를 버리는 roundRent 검증 호출을 없애고 해석한 RoundingMode를 실제 계산에 사용한다.
- `DepositConversionService.getConversion`: 최신 임대조건 조회와 기본금액·규칙 존재 확인 뒤 계산 결과를 반환한다. 방향별 단일 규칙 선택, 계산·단계 병합, 응답 변환을 분리했다. 같은 우선순위 규칙이 여럿이면 계산하지 않고 기본 단계는 TreeMap으로 중복 제거한다. IllegalArgumentException → RULE_INCOMPLETE 경계와 비가용 상태의 빈 배열을 유지한다.
- `ReceiptStatus.calculate`: 전체 시작·종료·수시 여부를 ReceiptWindow로 요약한다. 상태 우선순위는 statusAt에, 활성 라벨 중복 제거·문자열 결합은 createActiveLabel에 둔다. 라벨 결합은 Collectors.joining을 사용한다. 기간 사이 공백·종료 시각 제외·수시접수의 우선순위는 기존 동작 그대로다.
- 가독성 검토: 공개 메서드에 입력에서 결과까지의 업무 흐름을 남기고, 분리한 메서드는 실제 규칙 단위로 이름을 붙였다. 검증된 기준과 접수 기간 요약은 각 클래스의 private record로 제한했다. 공용 프레임워크·새 의존성·공개 API 변경은 없다.
- 남은 한계: 계산 방향은 후속 변경에서 enum으로 바꿨으며, 저장된 한도·절사 코드는 문자열이다. 별도 전역 타입 체계로 확장하지 않았다. 일부 비정상 입력의 검증 순서는 달라질 수 있지만 예외 종류·HTTP 상태·금액 결과 계약은 유지한다.

### 검증·전달 상태

- 기존 계산기·서비스·접수 상태 테스트를 유지했다. 접수 부분 날짜·수시 우선순위·라벨 순서·중복·끝 시각 및 0 조정액·보증금 오버플로 사례를 보완했다.
- `.\gradlew.bat build`: 성공. 전체 326개 테스트 실패·오류 0, NullAway·Checkstyle main/test·빌드 통과. `git diff --check`도 통과했다.
- 최신 기준 브랜치 확인: origin/develop은 6448edc에서 144c914로 변경됐다. 추가분은 AI·FE·인프라·문서이며 backend 파일 변경은 없다. 미커밋 변경이 있으므로 임의 stash·임시 커밋 없이 최신 반영을 보류했다. 추가 커밋 승인 후 rebase하고 변경 영향을 확인해야 한다.
- 추가 변경은 미stage·미커밋·미push다. 기존 세 커밋은 유지했다. 원문 절사 확인·실제 건설 공고 표 대조·사람의 리뷰와 머지 등 기존 미충족 조건도 유지한다.

### 추가 커밋 검토안

- 메시지: `refactor: [S15P31A303-381] 전환 계산과 접수 상태의 책임 분리`
- 개별 add 대상:
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionCalculator.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptStatus.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/application/DepositConversionService.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/domain/DepositConversionCalculatorTest.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/domain/ReceiptStatusTest.java`
  - `docs/plan/backend/S15P31A303-381-deposit-conversion.md`
  - `docs/result/backend/S15P31A303-381-deposit-conversion.md`

## direction enum 변경

- 사용자가 direction 변경을 승인했다. domain의 ConversionDirection enum과 DepositConversionRule.direction을 사용하고 내부 Criteria도 같은 enum을 전달한다. 방향 문자열 해석은 JdbcNoticeQuery 경계에서 한 번 수행한다.
- DEPOSIT_INCREASE·DEPOSIT_DECREASE 외의 미확인·누락 값은 UNSUPPORTED다. 잘못된 코드가 조회 중 예외로 터지는 대신 계산 시 RULE_INCOMPLETE로 반환되는 기존 계약을 유지한다.
- 서비스는 enum으로 후보를 비교하며 응답은 기존 문자열 이름으로 변환한다. enum 선언 순서에 영향을 받지 않도록 이름으로 정렬해 기존 방향 순서도 유지했다.
- 실제 추출 JSON → enum 조회, 미확인 코드 → RULE_INCOMPLETE, 공개 응답 direction 문자열, 기존 증액·감액 계산을 회귀 검증한다.
- 다른 필드의 enum화와 DTO 패키지 이동은 적용하지 않았다.
- 최종 `.\gradlew.bat build`: 성공. 327개 테스트 실패·오류 0, NullAway·Checkstyle main/test 통과. 최초 스타일 검사에서 줄 길이·static import 간격 위반을 수정한 뒤 전체 빌드를 다시 통과했다. `git diff --check`도 통과했다.

### enum 반영 후 커밋 검토안

- 기존 후속 리팩터링과 direction enum 변경은 아직 커밋하지 않았다.
- 제안 메시지: `refactor: [S15P31A303-381] 전환 방향 타입과 계산 책임 정리`
- 개별 add 대상(기존 추가 검토안의 파일 목록을 이 목록으로 갱신):

- `backend/src/main/java/com/oinkoink/domain/notice/application/DepositConversionService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ConversionDirection.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionCalculator.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionRule.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptStatus.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeQuery.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/DepositConversionServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeEvidenceServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/domain/DepositConversionCalculatorTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/domain/ReceiptStatusTest.java`
- `docs/plan/backend/S15P31A303-381-deposit-conversion.md`
- `docs/result/backend/S15P31A303-381-deposit-conversion.md`

## 나머지 전환 규칙 파라미터 정리

- 사용자의 추가 요청에 따라 적용 대상을 Target(TargetKind enum, ref)으로 묶고, LimitKind·RoundingPolicy를 enum으로 해석한다. 이 타입들은 전환 규칙 안에 중첩해 관련 개념을 모았고 application 파일 수를 늘리지 않았다.
- Limit.value는 NumericValue(BigDecimal)·TableReference(조항 ID)·UnresolvedValue(해석 실패 원문)로 구분한다. 원문에서 숫자를 읽는 처리는 경계의 생성 시점에 모으고 계산기·응답 조립에서 String 숫자 파싱을 제거했다. 표 참조는 해당 임대조건의 표 끝점이 있어야 계산한다.
- 절사는 원문/정규화 코드와 지원 정책을 함께 보존한다. 미기재만 FLOOR_WON이며 미지원 원문은 그대로 남기고 계산을 거절한다. 계산기는 검증된 RoundingMode를 사용한다.
- 이율 BigDecimal, 원 단위 금액 Long과 nullable 의미는 유지한다. ID·조건 키·원문·근거 ID는 고정된 코드 집합이 아니어서 문자열로 유지한다. 무조건 Money·식별자 VO를 추가하지 않았다.
- 서비스의 대상 선택·우선순위와 계산기 한도 분기는 enum을 사용한다. 공개 응답의 문자열 코드와 숫자 값은 그대로다. DTO 패키지 이동은 하지 않았다.
- 가독성: 종류와 참조의 인자 순서 혼동을 Target으로 줄였고, 숫자인지 표 참조인지 계산부가 원문을 보고 추측하지 않는다. 경계에서 미해석 값을 보존하는 비용과 domain 모델의 중첩 타입 수는 늘었다. API의 Number 타입과 조건 키의 의미 해석은 기존 계약으로 남는다.
- 검증: 기존 숫자·표 끝점·원문 절사·방향·대상 조건 회귀를 유지하고 미확인 한도 코드·숫자 해석 실패·NOT_STATED 기본 절사를 추가 검증한다. 최종 `.\gradlew.bat build` 성공: 전체 328개 테스트 실패·오류 0, NullAway·Checkstyle main/test·빌드 통과. 초기 스타일 검사의 긴 행·후행 공백은 수정했다. `git diff --check`도 통과했다.
- 전달 상태: 추가 변경은 미stage·미커밋·미push다. 기존 커밋은 수정하지 않았다. 위 enum 커밋 검토안의 동일 파일 목록에 포함되며 추가 도메인 타입은 DepositConversionRule 내부에 있다.

## 조회 시점의 직접 enum 매핑

- 사용자 요청에 따라 findConversionRules는 JSON 행을 toConversionRule에 넘긴다. 이 조회 매핑에서 direction·TargetKind·LimitKind·RoundingPolicy를 enum으로 읽은 뒤 도메인 생성자에 전달한다.
- 도메인의 ConversionDirection/TargetKind/LimitKind.fromCode(String) 및 Rounding.fromCode(String)는 제거했다. 이제 도메인 API는 enum을 받고, 코드 문자열과 JSON 값 해석은 infrastructure 안에서 수행한다. Limit.fromRaw는 enum 종류와 숫자/참조 원문만 받는다.
- readEnum은 JSON 문자열과 enum 이름을 매칭하며 누락·알 수 없는 코드를 지정된 UNSUPPORTED로 보존한다. 미기재 절사의 기본값·미지원 절사 원문·기존 HTTP 응답과 4종 상태는 유지한다.
- 추가한 ConversionRuleMappingTest는 정상 enum/숫자 매핑, 미지원 코드가 조회 예외가 되지 않는 것, 누락·null·빈 값·NOT_STATED·비문자열 절사 기준의 기존 FLOOR_WON 처리를 검증한다.
- 초기 compileTestJava·NullAway는 통과했고 스타일 검사에서 테스트의 긴 행 1건을 발견해 수정했다. 최종 `.\gradlew.bat build` 성공. 전체 331개 테스트 실패·오류 0, NullAway·Checkstyle main/test·빌드 통과. `git diff --check`도 통과했다.
- 가독성: findConversionRules는 조회·순회만 하고 JSON과 도메인 필드 대응은 toConversionRule 한곳에서 확인한다. enum 이름을 읽는 공통 처리는 실제 사용하는 조회 구현 내부에만 두었다. API DTO 패키지는 이동하지 않았다.
- 커밋 검토안은 기존 메시지·파일 목록에 `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/ConversionRuleMappingTest.java`를 추가한다. 이번 변경도 미stage·미커밋·미push다.

## toConversionRule 가독성 보완

- 사용자 리뷰를 반영해 생성자 인자에 중첩되어 있던 한도 종류·값 해석과 null 분기를 readConversionLimit로 분리했다. 규정이 없는 경우와 규정은 있으나 값이 미확인인 경우의 차이를 이 메서드에서 확인한다.
- Target·Limit·Rounding은 의미 단위로 읽고, 이율과 대상 제한 존재 여부도 이름 있는 지역 변수로 계산한 뒤 생성자에 전달한다. 생성자 안에는 해석한 값과 단순 필드 조회만 남긴다.
- 별도 저장 DTO·빌더·공용 매퍼를 추가하지 않았다. 긴 도메인 생성자는 남아 있지만 JSON 분기의 세부사항까지 동시에 추적할 필요가 없도록 정리했다. 단순 필드마다 메서드를 만들지는 않았다.
- 검증은 기존 매핑 테스트·서비스·API 회귀와 전체 build로 수행한다. 최종 `.\gradlew.bat build` 성공: 전체 331개 테스트 실패·오류 0, NullAway·Checkstyle main/test·빌드 통과. `git diff --check`도 통과했다. 이번 변경도 미커밋이며 앞선 추가 커밋 검토안의 동일 파일 목록에 포함된다.

## 후속 변경의 단위별 커밋

사용자가 단위별 커밋을 승인했다. 앞선 미커밋 표기는 각 작업 당시 상태이며 이 절의 전달 상태로 갱신한다. 기존 세 커밋의 목적은 유지하고 추가 변경을 아래 세 단위로 나눈다. 각 파일은 개별 경로로 stage 후 status·cached diff를 검토한다.

- 메시지: `refactor: [S15P31A303-381] 접수 상태 판단과 라벨 조립 분리`
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptStatus.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/domain/ReceiptStatusTest.java`

- 메시지: `refactor: [S15P31A303-381] 전환 규칙 타입과 계산·조회 책임 정리`
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/ConversionDirection.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionRule.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/domain/DepositConversionCalculator.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/application/DepositConversionService.java`
  - `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeQuery.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/domain/DepositConversionCalculatorTest.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/application/DepositConversionServiceTest.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeEvidenceServiceTest.java`
  - `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/ConversionRuleMappingTest.java`

- 메시지: `docs: [S15P31A303-381] 후속 리팩터링과 검증 결과 기록`
  - `docs/plan/backend/S15P31A303-381-deposit-conversion.md`
  - `docs/result/backend/S15P31A303-381-deposit-conversion.md`

원격 develop은 918b8d2까지 갱신됐고 이번에는 backend 변경도 포함한다. 미공개 로컬 커밋을 정리한 뒤 origin/develop으로 rebase하고 전체 build를 다시 검증한다. push·MR은 하지 않는다. 최종 검증·전달 상태는 아래에 기록한다.


### 최신 반영 후 최종 검증·전달 상태

- `git rebase origin/develop`: 918b8d2 기준으로 미공개 로컬 커밋 6개를 충돌 없이 재적용했다. 기존 커밋 해시는 변경됐다. 전환 규칙 구현 파일은 rebase 전후 동일하다.
- backend에서 `.\gradlew.bat build`: 성공. 전체 337개 테스트 실패 0·오류 0, NullAway·Checkstyle main/test·빌드 통과. develop의 backend 변경을 포함해 전체 검사를 다시 실행했다.
- 후속 변경은 접수 상태 리팩터링, 전환 규칙 타입·계산·조회 정리, 문서의 3개 로컬 커밋으로 전달한다. 문서 커밋에 이 최종 검증 기록을 포함한다. push·MR·머지는 하지 않았다.
- 미충족 조건인 AI 담당자의 절사 원문 확인·실제 건설 공고 표 대조·리뷰·사람의 머지는 유지한다.
