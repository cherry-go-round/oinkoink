# S15P31A303-254 — 신청 일정 달력·날짜별 조회 API

## 티켓·완료 기준

- 티켓: [S15P31A303-254](https://ssafy.atlassian.net/browse/S15P31A303-254), 현재 진행 중.
- 브랜치: `feat/S15P31A303-254-application-calendar` (최신 `origin/develop`에서 분리).
- 크기: 보통. 아래 API 경로와 노출 정책은 계획 확인 시 함께 확정할 제안이다.
- 완료 기준:
  - [ ] 본인의 진행 중 신청 공고 일정과 기한 있는 직접 할 일을 월·날짜별로 제공하고 출처를 구분한다.
  - [ ] 공고 일정은 현재 버전·현재 규칙 차수의 FIXED만 사용한다. 취소·연기된 옛 일정, TBD, INDIVIDUAL_NOTICE는 제외하고 없는 날짜·시각을 만들지 않는다.
  - [ ] 공고 정정으로 직접 할 일을 변경하지 않는다. 기한 없는 할 일에는 날짜를 만들지 않는다.
  - [ ] 월·날짜 경계, 미확정, 정정, 직접 할 일 유지, 권한, 빈 결과와 민수 서류 마감 사례를 검증한다.
  - [ ] 문서·리뷰·사람의 실제 머지까지 확인한다. 구현·테스트만으로 Jira 완료 처리하지 않는다.

## 왜 필요한가

신청 관리 화면(07-2)이 본인의 공고 일정과 직접 추가한 할 일을 한 달력에서 확인할 수 있어야 한다. 기존 홈 달력은 일반 공고도 포함하며 직접 할 일을 조합하지 않으므로 그대로 사용하지 않는다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/PreparationScheduleController.java`: 인증 회원을 기준으로 월 조회 `GET /api/me/preparation/schedules?month=YYYY-MM`, 날짜 조회 `GET /api/me/preparation/schedules?date=YYYY-MM-DD`를 제공한다. month/date는 정확히 하나만 허용한다. 공통 응답·오류 계약을 따른다.
- `backend/src/main/java/com/oinkoink/domain/preparation/application/PreparationScheduleService.java`: 공개 `ApplicationCardQuery.findActiveCards`, `NoticeQuery.findCurrentVersion/findSchedule`, `CustomTaskService.findTasks`를 조합한다. 타 모듈 내부 Repository·Entity에 의존하지 않는다.
- `backend/src/main/java/com/oinkoink/domain/preparation/application/PreparationScheduleResponse.java`: 날짜·선택 시각·출처(NOTICE/CUSTOM)·제목·관련 식별자·완료 여부를 전달한다. 공고 기간은 시작/종료 일정으로 표현하고 같은 날짜·시각의 중복을 제거한다. 날짜, 시각(null은 뒤), 안정적인 식별자 순으로 정렬한다.
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/`의 일정 변환 규칙: FIXED와 범위 포함 여부, 기간의 시작·종료를 판단한다. 실제 필요한 타입만 추가한다.
- `backend/src/test/java/com/oinkoink/domain/preparation/`: 서비스·HTTP·DB 통합 테스트로 아래 완료 기준을 확인한다.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: 신규 경로로 늘어난 공개 API 수와 경로 존재를 검증한다.
- `docs/api/notice-analysis-api.md`: 요청, 응답 예, 오류, 정렬, 기간·완료 항목 노출 정책을 추가한다.
- `docs/result/backend/S15P31A303-254-application-calendar.md`: 구현 이유, 실제 검사 결과와 미충족 기준을 기록한다.

노출 정책 제안:

- 진행 중 신청은 ADR 0008에 따라 `is_completed=false`다. 같은 공고의 중복 신청이 있으면 공고 일정은 한 번 표시한다. 직접 입력 신청에는 공고 일정을 만들지 않는다.
- 직접 할 일은 본인 소유이고 기한이 조회 범위 안이면 완료 여부·신청 연결 여부와 관계없이 표시한다. 연결한 신청의 종료 여부로 직접 할 일을 숨기지 않으며 `completed`를 전달한다.
- 날짜 범위는 양 끝 포함이다. 공고 기간의 중간 날짜에는 임의 일정을 만들지 않고 시작·종료만 표시한다. 날짜만 있는 일정의 시각은 null이다.
- 기존 현재 버전 조회와 공고 취소 표현을 구현 전에 함께 확인한다. 현재 계약으로 취소·연기 제외를 보장할 수 없다면 필요한 최소 공개 조회 확장을 계획에 반영하고 새 결정이 필요한 경우 다시 확인받는다.

## 검증 — 단계 → 확인 방법

- 서비스 테스트 → 월말·연말·윤년, 날짜 양 끝, 기간 양 끝, 시각 없는 일정, 미확정 제외, 현재 버전/차수 선택, 중복 공고, 빈 결과, 완료·미완료 직접 할 일과 기한 없는 항목 제외를 확인한다.
- 권한·입력 테스트 → 미인증 거부, 인증 회원 ID 전달, 타인 신청·할 일 미노출, month/date 동시·누락·잘못된 형식 거부를 확인한다.
- DB 통합 회귀 → 정정 전 일정 제외와 CUSTOM 원본 유지, 민수의 서류 마감 날짜·시각을 확인한다. 기존 공고·신청·직접 할 일 테스트의 fixture와 공개 계약을 재사용한다.
- 전체 검사 → `backend`에서 `.\gradlew.bat build`를 실행한다. Java 25와 Docker/Testcontainers 실행 조건을 확인하고 실행 불가·실패는 그대로 기록한다.
- 문서 검토 → API 예시·경로·링크, `git diff --check`, diff와 가독성을 검토한다.

## 하지 않을 것

- 직접 할 일 CRUD(-379), 다음 할 일(-243), 홈 달력(-374), 신청 상태 변경(-186), FE 구현.
- DB 스키마 변경, 저장 데이터 보정, 무관한 리팩터링·의존성 추가.
- 승인 없는 커밋·push·MR, AI 머지, 실제 머지 전 Jira 완료 처리.
- 기존 미추적 `docs/api/S15P31A303-375-frontend-handoff.md` 변경·stage.

## 열린 질문

- 위 경로와 month/date 선택 방식, 완료된 직접 할 일도 달력에 유지하는 제안을 계획 확인 시 함께 검토한다.
- Jira 선행 -252는 진행 중이지만 공개 신청 조회 코드가 develop에 존재한다. 실제 선행 완료·머지 여부는 최종 결과에 구분해 기록한다.
