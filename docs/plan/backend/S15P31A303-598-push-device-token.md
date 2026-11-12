# S15P31A303-598 — 푸시 알림 기기 토큰 등록·해제 API

## 티켓·완료 기준

- 티켓: [S15P31A303-598](https://ssafy.atlassian.net/browse/S15P31A303-598)
- 브랜치: `feat/S15P31A303-598-push-device-token` (기준: `origin/develop` 90a51fdc)
- 계정 전환은 기존 계정 로그아웃을 완료한 뒤 새 계정으로 로그인한다. 로그아웃에 실패하면 전환을 완료한 것으로 취급하지 않는다.
- 완료 기준:
  - [ ] 인증 회원이 설치별 Expo 토큰을 등록하고 같은 설치 재등록 시 갱신한다.
  - [ ] 같은 토큰의 계정 전환은 이전 연결을 원자적으로 해제한다.
  - [ ] 로그아웃 시 해당 기기의 토큰을 해제하고 다른 회원의 토큰 해제는 차단한다.
  - [ ] 회원 삭제 시 토큰도 삭제한다.
  - [ ] Flyway와 앱 DB 계정 권한을 포함한다.
  - [ ] 정상·실패·권한 테스트를 통과하고 FE-BE API 명세에 반영한다.

## 왜 필요한가

후속 발송 기능이 사용할 기기를 회원에게 안전하게 연결하고 계정 전환이나 로그아웃 후 이전 회원의 알림이 남는 상황을 방지한다. 공통 알림 정책, 백엔드 설계와 Accepted ADR 0018·0019를 따른다.

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/` 새 마이그레이션: 설치·회원·Expo 토큰·플랫폼·시각을 저장하고 유일 제약, 회원 삭제 cascade, backend 계정 권한을 정의한다. 기존 마이그레이션은 수정하지 않는다.
- `backend/src/main/java/com/oinkoink/domain/notification/`: 인증 회원의 `PUT`·`DELETE /api/me/push-devices/{installationId}`와 입력 검증, 소유권 검사, 동시 등록에도 유일성을 유지하는 원자적 저장을 구현한다. 같은 토큰 재등록은 기존 연결을 제거하고 현재 회원·설치로 옮긴다. 다른 토큰을 사용한 타 회원 설치 덮어쓰기와 타 회원 해제를 막는다. Expo 토큰 원문을 로그·조회 응답에 노출하지 않는다.
- `backend/AGENTS.md`, `backend/src/test/java/com/oinkoink/architecture/DependencyRulesTest.java`, `backend/src/main/java/com/oinkoink/domain/README.md`: 설계의 notification 모듈 순서와 실제 구조를 반영한다. 앞선 모듈이 notification 구현에 직접 의존하지 않도록 한다.
- `backend/src/main/java/com/oinkoink/domain/member/` 인증 관련 파일과 notification 협력 경계: 등록 시 해당 회원의 유효한 refresh token을 추가로 검증해 세션과 설치를 연결한다. refresh 회전 후에도 연결을 유지하고, 로그아웃 요청의 refresh token에 연결된 설치만 해제하며 폐기와 해제를 같은 트랜잭션에 둔다. 토큰 원문을 기록하지 않는다. 기존 설치 연결이 없는 세션은 기존 로그아웃을 유지한다.
- `frontend/src/features/auth/AuthProvider.tsx`, `frontend/src/features/profile/screens/ProfileMenuScreen.tsx` 및 관련 테스트: 서버 로그아웃 성공 뒤 기기 토큰과 로그인 상태를 정리한다. 실패·응답 유실은 로그인 상태와 재시도 수단을 보존하고 오류를 안내하며 중복 요청을 막는다. 서버의 멱등 재시도를 이용한다. refresh 동시 진행·앱 재시작과 로컬 저장 실패도 검토한다.
- `backend/src/test/java/com/oinkoink/domain/notification/`, 회원 인증 테스트, `backend/src/test/java/com/oinkoink/support/` 마이그레이션·권한 테스트: 등록·갱신·계정 전환·경합·입력 오류·미인증·타 회원 접근·로그아웃·회원 삭제와 DB 역할 권한을 검증한다.
- `docs/api/notice-analysis-api.md`: 구현된 요청·응답, 충돌 처리, 로그아웃 연동 및 제한을 반영한다. 설정 API는 구현 전 계약으로 유지한다.
- `docs/result/backend/S15P31A303-598-push-device-token.md`: 구현과 실제 검증 결과, 미충족 항목을 기록한다.

## 검증 — 단계 → 확인 방법

- 계약·보안 → 잘못된 UUID·Expo 형식·플랫폼·필수값, 미인증, 타 회원 등록·해제, 멱등 해제의 HTTP 결과를 테스트한다.
- 영속성·경합 → 같은 설치 재등록과 같은 토큰 계정 전환, 동시 요청의 유일성, 회원 삭제 cascade를 PostgreSQL에서 검증한다.
- 인증 연동 → 등록 시 refresh token의 유효성·회원 일치, 로그아웃 폐기와 해제의 원자성, 응답 유실 재시도, 다른 기기 보존, refresh 회전·경합 및 기존 로그아웃 회귀를 검증한다.
- FE → 서버 성공 전 상태 유지, 성공 후 저장 정보 삭제, 실패 안내·재시도 및 중복 입력 방지를 테스트한다. `frontend`의 `npm run lint`, `npm run typecheck`, `npm test -- --runInBand`와 `npm run format:check`를 실행한다.
- DB 권한 → Flyway 적용과 backend CRUD 허용 및 AI 계정의 접근 제한을 실제 역할 테스트로 확인한다.
- 저장소 검사 → `backend`에서 `./gradlew build`(Windows: `.\gradlew.bat build`); PostgreSQL Testcontainers에 Docker가 필요하다. 실행 불가·실패는 결과에 그대로 기록한다.
- 전달 전 최신 `origin/develop` 반영과 diff·가독성 검토를 수행한다.

## 하지 않을 것

- 푸시 발송, 알림 설정, FE 푸시 등록 연동 및 회원 삭제 API 신규 구현은 각각의 후속 범위다. 이번 FE 변경은 로그아웃 처리에 한정한다. 회원 삭제는 DB cascade로 검증한다.
- 토큰을 소유권 증명이나 조회 응답으로 사용하지 않고, 전송 중인 푸시의 즉시 취소를 보장한다고 주장하지 않는다.

## 열린 질문

- 없음. 정상 계정 전환은 로그아웃 후 재로그인한다. 이전 등록이 남은 경우 동일 토큰은 새 회원에게 이전한다. 등록 토큰이 다르면서 다른 회원이 소유한 설치 ID를 사용하는 경우 사용자 확인에 따라 403을 반환한다. 응답에는 회원 정보와 소유 사유를 넣지 않지만 새 설치의 성공 응답과 비교해 등록 여부를 추론할 수 있다. 동일 토큰 보유만으로 기기 소유가 암호학적으로 증명되는 것은 아니므로 토큰은 비밀로 취급한다. 근거: [Braze 등록 흐름](https://braze.com/docs/developer_guide/push_notifications/troubleshooting), [Expo 토큰 수명](https://docs.expo.dev/push-notifications/faq/).
