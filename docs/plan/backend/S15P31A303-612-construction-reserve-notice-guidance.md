# S15P31A303-612 — 공고 상세의 건설형 예비 지위 영향 안내

## 티켓·완료 기준

- 티켓: [S15P31A303-612](https://ssafy.atlassian.net/browse/S15P31A303-612)
- 브랜치: `feat/S15P31A303-612-construction-reserve-notice-guidance`
- 크기: 큼. B14 공통 대조 흐름과 기존 `RESERVE_REPLACED` 규칙·응답 계약을 함께 확장한다.
- 선행: S15P31A303-311·S15P31A303-312는 `완료` 상태이며 `develop`에 머지되어 있다.
- 완료 기준:
  - [ ] 기존 기록이 건설형 4종 예비입주자이고 보는 공고가 같은 법정 유형이면 B14에 `FUTURE_IMPACT` 한 줄을 낸다. 기관은 가리지 않는다.
  - [ ] 두 공고 중 한 곳에만 유효한 `RESERVE_REPLACED` 조항이 있어도 적용한다.
  - [ ] 공고일 → 접수 시작일 → 발표일 순서로 지위 영향 공고를 정하고, 정할 수 없으면 둘 중 하나라는 조건부 미래 문형을 사용한다.
  - [ ] 근거 조항의 공고를 `sourceNoticeId`·`restrictionId`로 응답하고, 영향 공고는 근거 공고와 별도로 식별한다. 원문 충돌은 가능성 문형으로 전달한다.
  - [ ] 법정 유형이 다르거나 4종 밖·조항 없음·기존 기록이 예비가 아니면 안내하지 않는다.
  - [ ] 분기 테스트, B14 API 명세·문서, 리뷰·실제 머지 완료.

## 왜 필요한가

312는 B1·B15의 두 신청 기록을 대조하지만, 612는 사용자가 새 공고 상세(B14)를 보고 있을 때 기존 건설형 예비 기록과의 지위 영향을 안내해야 한다. 신규 공고를 기존 기록과 같은 대조 후보로 취급하되, B14의 기존 `DOC_SUBMITTED`·`RESERVE_HOLD` 조항 선택과 신청 상태·버튼·기관 이동 동작은 변경하지 않는다.

## B14 응답 계약 보완 — 사용자 승인

- B14에서만 기존 예비 기록 각각을 현재 보는 공고와 대조한다. 기록끼리 비교하지 않으며, 조건을 만족하는 **기록·대상 공고 쌍당 최대 한 줄**을 낸다. 순서를 정할 수 없어도 중복하지 않는다.
- 응답 항목의 `applicationId`는 항상 실제 기존 기록 ID다. `sourceNoticeId`·`restrictionId`는 조항의 소유 공고·조항이며 영향 공고를 뜻하지 않는다. 유효한 조항이 양쪽에 있으면 기존 기록 공고의 조항을 우선한다.
- 제안 필드 `affectedNoticeId`·`affectedNoticeName`: 순서가 확정되면 예비 지위가 없어질 수 있는 먼저 나온 공고의 ID·이름을 넣는다. 날짜를 결정할 수 없으면 둘 다 `null`이다. 이름은 기존 공고명 표기 방식을 따른다. 두 공고를 문장에 쓸 수 있도록 기존 기록 공고와 현재 대상 공고의 ID·이름도 각각 식별 가능하게 제공하고, 기존 필드의 의미는 바꾸지 않는다.
- B14 전용 문형을 새로 제안한다. `RESERVE_FUTURE_MAY_BE_REPLACED`는 「이 공고에서 예비로 선정되면 {affectedNoticeName}의 예비 지위가 없어질 수 있어요」, `RESERVE_FUTURE_ONE_OF_TWO`는 「이 공고에서 예비로 선정되면 기존 공고와 이 공고 중 한 곳의 예비 지위가 없어질 수 있어요」를 의미한다. 원문 충돌도 확정 표현 없이 같은 가능성 문형을 사용한다. 실제 문장 생성은 [ADR 0013](../../../backend/docs/adr/0013-multiple-application-wording-owner.md)에 따라 FE가 맡는다.
- 기존 B1·B15의 문형과 JSON 계약, B14의 다른 안내를 유지한다. 공통 DTO에 필드를 추가할 때 다른 응답에 새 `null` 필드가 노출되지 않도록 직렬화 계약을 확인한다. 새 B14 문형은 기존 FE가 모르면 안내를 숨길 수 있으므로 FE 반영·배포 순서 확인을 남은 과제로 기록한다.
- 위 필드·문형 이름과 양쪽 조항 우선순위는 사용자 확인을 받았다. 공개 계약 선택의 배경·대안은 [ADR 0023](../../../backend/docs/adr/0023-b14-future-reserve-impact.md)에 기록한다.

## 독립 검증 후 조회 경계 보완 — 사용자 승인

- **공개 차수 부재**: 현재 공고 버전·법정 유형을 확인할 수 있지만 현재 공개 차수가 없는 쪽도 B14 예비 대조 후보로 보존한다. 이 경우 현재 공고 버전의 확정 공고일과 공고·유형 정보만 사용하고, 일정·조항·모집단위 지역은 미확인으로 취급한다. 유효한 조항은 반드시 반대편의 **현재 공개 차수**에서 읽는다. 현재 버전이나 유형을 확인할 수 없으면 추측하지 않는다. 과거·미공개 차수의 추출값은 사용하지 않는다.
- **다른 규칙 보호**: 위 후보 확장은 B14 `RESERVE_REPLACED` 경로에만 적용한다. B1·B15와 B14의 `DOC_SUBMITTED`·`RESERVE_HOLD`·`SAME_NOTICE_DATE`가 공개 차수 없는 후보를 새로 사용하지 않도록 기존 조회·판정 경로를 유지한다.
- **신청 구분 미선택**: B14 예비 대조의 접수·발표일은 신청 구분이 없으면 공통 일정뿐 아니라 가능한 구분별 공개 일정을 모두 살펴 단일 확정 날짜일 때만 비교한다. 서로 다른 날짜나 미정 일정이 섞이면 해당 날짜는 미확인으로 처리한다. 구분이 선택된 기록은 기존처럼 해당 구분과 공통 일정을 사용한다. 다른 규칙의 일정 계산은 바꾸지 않는다.
- 공통 일정이 없을 때 어떤 공개 신청 구분에 해당 일정 행이 없으면 그 구분은 미확인이다. 공통 일정이 있으면 공통 일정과 확인된 구분별 일정을 함께 비교한다. 공통 일정이 없을 때 모든 구분에 같은 확정 일정이 있는 경우도 검증한다.
- **공고 짧은 이름**: 대상 공고에도 기존 기록과 같은 현재 공개 차수의 모집단위 지역 판별을 적용한다. 단일 지역과 공급유형명 모두 확인할 수 있을 때만 짧은 이름을 쓰고 그 외에는 원문 제목을 쓴다.
- **문서 예시**: B14와 B15의 OpenAPI 응답 예시를 분리하고 B14 설명에 유효한 근거 조건을 명시한다.
- **추가 검증**: 공개 차수가 없는 기록·대상의 양방향, 비공개·이전 조항 및 일정 배제, 선택·미선택 구분별 날짜 충돌과 동일 날짜, 대상의 단일·불명확 지역명, 기존 B14·B1·B15 회귀 및 생성 OpenAPI 예시를 테스트한다.
- 독립 재검토에 따라 일정 행이 없는 구분과 공통 일정의 경계 및 과거 신청 구분의 현재 일정 연결을 추가 검증한다. 예비가 아닌 기록은 B14 예비 전용 상세 조회에서 제외한다.
- 공개 조항만 사용한다는 원칙을 유지하면서 B14에서 비교할 공고 사실의 범위를 넓히는 위 보완안을 사용자에게 승인받았다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/ReserveReplacementRule.java`, `MultipleApplicationRule.java`: B1·B15 짝짓기를 유지하면서 B14의 독립적인 쌍별 비교, 영향 방향, 조건부 미래 문형과 조항 우선순위를 표현한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewService.java`: `findForNotice`에 `RESERVE_REPLACED`만 추가하고, 기존 단일 기록 규칙에는 신규 공고 조항을 전달하지 않는다. 복수 기록 간 간섭 없이 실제 기록 ID·영향 공고·근거 버전을 보존한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewQueryRepository.java`, `JdbcMultipleApplicationReviewQueryRepository.java`: 현재 공개 차수에서 대상 공고의 법정 유형·공고일·일정과 `RESERVE_REPLACED` 조항을 읽는 기존 `findNotice` 계약을 검토·보완한다. SQL·매핑은 현재 공개 조항 기준을 유지한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationNoticeAssembler.java`, `application/dto/response/MultipleApplicationNoticeResponse.java`: 승인된 B14 `FUTURE_IMPACT` 응답 계약과 근거·영향 공고를 조립하고 B1·B15 회귀를 보존한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/api/NoticeMultipleApplicationApi.java`, `NoticeMultipleApplicationExamples.java`: B14에서 `RESERVE_REPLACED`가 내려오는 조건과 예시를 OpenAPI에 반영한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/api/MultipleApplicationNoticeApi.java`, `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: B15 예시를 분리하고 생성 문서를 검증한다.
- `docs/api/notice-analysis-api.md`: B14 설명, 문형·빈 결과·근거 공고 필드를 갱신한다.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/domain/ReserveReplacementRuleTest.java`: 대상 공고 조항 위치, 날짜 순서, 불확실 날짜, 법정 유형·상태·종료·직접 입력 제외, 충돌 문형 테스트를 보강한다.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewServiceTest.java`, `application/MultipleApplicationNoticeIntegrationTest.java`, `infrastructure/MultipleApplicationReviewIntegrationTest.java`, `presentation/NoticeMultipleApplicationControllerTest.java`: B14 신규 공고 대조와 기존 B14·B1·B15 회귀를 검증한다.
- `docs/result/backend/S15P31A303-612-construction-reserve-notice-guidance.md`: 실제 검증·개발 DB 확인·리뷰·머지 상태를 기록한다.
- `backend/docs/adr/`: 관련 기존 ADR의 상태·범위를 검토하고 공개 계약 설계 선택을 승인 후 기록하며 목록을 갱신한다.

## 검증 — 단계 → 확인 방법

- 규칙 → 공고일·접수 시작일·발표일 순서, 세 날짜 동일·불확실, 양쪽 조항·한쪽 조항·조항 없음·충돌을 단위 테스트로 확인한다.
- 후보 조건 → 대상·기록의 법정 유형, 기록 상태 `RESERVE`, 기관 무관, 4종 밖·당첨·신청 완료·계약 완료·종료·직접 입력 제외를 확인한다.
- 서비스 → B14에만 `RESERVE_REPLACED`를 추가하고 `DOC_SUBMITTED`·`RESERVE_HOLD`는 기존 기록 조항만 사용하는지 확인한다. B1·B15의 기존 312 동작도 회귀한다.
- 독립 검증 재현 → 두 날짜 방향의 영향 공고, 양쪽 조항 시 기존 기록 우선, 날짜 불확실·동일 시 쌍당 한 줄, 복수 기록의 서로 간섭 없는 대상별 대조 및 다른 유형 대상에서 무관한 안내가 없는지 확인한다.
- 저장소·통합 → 현재 공개 차수의 조항·공고일·일정을 사용하고 비공개·이전 차수를 사용하지 않는지 Testcontainers 통합 테스트로 확인한다.
- API → 실제 B14 JSON에 영향 공고와 조건부 미래 문형이 전달되고 미확정은 `null`인지, 근거 소유자·기존 기록·대상 공고가 구분되는지 확인한다. B1·B15와 다른 B14 항목의 직렬화 회귀도 확인한다.
- 전체 검사 → `backend`에서 README에 정의된 Checkstyle 및 `./gradlew.bat --no-daemon build`를 실행한다. Docker/Testcontainers 실행 불가 시 실제 사유를 결과 문서에 기록한다.
- 개발 DB → 승인된 읽기 전용 경로가 제공될 때만 `RESERVE_REPLACED` 추출·검증·근거 연결을 확인하며, 현재 접근 불가하면 미확인으로 기록한다.

## 하지 않을 것

- B1 카드·B15 기록 간 `RESERVE_REPLACED` 규칙 재설계.
- `SAME_NOTICE_DATE`, `MOVE_IN_CLEAR`, `DOC_SUBMITTED`, `RESERVE_HOLD`의 업무 규칙 변경.
- 자격 결과, 신청 상태, 신청 버튼, 기관 이동, 실제 기록 상태 자동 변경.
- 4종 밖 법정 유형·세대 전체 대조·특정 단지명 매칭·제한 없음 확정.
- DB 마이그레이션·신규 의존성 추가.

## 열린 질문

- FE 반영·배포 순서와 담당자 확인은 남아 있다.
