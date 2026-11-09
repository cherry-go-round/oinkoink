# S15P31A303-311 — 같은 공고일·같은 상품 중복신청 안내

## 티켓·완료 기준

- 티켓: [S15P31A303-311](https://ssafy.atlassian.net/browse/S15P31A303-311) (3 SP, `진행 중`)
- 브랜치: `feat/S15P31A303-311-same-notice-date-guidance`
- 크기: 큼. B1·B14·B15의 공통 응답 계약, 공고 조회와 업무 규칙을 함께 변경한다.
- 완료 기준:
  - [ ] B14에서 신규 공고의 현재 공개 조항도 읽되 `SAME_NOTICE_DATE`에만 사용한다. `DOC_SUBMITTED`·`RESERVE_HOLD`는 기존 공고 조항만 사용한다.
  - [ ] 서로 다른 공고의 상품 키와 확정 공고일이 같고 양쪽 중 한 곳 이상에 유효한 조항이 있으면 안내한다. 날짜가 없거나 확인 필요이면 단정하지 않는다.
  - [ ] 신청 완료부터 안내하고 종료·계약 완료·삭제 시 해제한다. 직접 입력이나 조항이 없는 경우를 제외하되 제한 없음으로 단정하지 않는다.
  - [ ] 같은 기록·제한의 양쪽 조항은 한 건으로 합치고 기존 공고 조항을 우선한다. 근거 조항의 공고를 응답한다.
  - [ ] B1·B15는 기록 공고에 조항이 있을 때 안내하고 기존 공고·상태·공고일·근거를 표시할 값을 내린다. 자격 결과·기관 이동 버튼은 변경하지 않는다.
  - [ ] 개발 DB의 추출 여부를 확인하고 없으면 AI 담당에게 알린다.
  - [ ] 날짜·상품·조항 위치·종료·삭제·원문 충돌 테스트 통과, API 명세 갱신, 코드 리뷰와 실제 머지 완료.

## 왜 필요한가

현재 188 공통 대조는 `DOC_SUBMITTED`·`RESERVE_HOLD`만 처리하고 상세 조회는 기존 신청 공고의 조항만 읽는다. 같은 공고일 제한은 새 공고에만 명시되어도 양쪽에 적용될 수 있어, 확정된 공고일과 상품을 비교하고 근거 출처를 보존해야 한다. 안내는 자격 판정이나 실제 신청 상태 변경이 아니다.

## 조사 결과와 제안 설계

- 현재 `findRecords`는 본인의 공고 연결·진행 중 기록과 현재 공개 차수의 조항을 읽고, 직접 입력·종료·삭제를 제외한다. `findProductKey`만으로는 신규 공고의 공고일과 조항을 얻지 못한다. `Facts`에는 기존 공고일과 `noticeDateConfirmed`가 있다.
- `sourceNoticeId`·`sourceNoticeName`은 현재 근거 공고를 가리킨다. 신규 공고에만 근거가 있으면 신청 기록 공고와 달라지므로, 의미를 바꾸지 않고 기록 공고의 ID·이름, 기록 상태 및 확정 공고일을 별도 nullable 응답 필드로 제안한다. `restrictionId`와 `sourceNoticeId`의 조합으로 A8을 연다. 이름과 문형은 아래 열린 질문에서 확인한다.
- B14는 대상 공고의 현재 버전·공개 차수·상품·공고일·`SAME_NOTICE_DATE` 조항을 읽는다. 기존 기록과 다른 공고인지, 두 상품 키가 정확히 같은지, 양쪽 공고일이 `CONFIRMED`이고 같은지 확인한다. 조항은 검증 통과와 근거 연결이 있어야 한다. 기존 조항을 먼저 선택하고 없을 때만 신규 조항을 선택해 기록당 해당 제한을 한 번만 낸다. 기존 두 제한의 대조 흐름은 그대로 유지한다.
- B1·B15는 다른 신청 기록과 짝짓지 않고 기록 자신의 유효한 조항으로 이 기록이 만들 수 있는 제한을 안내한다. 날짜는 확정값만 제공하고 미확인 날짜로 같은 날짜라고 주장하지 않는다. 기록별 한 줄 선택에 사용하는 기존 정렬과 다른 안내와의 겹침을 검증한다.
- 계약 완료 및 완료·종료 사유가 있는 기록은 제외한다. `UNKNOWN`은 실제 신청 여부가 불명확하므로 상태 확인 문형을 제안한다. 원문 충돌·지역 범위가 있으면 제한을 단정하지 않는 문형을 쓴다. 어떤 문형과 해제 이벤트를 공개할지는 승인받는다.
- 근거 버전·차수는 선택한 조항의 소유 공고에서 전달한다. 기존 Accepted ADR 0013을 따라 BE는 문형·값을 내리고 화면 문장은 FE가 만든다. DB 스키마·신규 의존성 추가는 예상하지 않는다.

## 할 일 — 파일 단위

아래 경로의 `.../housingapplication/`은 `backend/src/main/java/com/oinkoink/domain/housingapplication/`, 테스트 경로는 `backend/src/test/java/com/oinkoink/domain/housingapplication/`을 뜻한다.

- `.../domain/MultipleApplicationRule.java` 및 필요 시 `.../domain/SameNoticeDateRule.java`: 같은 날짜 제한의 대상·상태·충돌 문형과 기존 규칙의 분리를 구현한다.
- `.../application/MultipleApplicationReviewQueryRepository.java`, `.../infrastructure/JdbcMultipleApplicationReviewQueryRepository.java`: 신규 공고의 현재 공개 차수와 상품·확정도·조항·근거를 조회한다. 기존 공고의 조회·삭제/소유권 조건은 유지한다.
- `.../application/MultipleApplicationReviewService.java`: B14 양쪽 조항 선택·중복 제거와 B1·B15 기록 조항 안내를 조정한다.
- `.../application/MultipleApplicationNoticeAssembler.java`, `.../application/dto/response/MultipleApplicationNoticeResponse.java`: 승인된 응답 값과 문형을 연결하고 기존 항목·정렬과의 호환성을 유지한다.
- `.../presentation/api/NoticeMultipleApplicationApi.java`, `MultipleApplicationNoticeApi.java`, `NoticeMultipleApplicationExamples.java`: 공개 설명·예시를 실제 계약과 일치시킨다.
- 테스트의 `domain/MultipleApplicationSpecificationTest.java` 및 필요 시 새 규칙 테스트, `application/MultipleApplicationReviewServiceTest.java`, `MultipleApplicationNoticeAssemblerTest.java`, `MultipleApplicationNoticeIntegrationTest.java`, `infrastructure/JdbcMultipleApplicationReviewQueryRepositoryTest.java`, `presentation/MultipleApplicationNoticeControllerTest.java`: 규칙·조회·응답·회귀를 검증한다. 필요한 기존 B14 테스트도 보강한다.
- `docs/api/notice-analysis-api.md`: 변경 이력과 B1·B14·B15 필드, 근거 소유자, 문형·빈 결과·예시를 갱신한다.
- `docs/result/backend/S15P31A303-311-same-notice-date-guidance.md`: 실제 검증·개발 DB 확인·리뷰/머지 및 남은 위험을 기록한다. 필요하면 모듈 README와 중요한 계약 설계의 ADR 및 목록도 갱신한다.

## 검증 — 단계 → 확인 방법

- 규칙 테스트 → 같은/다른 날짜·상품·같은 공고, 양쪽 확정·날짜 없음·`NEEDS_REVIEW`, 기존만/신규만/양쪽/조항 없음, 미검증·근거 없음, 양쪽 중복과 기존 우선, 원문 충돌·지역 범위, `SUBMITTED`부터 각 상태·`UNKNOWN`·계약 완료를 확인한다.
- 저장소·서비스·API 통합 테스트 → 현재 공개 차수만 사용하고 비공개·오래된 조항을 쓰지 않는지, 새 조항이 두 기존 제한에 영향을 주지 않는지, 사용자 격리·직접 입력·종료·삭제 후 다음 조회 해제, B1·B14·B15 응답과 근거 공고 및 정렬·기존 규칙을 확인한다.
- 개발 DB → 허용된 읽기 전용 접속이 제공되면 `housing.multiple_housing_applications_restriction`의 `restriction_codes_json`에서 `SAME_NOTICE_DATE` 존재 여부를 확인하고, 현재 공개 차수·검증 상태·근거 연결도 별도로 확인한다. 회원 데이터·비밀값은 조회하거나 기록하지 않는다. 접근 불가면 미확인으로 남기고 담당자에게 조회를 요청한다. 실제로 없으면 AI 담당에게 알리되 담당·전달 경로를 확인한다.
- 전체 검사 → 최신 기준 브랜치 반영 후 `backend/`에서 `.\gradlew.bat build`를 실행한다(Windows, Docker Desktop 필요). 실패·실행 불가와 실제 결과를 기록하며, 기존 188·312·380 회귀를 포함한다.
- 문서·가독성 → API 명세와 실제 JSON 및 A8 호출을 대조하고, 선언·생성·사용 흐름을 검토해 결과 문서에 근거와 한계를 기록한다.
- 코드 리뷰와 실제 머지 → 사람의 리뷰·머지 후에만 완료 여부를 확인한다. AI는 머지하지 않는다.

## 하지 않을 것

- 신청 상태 자동 변경, 자격 판정 생성, 신청 버튼·기관 이동 변경, 제한 없음 확정, 세대 전체 대조.
- `DOC_SUBMITTED`·`RESERVE_HOLD`에 신규 공고 조항을 적용하거나 312·380의 규칙을 재설계하는 일.
- 비밀값 노출, 개발 DB 쓰기, 무관한 리팩터링·마이그레이션·의존성 추가.
- 사용자 승인 전 구현, 별도 승인 없는 커밋·push·MR 생성, AI의 머지.

## 열린 질문 — 구현 전 확인 요청

1. **응답 계약 제안:** 기존 `sourceNoticeId`·`sourceNoticeName`을 근거 조항 공고로 유지하고, `SAME_NOTICE_DATE`에만 신청 기록 쪽 `recordNoticeId`·`recordNoticeName`, `recordStatus`, `noticeDate`를 추가하며 다른 안내에서는 `null`로 두어도 될까요? 신규 조항만 있는 B14에서도 기록 공고와 근거 공고를 각각 식별할 수 있습니다. FE 초안과 필드명 일치는 아직 확인하지 못했습니다.
2. **문형·해제 제안:** 신청 완료 이후 정상 상태에서는 기존 `RESTRICTED`, 원문 충돌·지역 범위에는 `MAY_BE_RESTRICTED`, `UNKNOWN`에는 `STATUS_UNKNOWN`을 재사용하고, 실제로 신청 기록이 종료될 때까지라는 의미를 표현할 새 `releaseEvent`를 추가해도 될까요? 기존 `STATUS_END`는 계약 또는 예비 지위 종료로 문서화되어 있어 그대로 쓰면 의미가 다릅니다. 카드용 문장에 기존 문형 재사용이 적절한지 FE와 확인이 필요합니다.
3. 개발 DB는 서버 내부망에만 있는 것으로 문서화되어 있습니다. 읽기 전용으로 확인할 수 있는 승인된 접속 경로 또는 담당자의 조회 결과를 제공해 주실 수 있나요? 조항이 없으면 알릴 AI 담당자·채널도 알려 주세요.
