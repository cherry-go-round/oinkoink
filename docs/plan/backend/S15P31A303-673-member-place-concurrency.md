# S15P31A303-673 — 내 장소 동시 추가 제한

## 티켓·완료 기준

- 티켓: [S15P31A303-673](https://ssafy.atlassian.net/browse/S15P31A303-673)
- 브랜치: `fix/S15P31A303-673-member-place-concurrency`
- 완료 기준:
  - [ ] 장소 4개인 회원의 동시 추가로 6개가 저장되는 기존 문제를 테스트로 재현한다.
  - [ ] 회원 행을 잠근 뒤 장소 수를 확인하고 동시 추가에도 5개를 넘지 않음을 테스트한다.
  - [ ] 초과 요청의 `409 PLACE_LIMIT_EXCEEDED`와 U6~U9 응답·오류 코드 및 OpenAPI 계약을 유지한다.
  - [ ] 전체 테스트를 통과한다.

## 왜 필요한가

현재 개수 확인과 저장 사이에 동기화가 없어 같은 회원의 요청들이 동시에 빈 자리를 차지할 수 있다. 회원별 트랜잭션 잠금으로 확인과 저장을 직렬화한다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/member/infrastructure/persistence/MemberPlaceRepository.java`: PostgreSQL 회원 행 잠금 조회를 추가한다.
- `backend/src/main/java/com/oinkoink/domain/member/application/MemberPlaceService.java`: 장소 수 확인 전에 같은 트랜잭션에서 회원 행을 잠근다.
- `backend/src/test/java/com/oinkoink/domain/member/application/PlaceIntegrationTest.java` 및 필요 시 동시성 테스트 파일: 실제 PostgreSQL과 독립 트랜잭션을 사용해 기존 경쟁 조건을 재현하고 수정 후 제한과 오류 응답을 검증한다. 테스트 동기화는 잠금 전후의 실행 순서를 검증할 수 있도록 구성한다.
- `docs/result/backend/S15P31A303-673-member-place-concurrency.md`: 구현과 실제 검증 결과, 가독성 검토 및 남은 한계를 기록한다.

## 검증 — 단계 → 확인 방법

- 수정 전 → 4개가 저장된 회원에 두 요청이 개수를 확인한 뒤 저장하도록 조정한 재현 테스트로 6개 저장을 확인한다.
- 수정 후 → 실제 PostgreSQL에서 동시 요청 중 하나만 성공하고 다른 하나는 제한 오류가 나며 총 5개인지 확인한다. HTTP 오류 매핑 및 기존 장소 API 회귀 테스트도 확인한다.
- 전체 검사 → `backend`에서 `.\gradlew.bat build`를 실행한다. PostgreSQL Testcontainers에 Docker가 필요하며 실행 불가 시 사유와 미충족 기준을 기록한다.
- API와 문서 → U6~U9 관련 코드·OpenAPI 변경이 없는지 diff와 기존 테스트로 확인한다.

## 하지 않을 것

- 장소 API 계약, 스키마 및 다른 기능을 변경하지 않는다.

## 열린 질문

- 없음.
