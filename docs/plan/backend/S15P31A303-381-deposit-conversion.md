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
