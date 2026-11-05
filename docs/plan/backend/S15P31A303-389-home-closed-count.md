# S15P31A303-389 — 홈 공고 건수에 마감 건수 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-389
- 브랜치: `feat/S15P31A303-389-home-closed-count` (최신 `origin/develop` 기준)
- 작업 크기: 보통. 기존 A20 응답 계약 확장과 회귀 검증.
- 완료 기준:
  - [ ] `closedCount`는 A11 `receiptStatus=CLOSED`의 `totalCount`와 같다. 마감 후 30일 노출 범위·접수 상태·지역 규칙을 재사용한다.
  - [ ] 기존 `upcomingCount`·`openCount`와 `region` 검증을 유지한다.
  - [ ] 실제 0건은 0으로 반환하고 조회 실패는 오류로 전파한다.
  - [ ] 테스트·OpenAPI·문서를 갱신하고 리뷰와 사람의 실제 머지를 확인한다.

## 왜 필요한가

홈 「내게 맞는 공고」의 마감 칸에 목록과 일치하는 건수를 제공한다. 현재 A20은 마감 공고를 조회 후보에서 제외하고 두 건수만 반환한다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`: 홈 집계 전용 조회 조건에서 `includeClosed=true`로 후보를 가져온다. 기존 `findRows`·지역 필터와 한 번의 기준 시각을 사용하고, `RecruitmentStatus.CLOSED`를 별도로 집계한다. 기존 두 상태 집계·검증·오류 전파는 유지한다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/HomeNoticeCountResponse.java`: 기존 두 필드를 유지하고 `long closedCount`를 추가한다.
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`: A20 OpenAPI 설명에 마감 건수와 목록과 같은 집계 범위를 명시한다.
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`: 세 필드 계약으로 기대값을 갱신하고 마감 30일 경계·경계 밖·접수 종료 경계·지역 필터·전국 공고·A11 건수 일치·빈 결과·조회 실패·판정 미호출을 검증한다.
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`: 실제 PostgreSQL fixture로 A20 마감 건수와 A11 CLOSED 목록 건수 일치, 기존 건수·지역 입력·인증 회귀를 검증한다.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: 생성된 A20 응답 스키마에 세 건수 필드가 있는지 검증한다.
- `docs/api/notice-analysis-api.md`: A20 응답 예시·필드·집계 및 오류 설명을 세 칸에 맞춘다. 관련 빠른 탐색과 화면 차이 설명도 정합성을 맞춘다.
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`: 홈 건수 계약 설명을 갱신한다.
- `docs/result/backend/S15P31A303-389-home-closed-count.md`: 구현 구조·선택 이유·실제 검증 결과·가독성 검토·남은 전달 상태를 기록한다.

## 검증 — 단계 → 확인 방법

- 구현 전 → 백엔드 메서드 네이밍·가독성 지침과 검사 실행 조건을 확인한다.
- 서비스 회귀 → 고정 Clock으로 CLOSED 노출 30일 경계와 지역별 A11 `totalCount` 일치, 기존 두 건수 불변을 확인한다.
- HTTP·DB·문서 회귀 → 기존 Testcontainers 기반 테스트에서 실제 JSON 응답·입력 오류·인증·OpenAPI 스키마를 확인한다. Docker 실행 환경이 필요하다.
- 전체 로컬 검사 → `backend`에서 `.\gradlew.bat build`를 실행한다. 테스트·Checkstyle·NullAway·빌드를 함께 확인하며 실행 불가나 실패는 그대로 기록한다.
- 문서·diff → `git diff --check`와 변경 내용 검토로 API 계약·파일 범위를 확인한다.
- 커밋·push·MR → 결과 문서 및 파일별 커밋 계획을 제시하고 각각 별도 승인을 받는다. 실제 머지 전 Jira 완료 처리는 하지 않는다.

## 하지 않을 것

- FE 화면 구현, A21/A22 변경, 판정 호출·종합 결과 필터 추가.
- 기존 지역 검증·접수 상태 계산·30일 노출 규칙 변경.
- DB 스키마·마이그레이션·의존성 추가와 무관한 리팩터링.
- 과거 티켓 계획·결과 문서 수정과 승인 없는 커밋·push·MR·머지.

## 열린 질문

- 없음. 티켓의 `closedCount` 추가 요구를 A20 변경 계약으로 따른다.

## 승인된 추가 범위

- 사용자 확인으로 `NoticeListService.findFilterChoices`의 `displayTypes` 지역 변수 타입을
  `List<@Nullable String>`으로 정정한다. nullable인 `displayType()` 반환 계약을 표현하며 동작은 바꾸지 않는다.
- NullAway에서도 같은 원소 타입을 추론하도록 `map`의 타입 인자에 `<@Nullable String>`을 명시한다.
- 이 추가 변경은 컴파일·NullAway·Checkstyle로 확인한다. 기존 전체 회귀 테스트 결과는 유지한다.
