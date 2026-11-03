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
