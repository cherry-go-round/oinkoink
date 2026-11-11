# S15P31A303-673 — 내 장소 동시 추가 제한

## 1. 머리말

- 티켓: [S15P31A303-673](https://ssafy.atlassian.net/browse/S15P31A303-673)
- 브랜치: `fix/S15P31A303-673-member-place-concurrency`
- 계획서: [작업 계획](../../plan/backend/S15P31A303-673-member-place-concurrency.md)
- 한 줄 요약: 장소 추가 트랜잭션에서 회원 행을 잠가 회원별 5개 제한을 지킨다.

## 2. 구조

- `MemberPlaceRepository`에 회원 행 잠금 조회를 추가하고 `MemberPlaceService`에서 개수 확인 전에 호출한다.
- `PlaceIntegrationTest`에서 PostgreSQL과 HTTP 요청을 이용해 동시 추가 및 오류 응답을 검증한다.

## 3. 코드

- 기존 `JdbcClient`로 `SELECT ... FOR UPDATE`를 실행하며 기존 `@Transactional` 범위에서 개수 확인과 저장까지 잠금을 유지한다. 서로 다른 회원은 다른 행을 잠근다.
- 기존 제한·중복 예외와 장소 API 및 OpenAPI 정의는 변경하지 않았다. 회원 행이 없을 때는 잠금 조회의 빈 결과를 무시해 기존 저장 경로를 유지한다.
- 가독성 검토: 서비스에서 잠금 → 개수 확인 → 저장 순서가 드러나고, 저장소 메서드 주석에 잠금 범위를 명시했다. 테스트의 동기화 도구는 요청 순서를 제어하는 데 필요하며 시간 제한을 둔다. 스레드 스케줄링에 따라 잠금 대기 시간 확인은 실행 환경에 영향을 받을 수 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 수정 전 `backend`에서 `.\gradlew.bat test --tests '*PlaceIntegrationTest.concurrentPlaceCreation'` | 성공. 두 요청의 개수 조회를 동기화했을 때 모두 200이고 6개가 저장됨을 확인 |
| 수정 후 `backend`에서 `.\gradlew.bat build` | 첫 실행은 테스트를 완료했으나 테스트 import 순서의 Checkstyle 경고로 실패. 순서 수정 후 재실행 성공(테스트는 Gradle의 UP-TO-DATE 결과 재사용). 동시 요청의 200·409 `PLACE_LIMIT_EXCEEDED`와 최종 5개 확인 |
| `git diff --check` 및 API 관련 diff 확인 | 공백 오류 없음. API·OpenAPI 정의 변경 없음 |

- 생략·실행 불가 항목: 없음.
- 최신 기준 브랜치 반영: 시작 시 `origin/develop`에서 분기했으나 이후 추적 기준에 문서 관련 두 커밋이 추가됐다. 미커밋 변경을 보존하기 위해 최신 반영은 커밋 승인 후 수행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 현재 작업 상태에서 없음. 최신 기준 반영 후 변경이 생기면 필요한 검사를 다시 한다.
- 남은 작업·위험: 잠금은 같은 회원의 추가 요청을 직렬화하며 트랜잭션이 끝날 때 해제된다. 다른 경로가 이 잠금을 거치지 않고 장소를 직접 추가하면 제한을 보장하지 않는다.
- 전달 상태: 미커밋·미push·MR 미생성·미머지. 커밋과 push·MR은 각각 별도 승인 필요.
