# S15P31A303-599 — 알림 받을 항목 설정 조회·수정 API

## 티켓·완료 기준

- 티켓: [S15P31A303-599](https://ssafy.atlassian.net/browse/S15P31A303-599)
- 브랜치: `feat/S15P31A303-599-notification-preferences` (구현 전 develop `342c3938` 반영)
- 완료 기준:
  - [ ] 신청 일정 및 진행 상태 확인, 서류 기한, 공고 변경 설정을 인증된 회원별로 조회하고 저장 후 유지한다.
  - [ ] 미선택 기본값과 명시적으로 모두 끈 상태를 구별하고, 회원 삭제 시 설정도 삭제한다.
  - [ ] Flyway와 backend DB 권한, 정상·실패·권한 테스트 및 FE-BE API 명세를 포함한다.

## 왜 필요한가

회원이 받을 알림 종류를 명시적으로 선택하고 FE가 같은 상태를 보여 줄 수 있어야 한다. 미선택 회원은 푸시 대상이 아니다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/notification/`: 기존 인증 방식으로 현재 회원만 대상으로 하는 `GET`·`PUT /api/me/notification-preferences`와 저장 로직을 추가한다. 조회 시 저장 이력이 없으면 `selectionCompleted`와 세 항목을 모두 `false`로 돌려주고, PUT은 세 boolean을 필수로 받아 전체 교체 후 선택 완료를 반환한다. 최초 동시 저장도 회원당 하나의 설정을 유지한다.
- `backend/src/main/resources/db/migration/`: 회원당 설정 한 건을 보장하는 테이블, 회원 삭제 cascade 및 필요한 backend 권한을 새 Flyway 파일에 추가한다. 최종 버전 번호는 최신 develop과 !358 머지 여부를 확인하고 충돌 없이 정한다.
- `backend/AGENTS.md`, `backend/src/test/java/com/oinkoink/architecture/DependencyRulesTest.java`: -597 설계대로 notification 모듈을 의존 순서 마지막에 반영한다. 구현 시 !358이 먼저 반영한 부분은 재사용한다.
- `backend/src/test/java/`: API·서비스·DB 통합 테스트와 `DbRolePermissionTest` 분류를 보완한다. 미선택과 모두 끔의 구분, 각 항목 변경·재조회, 필수값 누락·잘못된 입력, 미인증·회원 격리, 회원 삭제 cascade, 최초 저장 경합 및 DB 권한을 확인한다.
- `docs/api/notice-analysis-api.md`: 실제 구현한 설정 API의 계약·검증·오류를 반영하고 토큰 API 관련 변경은 선행 MR의 최신 내용을 보존한다.
- `docs/result/backend/S15P31A303-599-notification-preferences.md`: 구현과 검증 결과, 가독성 검토 및 남은 한계를 기록한다.

## 검증 — 단계 → 확인 방법

- 구현 전·최종 검증 전 → 최신 develop과 !358 상태를 다시 확인하고 필요하면 최신 기준 반영 및 마이그레이션 충돌을 해결한다.
- 계약·보안 → 정상 조회·전체 교체·재조회, 미선택/모두 끔, 입력 오류, 미인증 및 회원 간 격리 테스트를 실행한다.
- 영속성 → PostgreSQL Testcontainers에서 Flyway 적용, 회원 삭제 cascade, 최초 저장 경합 및 backend 역할 권한을 검증한다.
- 전체 검사 → `backend`에서 `./gradlew build` (Windows: `.\gradlew.bat build`)를 실행한다. Docker 등 실행 조건과 실패·생략 사유는 실제대로 기록한다.
- 전달 전 → API 명세와 diff, Java 가독성 및 관련 아키텍처 규칙을 검토한다.

## 하지 않을 것

- OS 알림 권한, 신청 기록별 설정, 푸시 발송·기기 등록 및 FE 구현은 다루지 않는다.
- 공고 변경 필드는 저장하지만 정정·취소 발송 조건이나 발송 기능을 확정하지 않는다.

## 열린 질문

- 없음. !358은 구현 전 CI 성공 후 머지되었으며 알림 모듈과 의존 순서는 기존 변경을 재사용한다.
