# S15P31A303-381 — 보증금 전환 예상 금액 계산 API

## 티켓·완료 기준

- 티켓: [S15P31A303-381](https://ssafy.atlassian.net/browse/S15P31A303-381), 조회 시 진행 중.
- 브랜치: `feat/S15P31A303-381-deposit-conversion` (`origin/develop` 6448edc 기준).
- 크기: 큼. 금액 계산 규칙과 A8 근거 연결 계약을 함께 다룬다.
- 선행: 299 임대조건 조회·286 전환 기준 추출은 Jira상 완료. 314는 A19 전세임대 계산만 담당하며 서로 선행이 아니다.
- 완료 기준:
  - [ ] 로그인한 사용자가 `GET /api/notices/{noticeId}/rent-conditions/{rentConditionId}/conversion`으로 단계 전체를 조회한다. 계산 입력·결과를 저장하지 않는다.
  - [ ] `AVAILABLE`, `NO_RULE`, `RULE_INCOMPLETE`, `NO_BASE_AMOUNT`와 방향별 규칙 부재·필수 기준 누락을 구분한다. 비가용 상태는 directions·steps가 빈 배열이다.
  - [ ] 단위 맞춤 → 최대 전환 끝점 → 방향별 산식 → 비율·개월·하한 제한 → 절사 순서를 지킨다.
  - [ ] steps는 보증금 오름차순·중복 없이 기본값과 단위로 나뉘지 않는 한도 끝점을 포함하고 제한 밖 단계는 제외한다.
  - [ ] formulaText는 원문 표시만 하며 target_restriction은 개인 판정 없이 restricted로 안내한다.
  - [ ] noticeDate·방향별 evidenceCount와 A8 CONVERSION_RULE 근거 연결을 제공한다.
  - [ ] 매입 300만원 증액 시 월 15,000원 감소·감액 시 8,750원 증가, 상태·끝점·절사·건설 최대전환 표를 원 단위로 검증한다.
  - [ ] AI 담당자와 rounding 원문 패턴을 확인하고 API 문서·리뷰·사람의 실제 머지까지 확인한다.

## 왜 필요한가

A18은 서버가 공고 기준으로 선택 가능한 보증금·월임대료를 한 번에 계산하는 API다. 현재 A17은 기본 금액·최대전환 금액과 conversionAvailable을 제공하지만 계산 API는 없다. 전세임대 지원금 산식(A19)과 분리해 방향별 금리·한도·절사를 일관되게 적용한다.

### 확인한 기존 명세·구현

- [FE-BE 명세 A18](../../api/notice-analysis-api.md#a18-보증금-전환): steps 방식·4종 상태·계산 순서·기본 절사 기준을 따른다. 문서에 남은 담당 티켓 314 및 “286 시작 전” 표기는 구현 시 실제 현황으로 고친다.
- [286 결과](../../result/ai/S15P31A303-286-doc-conversion.md): supporting_objects_json의 conversion_rule을 사용한다. 원문에 절사 기준이 없으면 FLOOR_WON이며 target_restriction은 실제 추출하지 않았다고 기록되어 있다.
- `NoticeQuery`·`JdbcNoticeQuery`: A17용 ConversionTarget(kind/ref)만 읽는다. 계산용 규칙 전체 조회를 추가하고 기존 A17 계약은 유지한다.
- `NoticeEvidenceService`·명세 A8: TRACK·SELECTION_METHOD·RENT_CONDITION만 지원한다. CONVERSION_RULE 추가와 subjectId 연결을 함께 명세화해야 한다.
- AI `schema/models.py`, `extract/convert_docs.py`, `extract/prompts.py`: 방향·이율·단위·한도·조건별 applies_if_key가 있으며 rounding은 문자열이다. 계산에 원문 산식을 실행하지 않는다.
- Accepted ADR 0002의 Controller 명시적 ApiResponse 래핑, 기존 null 계약과 현재 공고 버전 조회 방식을 유지한다.

## 할 일 — 파일 단위

경로는 `backend/src/main/java/com/oinkoink/domain/notice/` 기준이며 신규 이름은 아래와 같이 제안한다.

1. `application/NoticeQuery.java`, `infrastructure/JdbcNoticeQuery.java`: 전환 규칙 ID·적용 범위·대상 구분·방향·이율·단위·한도·하한·산식 원문·절사·제한·근거를 읽는 조회 계약 추가. 최신 공개 차수에 속한 임대조건만 선택하고 다른 공고·차수의 ID는 기존 오류 처리에 맞춰 거절한다. JSON과 DB 스키마는 변경하지 않는다.
2. `domain/DepositConversionCalculator.java` 및 필요한 값 타입·package-info.java: 외부 조회와 분리한 계산 규칙 구현. 금리와 중간 계산은 BigDecimal로 처리하며 최종 금액에만 확인된 절사·반올림을 적용한다. TABLE 끝점, RATIO_OF_RENT·MONTHS_OF_RENT·RATIO_OF_DEPOSIT, rentFloor를 명시적으로 처리한다. 표의 최대전환 월임대료를 계산 실패를 숨기는 덮어쓰기 값으로 사용하지 않는다.
3. `application/DepositConversionService.java`, `DepositConversionResponse.java`: 공고·행·적용 규칙 조회와 4종 상태 조립. 존재하지 않는 방향은 생략하되 존재하는 규칙의 필수 기준 누락은 RULE_INCOMPLETE로 구분한다. 복수 상태가 겹치는 우선순위는 열린 질문 확인 후 고정한다.
4. `presentation/NoticeDetailApi.java`, `NoticeDetailController.java`: 기존 상세 API에 A18 경로와 문서 추가. 로그인·성공 래핑·오류 형식 재사용. 사용자별 판정 호출과 저장은 추가하지 않는다.
5. `application/NoticeEvidenceService.java`, `presentation/NoticeEvidenceApi.java` 및 필요한 조회 코드: CONVERSION_RULE 대상의 존재·현재 차수 검증과 근거 반환. 권장 subjectId는 추출 conversion_rule_id이며 A18 directions에서 이를 식별할 공개 필드 추가 여부는 승인 후 반영한다.
6. `backend/src/test/java/com/oinkoink/domain/notice/`: 계산기 단위 테스트, application 서비스 테스트, 조회 JSON 매핑·근거 회귀 테스트, Controller 인증·404·응답 계약 테스트 추가. 기존 A17 conversionAvailable 동작도 회귀 확인한다.
7. `docs/api/notice-analysis-api.md`: A18·A8의 확정 계약, 상태 우선순위·규칙 한도 의미·절사 목록·근거 ID를 반영한다. `docs/result/backend/S15P31A303-381-deposit-conversion.md`에 실제 검증과 남은 조건을 기록한다.

## 검증 — 단계 → 확인 방법

- 추출 계약 대조 → AI 스키마·변환 코드와 검수된 공고 근거를 대조한다. 절사 원문 목록과 복수 규칙 선택 기준을 AI 담당자에게 확인해야 하며, 문서 확인만으로 담당자 확인 완료라고 기록하지 않는다.
- 계산 → 증액·감액 예시, 네 한도 종류, 하한, 기본값, 단위 미정렬 끝점, 절사 경계·소수 이율, 누락/알 수 없는 기준을 테스트한다. 건설 공고 표와 계산 결과가 원 단위로 다르면 완료 처리하지 않는다.
- 상태·조회 → 규칙 없음·방향 하나만 존재·존재하는 방향 기준 누락·기본금액 누락·현재 버전/차수 및 적용 범위 불일치·여러 조건별 규칙을 확인한다.
- HTTP·근거 → 로그인 성공/미인증, 없는 공고/행, A8 CONVERSION_RULE의 정상·없는 ID·다른 공고 ID, noticeDate와 evidenceCount의 일치를 확인한다.
- 전체 검사 → 구현과 최신 develop 반영 후 backend에서 `.\gradlew.bat build` 1회. README에 정의된 테스트·Checkstyle·빌드·NullAway를 포함한다. DB 테스트는 Docker Desktop과 Testcontainers PostgreSQL이 필요하다. 실행 불가 시 원인과 미검증 범위를 기록한다.
- 계획서 단계 → `git diff --check`와 문서 내용·링크 검토만 수행한다. 구현 전이므로 애플리케이션 검사는 실행하지 않는다.

## 하지 않을 것

- A19 전세임대 지원금·본인부담·월임대료 계산, FE 화면 구현.
- 사용자 입력 저장, formula_text 실행, 대상 제한의 개인 판정, AI 재추출·적재·DB 마이그레이션.
- 무관한 상세 서비스 리팩터링·공용 계산 프레임워크·의존성 추가.
- 사용자 승인 없는 커밋·push·MR, AI 머지. Jira 완료는 사람이 실제 머지한 뒤 확인한다.

## 열린 질문

1. **절사 계약:** 현재 지시는 FLOOR_WON·ROUND_WON을 예시로 쓰며 원문 문자열도 가능하다. 10원·100원 미만 등 실제 지원 목록과 미인식 문자열의 처리를 AI 담당자와 확정해야 한다. 제안은 미기재만 FLOOR_WON으로 기본화하고 미인식·불명확한 값은 RULE_INCOMPLETE로 처리하는 것이다.
2. **같은 방향의 복수 규칙:** 286은 SH 소유자별 기준을 applies_if_key로 나눈다. 공고/모집단위/주택형 규칙이 중복될 때의 우선순위와 임대조건 applies_if_key 대응을 확정해야 한다. 임의 첫 행 선택이나 서로 다른 대상의 한도 혼합은 하지 않는다.
3. **A8 연결:** directions에 `conversionRuleId`를 추가하고 A8 `subjectId`로 쓰는 안을 제안한다. 현재 A18 응답에는 근거 대상 ID가 없어 계약 확인이 필요하다.
4. **상태 우선순위:** 기본금액 부재와 규칙 부재/불완전이 겹치는 경우 NO_BASE_AMOUNT를 우선하는 안을 제안한다. 명세는 개별 조건만 있고 우선순위는 없다.

계획 확인 전 구현하지 않는다. 열린 질문을 확인한 뒤 확정 계약으로 계획을 갱신한다.

## 승인 후 확정한 구현 기준

- 사용자가 계획 진행을 승인했다. 미확인 절사는 RULE_INCOMPLETE, A8은 directions.conversionRuleId, 복합 누락은 NO_BASE_AMOUNT 우선을 적용한다.
- 복수 규칙은 임대조건의 applies_if_key 일치를 ALL보다 우선하고, 이후 주택형·모집단위·공고 순으로 선택한다. 동순위는 계산하지 않는다.
- 현재 원문 목록에서 확인 가능한 FLOOR_WON·ROUND_WON만 지원한다. AI 담당자의 실제 확인은 완료되지 않았으며 10원 단위 등은 추측하지 않는다.
- 테스트는 계산기·서비스·기존 JSON 표본 조회·A8·HTTP·SecurityConfig·OpenAPI 회귀를 포함한다. 공개 차수는 테스트에서도 수정하지 않는다.
- 현재 저장소 표본에는 건설 max_conversion_*가 없으므로 명세의 건설 예시 끝점은 검증하되, 검수 공고 원문 표와의 최종 대조는 별도 미충족 항목으로 남긴다.

## 후속 리팩터링 계획 — 세 메서드 코드 스멜

사용자가 지적한 `DepositConversionCalculator.calculateSteps`, `ReceiptStatus.calculate`,
`DepositConversionService.getConversion`의 가독성과 책임 분리를 다룬다. 사용자가 이 추가 계획의 진행을 승인했다.

### 할 일 — 파일 단위

- `domain/DepositConversionCalculator.java`: 필수 기준 검증, 한도 산정·제한, 단계 생성을 업무 단위로 분리한다. 검증된 이율·단위·한도·방향·절사 모드를 내부 계산 기준으로 묶는 안을 검토한다. `increase` boolean과 같은 문자열 절사 판정이 여러 곳에 흩어지지 않게 한다. 반환값을 버리는 `roundRent` 검증 호출은 절사 모드 해석으로 명확히 바꾼다. 공개 calculateSteps 계약과 계산 결과·끝점·오버플로 처리는 유지한다.
- `application/DepositConversionService.java`: 공개 메서드에 최신 행 조회 → 기본금액 확인 → 적용 규칙 조회 → 계산 결과 조립 순서만 드러낸다. 방향별 후보 선택·동순위 모호성 확인과 단계 병합을 각각 의미 있는 처리로 분리한다. 정렬 기반 우선순위·기본 단계 중복 제거·비가용 상태의 빈 배열 계약을 유지한다. IllegalArgumentException을 RULE_INCOMPLETE로 바꾸는 현재 경계를 검토하되 예외 정책 변경은 이 리팩터링에 섞지 않는다.
- `domain/ReceiptStatus.java`: 최초 시작·최종 종료를 요약하는 계산과 상태 우선순위, 활성 기간의 라벨 조립을 구분한다. 문자열 누적 reduce는 joining으로 정리한다. 상태별 한 줄 메서드를 늘리는 방식은 피한다. 현재의 접수 전 → 마감 → 수시 → 미확인 → 접수 중 우선순위와 종료 시각 제외 규칙은 유지한다.
- 대응하는 기존 `DepositConversionCalculatorTest`, `DepositConversionServiceTest`, `ReceiptStatusTest`: 기존 결과 검증을 재사용하고, 없는 경우에만 빈 기간·부분 날짜·기간 사이 공백·중복 라벨·동순위 규칙 등의 동작 회귀 사례를 보완한다. 메서드 분리 모양을 검사하는 테스트는 만들지 않는다.
- 이 결과 문서에 추가 리팩터링의 구조·검증·가독성 판단 근거를 기록한다.

### 검증

- 세 기존 테스트와 필요한 경계 사례로 외부 동작 불변을 확인한다.
- 최종 Java 변경 후 backend에서 `.\gradlew.bat build`로 NullAway·Checkstyle·전체 회귀를 실행한다.
- 선언·생성·사용부를 함께 읽고 계산 순서와 상태 우선순위가 더 직접적으로 보이는지 검토한다. 복잡도 수치만으로 완료 처리하지 않는다.

### 하지 않을 것·확인할 사항

- API·산식·절사 지원 목록·상태 우선순위 변경, 공용 전략 프레임워크·새 의존성 추가는 하지 않는다.
- 접수 기간 사이 공백을 UNKNOWN으로 바꾸는 등 정책 수정은 별도 결정이다. 현재 구현은 전체 시작·종료 사이를 RECEIVING으로 처리하며 이번에는 그 동작을 유지한다.
- 이 절의 계획 확인 후 구현한다. 추가 커밋·push 허락은 이전 커밋 승인과 구분한다.

## 추가 검토 — 파라미터 타입과 application 패키지

사용자의 후속 질문에 따른 검토안이다. 아래 타입·패키지 변경은 아직 구현하지 않았다.

- `DepositConversionRule.direction`: 도메인의 고정된 두 방향이므로 enum이 적합하다. 계산기·서비스에서 문자열 비교와 boolean 재해석을 반복하지 않게 한다. JSON 문자열 계약은 유지하며 알 수 없는 외부 코드가 500으로 바뀌지 않도록 경계에서 기존 RULE_INCOMPLETE 처리를 보존해야 한다.
- `targetKind`, `Limit.kind`: 유한한 코드 집합이므로 내부 enum 후보다. `rounding`은 원문 문자열도 올 수 있어 원문과 지원 절사 방식의 해석을 구분해야 한다. RoundingMode만으로 원문의 원·10원 등 단위까지 표현할 수 있다고 가정하지 않는다.
- `conversionRuleId`, `targetRef`, `appliesIfKey`, `formulaText`, `evidenceClauseIds`: 식별자·확장 가능한 조건 키·원문이므로 문자열을 유지한다. 이율은 BigDecimal, 원 단위 금액은 Long을 유지하고 필요한 불변값 검증을 모은다. 모든 원시값을 무조건 별도 VO로 감싸지 않는다.
- `Limit.value`: 숫자 비율·개월 수·보증금 끝점과 표 조항 참조가 같은 String에 섞여 있다. 단순 enum 치환보다 이 경계의 숫자/참조 해석을 함께 검토해야 한다. 공개 응답의 숫자 값 계약은 유지한다.
- notice/application은 현재 34개 파일이며 public record 16개, 서비스 6개, 예외 6개, 인터페이스 4개, assembler와 package-info가 섞여 있다. `application/dto/response`로 사용 사례 응답을 모으면 탐색은 개선되지만 파일 수나 서비스의 책임·결합은 줄지 않는다.
- 권장 패키지 변경은 반환 결과 DTO만 `application/dto/response`로 옮기는 최소 범위다. 조회 인터페이스·검색 조건·내부 조립 자료를 이름이 record라는 이유로 전부 dto에 넣지 않는다. 특히 NoticeListResponse는 내부 조립 자료이고 공개 HTTP 응답은 NoticePageResponse라 역할을 구별한다. judgment의 기존 dto/response와 형식을 맞출 수 있다.
- 패키지 이동 시 Controller·서비스·테스트 import, 각 새 패키지의 @NullMarked, OpenAPI 스키마·JSON 필드 이름을 함께 검증해야 한다. 전체 notice 재배치는 기존 세 메서드 리팩터링보다 범위가 커 별도 변경 단위로 다룬다.

### direction enum 변경 승인·적용

- 사용자가 direction enum 변경을 승인했다. DTO 패키지 이동과 다른 파라미터의 enum화는 적용하지 않는다.
- domain/ConversionDirection에 DEPOSIT_INCREASE·DEPOSIT_DECREASE를 정의하고, DB 경계에서 알 수 없거나 빠진 방향은 UNSUPPORTED로 보존한다. 계산 시 RULE_INCOMPLETE를 반환하며 잘못된 코드를 임의 방향으로 바꾸거나 조회 자체를 500으로 만들지 않는다.
- DepositConversionRule과 계산 기준·서비스 후보 선택은 enum을 사용한다. 공개 응답 direction 문자열과 기존 방향 정렬 순서는 유지한다.
- 계산기·서비스 테스트 생성부와 실제 JSON 조회 테스트를 갱신하고 미확인 방향·공개 응답 문자열 회귀를 확인한다.

### 나머지 파라미터 정리 승인·적용 범위

- 사용자가 나머지 파라미터 정리도 요청했다. 적용 대상은 전환 규칙·계산기·서비스·JSON 조회·대응 테스트다. DTO 패키지는 이동하지 않는다.
- 적용 대상은 Target(kind enum, ref)으로 묶고 한도 종류도 enum으로 해석한다. Limit 값은 숫자·표 참조·미해석 값을 구분해 계산 중 String 숫자 파싱을 없앤다.
- 절사는 정규화한 원문 코드와 지원 정책 enum을 함께 보존한다. 지원하지 않는 원문을 원 단위 절사로 추정하지 않는다.
- 이율·단위·하한의 nullable 의미와 BigDecimal/Long 금액 단위는 유지한다. 식별자·조건 키·산식·근거 ID는 문자열로 유지한다.
- 고정 코드의 해석은 경계에서 수행하고, 미확인 값·누락·표 끝점 우선·공개 응답 문자열/숫자·방향 순서·4종 상태가 바뀌지 않는지 검증한다.

### 조회 경계 enum 매핑 변경 승인·적용

- 사용자의 추가 요청에 따라 findConversionRules가 JSON을 읽을 때 enum을 직접 매핑한다. 도메인 enum의 fromCode(String)과 Rounding.fromCode(String)는 제거한다.
- JdbcNoticeQuery.toConversionRule에서 direction·대상·한도·절사 정책을 enum으로 읽고 도메인 생성자에 전달한다. enum 매핑은 조회 구현의 readEnum에 한정한다. JSON 계약의 문자열·숫자 형태 자체는 변경하지 않는다.
- 미지원·누락 enum의 UNSUPPORTED, 미기재 절사 FLOOR_WON, 미지원 절사 원문 보존은 유지한다. Limit.fromRaw는 typed LimitKind를 받아 숫자/참조 값만 해석한다.
- infrastructure/ConversionRuleMappingTest에서 정상 JSON·미지원 코드·절사 누락/비문자열을 검증하고 기존 회귀·전체 build를 실행한다.

### toConversionRule 매핑 가독성 보완

- 기존 승인된 조회 경계 정리 범위에서 생성자 인자에 섞인 JSON 해석을 보완한다. 별도 DTO 계층·공용 매퍼 프레임워크는 추가하지 않는다.
- 적용 대상·한도·절사는 각 값의 의미 단위로 읽는다. 한도 부재와 미해석 한도를 구별하는 분기는 readConversionLimit에 모은다. 금리·대상 제한 존재 여부는 명명한 지역 변수로 전달한다.
- 생성자에는 해석한 값과 단순 필드 조회만 남긴다. 단순 필드마다 한 줄 위임 메서드는 추가하지 않는다. JSON 계약·기본값·미지원 코드·null 처리는 기존 매핑 테스트와 전체 build로 검증한다.
