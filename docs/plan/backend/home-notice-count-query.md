# 홈 공고 건수 전용 조회 계획

## 근거와 완료 기준

- 범위: A20 `GET /api/me/home/notice-counts`. 최초 구현 [S15P31A303-247](../../result/backend/S15P31A303-247-home-notice-counts.md), 마감 건수 추가 [S15P31A303-389](../../result/backend/S15P31A303-389-home-closed-count.md). 아래는 후속 작업 계획이다.
- 2026-11-24 개발 서버 Prometheus에서 직전 7일간 약 904건, 성공 응답 p95 388ms를 확인했다. 개발 DB에서 후보 152행의 기존 SQL과 전용 조회 실험을 번갈아 3회씩 실행했다. 실행 시간은 74.97–79.40ms에서 11.63–16.85ms, 공유 버퍼 접근은 약 6,800블록에서 3,939블록으로 줄었다. 실험은 SQL 실행 구간만 쟀으며 두 결과의 최종 집계와 API 지연은 검증 전이다.
- [ ] 같은 공고 데이터와 기준 시각에서 `upcomingCount`, `openCount`, `closedCount`가 기존 A20과 동일하다.
- [ ] A20에서 카드용 집계와 카드 객체 매핑을 제거한다. 지역·접수 일정과 기존 마감·취소의 기준을 유지한다.
- [ ] 최신 `develop`의 숨김 공고 제외 조건을 목록과 건수에 함께 적용하고, 숨김 전후의 홈 집계와 공고 목록을 검증한다.
- [ ] 개발 DB 또는 동일한 데이터로 재현한 테스트 PostgreSQL에서 SQL 실행 시간·버퍼 접근량과 HTTP p50·p95의 전후 수치를 분리해 남긴다.

## 할 일 — 파일 단위

- [`NoticeListQueryRepository.java`](../../../backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListQueryRepository.java): 홈 건수용 조회와 최소 후보 타입을 추가한다. 데이터는 현재 공고의 게시일·취소 여부, 지역 코드·전국 여부, 접수 기간으로 구성한다.
- [`JdbcNoticeListQueryRepository.java`](../../../backend/src/main/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepository.java): 기존 공고·현재 버전 선택과 지역·접수 일정 집계를 공유하고, 건수는 필요한 열만 읽는다. 임대료·보증금·공급량·지원 한도·과거 제목 등 카드·검색 집계는 건수 조회에서 제외한다. 기존 일정 JSON과 `ReceiptPeriod` 사이의 매핑 규칙도 재사용한다.
- [`NoticeListService.java`](../../../backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListService.java): 기존 `ReceiptStatus`와 지역·노출 규칙을 최소 후보에 적용해 접수 전·접수 중·마감 건수를 한 번의 순회로 센다. 정렬과 카드 조립을 생략한다. API의 입력 검증, 반환 필드와 오류 계약은 유지한다.

## 검증

1. [서비스 테스트](../../../backend/src/test/java/com/oinkoink/domain/notice/search/application/NoticeListServiceTest.java)와 [PostgreSQL·HTTP 통합 테스트](../../../backend/src/test/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepositoryTest.java)에서 전국, 시·도·시군구, 다중 지역, 잘못된 코드, 결과가 없는 경우를 확인한다. 접수 시작·마감 경계, 날짜 미확정, 수시 접수, 취소, 마감 최근 30일 경계는 동일 기준 시각으로 비교한다. A20이 판정 클라이언트를 부르지 않는 것도 확인한다.
2. 동일 DB에서 기존 SQL과 최종 SQL을 `EXPLAIN (ANALYZE, BUFFERS)`로 교차 실행한다. 후보 행 수와 실행 계획을 확인하고 실행 시간과 공유 버퍼 블록을 기록한다.
3. 같은 테스트 데이터·토큰·요청률에서 기존과 변경 코드를 비교한다. k6로 전국과 대표 지역을 따로 실행하고 예열 뒤 p50·p95, 실제 요청률, 오류율을 기록한다. 배포 서버 Prometheus 값은 기준 탐색에 사용하고, 개선율은 같은 환경에서 얻은 값으로 계산한다.

## 범위

- 이번 변경은 홈 공고 건수 A20에 한정한다. A11 공고 목록과 A13 검색 결과 건수는 범위 밖이다.
- 수정 범위는 Java 백엔드와 그 테스트다. 이번 설계는 DB 스키마 변경, Redis 도입, 배포를 요구하지 않는다.
