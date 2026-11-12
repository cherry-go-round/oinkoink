# S15P31A303-598 — 푸시 기기 토큰 등록·해제

## 머리말

- 티켓: [S15P31A303-598](https://ssafy.atlassian.net/browse/S15P31A303-598)
- 브랜치: `feat/S15P31A303-598-push-device-token`
- 계획서: [작업 계획](../../plan/backend/S15P31A303-598-push-device-token.md)
- 인증 세션과 푸시 기기를 연결하고 로그아웃에서 세션 폐기와 기기 해제를 함께 처리한다.

## 구조

- `notification` 모듈은 설치 ID·회원·Expo 토큰·로그인 세션의 연결을 관리한다.
- `housing.push_device`는 회원 삭제 시 cascade되고 backend 계정에만 CRUD 권한을 준다.
- 회원 모듈의 로그아웃 포트를 notification 저장소가 구현해 모듈 의존 방향을 유지한다.
- FE는 서버가 로그아웃 성공을 확인한 뒤 로컬 인증 정보를 삭제한다.

## 코드

- PUT은 유효한 refresh token과 JWT 회원을 확인해 세션에 설치를 연결한다. 동일 토큰은 기존 연결을 지우고 새 회원으로 옮긴다. 설치 ID가 타 회원 소유이며 토큰도 다르면 403을 반환한다.
- refresh token 회전 시 세션 ID를 유지한다. 로그아웃은 세션 ID의 푸시 등록과 refresh token 폐기를 한 트랜잭션으로 처리한다. 이미 회전된 토큰으로 활성 세션을 잘못 해제하지 않도록 실패시키고 이미 로그아웃된 요청은 멱등 처리한다.
- PostgreSQL 유일 제약과 트랜잭션 범위 잠금으로 동시 등록을 직렬화한다. 인증 정보 원문은 로그에 넣지 않는다.
- FE 실패 시 로그인 정보를 유지하고 다시 시도하도록 안내한다. 함수를 분리해 서버 호출·로컬 삭제 순서와 실패 시 보존을 테스트한다.

## 검증 결과

- FE `npm run lint`, `npm run typecheck` 통과. `npm run format:check` 통과.
- FE `npm test -- --runInBand --cacheDirectory .jest-cache`: 기존 50개 suite, 650개 테스트 통과. 추가 `logoutSession.test.ts` 3개 통과. 기본 임시 캐시는 샌드박스 권한 오류가 있어 작업 공간 캐시로 실행했다.
- BE 첫 `./gradlew build`: 1,344개 중 OpenAPI 경로 개수 테스트 한 건이 새 경로 추가로 실패했다. 경로 검사를 갱신한 뒤 전체 `./gradlew build`가 통과했다. 이후 추가한 회전 토큰·잘못된 입력 사례는 `./gradlew checkstyleTest test --tests com.oinkoink.domain.notification.PushDeviceIntegrationTest`로 통과했다.
- `origin/develop` c384e573에 rebase한 뒤 `backend`에서 `.\gradlew.bat build` 전체 통과. 회원 이력·찜 테이블을 포함한 Flyway·DB 역할 검사도 실행했다. FE는 rebase로 변경되지 않아 기존 검사 결과를 유지한다.
- `bootTestRun`의 격리된 테스트 PostgreSQL과 로컬 서버(18080)에 `curl.exe`로 요청하고 DB 행을 확인했다. 두 QA 회원·세 세션·두 설치로 등록·재등록, 타 회원 등록 403 및 해제 불가, 미인증 401·입력 오류 400, 동일 토큰 계정 이전, 이전 세션 로그아웃, refresh 회전 후 구 토큰 401·새 토큰 로그아웃 및 멱등 재시도, 다른 기기 보존을 확인했다. Expo 토큰은 가짜 값이며 실기기 푸시 전달은 검증하지 않았다.
- `git diff --check`: 통과.

## 남은 것·위험

- 사용자 확인에 따라 타 회원 설치 ID에 다른 토큰으로 등록하면 403을 반환한다. 회원 정보와 구체적인 소유 사유는 응답하지 않지만, 미등록 설치의 성공 응답과 비교해 등록 여부를 추론할 수 있다.
- 기존 access token은 로그아웃 후에도 만료까지 유효하며, 이미 외부 푸시 서비스에 전달된 알림은 회수할 수 없다.
- FE 푸시 등록 연동(-558), 푸시 발송(-600), 알림 설정(-599)은 후속 작업이다.
- 기능 커밋은 rebase 후 `5c11fd94`이며, 검증 기록은 별도 문서 변경으로 정리했다. push·MR 생성은 별도 승인 전이며 미머지 상태다.
