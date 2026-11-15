# S15P31A303-815 — 스크랩 목록 필터와 전체 스크랩 수

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-815
- 브랜치: `feat/S15P31A303-815-bookmark-filters`
- 담당자 홍석호 / High / 2 SP / 6주차 스프린트 / 진행 중
- 작업 크기: 보통. 기존 조회 기능과 공개 응답의 호환 확장이다.
- 완료 기준:
  - [x] `receiptStatus`, `region`, `applicantType`, `displayType`, `agency`를 A11과 같은 값·검증·조합 규칙으로 지원한다.
  - [x] 조건을 모두 적용한 뒤 `totalCount`, `hasNext`, 페이지를 계산한다.
  - [x] `bookmarkTotalCount`는 필터·페이지와 무관한 현재 회원의 전체 스크랩 수다. 기존 count와 같이 숨긴 공고는 제외한다.
  - [x] 필터 생략 시 전체 스크랩, 저장 시각 내림차순과 동률 내부 공고 ID 내림차순, 오래된 마감 공고 포함을 유지한다.
  - [x] 기존 카드·페이지 필드와 인증·회원 격리를 유지하고 회귀 테스트 및 Gradle build를 통과한다.

## 왜 필요한가

FE -797의 스크랩만 보기에서 선택한 필터가 무시되고, 필터 결과가 없을 때 전체 스크랩이 없는 경우와 구분할 수 없다. 최신 `docs/api/notice-analysis-api.md`의 「공고 북마크 (-738)」와 「목록 조건과 전체 스크랩 수 (-797)」가 계약 원본이다. 11월 18일 시연 전 연동을 목표로 한다.

## 할 일 — 파일 단위

아래 Java 경로는 `backend/src/main/java/com/oinkoink/domain/notice/` 기준이다.

- `bookmark/presentation/dto/NoticeBookmarkSearchRequest.java` 및 `package-info.java`: 요청한 다섯 필터와 page·size를 받는다. A11과 달리 접수 상태를 생략하면 마감까지 포함하는 조건 없음으로 변환한다. 요청은 기존 `NoticeSearchServiceRequest`로 변환하고 서비스에는 HTTP DTO를 넘기지 않는다. 새 내부 패키지는 `@NullMarked`를 선언한다.
- `bookmark/presentation/api/NoticeBookmarkApi.java`, `bookmark/presentation/NoticeBookmarkController.java`, `bookmark/application/NoticeBookmarkService.java`: 검증한 조건을 조회 서비스로 전달하고 OpenAPI에 필터와 전체 건수 계약을 명시한다.
- `bookmark/application/dto/response/NoticeBookmarkPageResponse.java` 및 `package-info.java`: 기존 페이지와 같은 최상위 필드 및 `NoticePageResponse.Item`을 재사용하고 `bookmarkTotalCount`만 더한다. A11의 응답은 바꾸지 않는다.
- `bookmark/infrastructure/NoticeBookmarkRepository.java`: 회원의 스크랩 ID를 저장 순서대로 조회한다. 필터 적용 전 limit·offset을 적용하지 않도록 조회 경로를 확장한다. 기존 전체 건수의 숨긴 공고 제외 규칙을 유지한다.
- `search/application/NoticeListQueryRepository.java`, `search/infrastructure/JdbcNoticeListQueryRepository.java`: 스크랩 ID로 제한한 후보 조회에 A11의 기관·표시 유형·신청자 유형 SQL 조건을 재사용한다. 필터 SQL을 중복 구현하지 않는다.
- `search/application/NoticeListService.java`: 기존 필터 값 검증·지역 대조·접수 상태 계산을 재사용한다. 스크랩의 저장 순서를 복원한 후보에 접수 상태·지역 조건을 적용한 뒤 건수와 페이지를 계산한다. A11의 마감 후 노출 제한과 탭별 정렬은 스크랩 목록에 적용하지 않는다. 판정은 최종 페이지 카드에만 기존 방식으로 조회한다.
- `backend/src/test/java/com/oinkoink/domain/notice/bookmark/presentation/NoticeBookmarkIntegrationTest.java`: HTTP 필터 전달, 조합, 건수, 페이지, 정렬, 숨김·회원 격리 회귀를 검증한다.
- `backend/src/test/java/com/oinkoink/domain/notice/search/application/NoticeListServiceTest.java`, `search/infrastructure/JdbcNoticeListQueryRepositoryTest.java`: 변경된 조회 계약의 호출부를 맞추고 필요한 필터·페이지 회귀를 추가한다.
- `backend/src/test/java/com/oinkoink/domain/notice/search/infrastructure/HiddenNoticeQueryTest.java`: 조회 계약의 변경된 인자를 반영하고 숨김 조회 회귀를 유지한다.
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`: 스크랩 필터와 전체 건수 구현 상태를 갱신한다. 사용자 작성 API 명세는 요구와 실제 계약의 불일치가 있을 때만 함께 조정한다.
- `docs/result/backend/S15P31A303-815-bookmark-filters.md`: 구현·가독성 검토·실제 검사 결과와 전달 상태를 기록한다.

## 검증 — 단계 → 확인 방법

- 필터 계약 → 각 필터와 복수 선택의 축 안 OR, 축 사이 AND 및 잘못된 값의 400 응답을 검증한다. UPCOMING은 A11처럼 접수 전·일정 미확인을 포함한다.
- 건수·페이지 → 조건 일치 항목이 첫 원본 페이지 뒤에 있어도 정상 반환하고, 필터 결과 0 / 전체 5, 전체 0, 범위 밖 페이지, size 1의 hasNext를 검증한다. 전체 건수는 필터를 바꿔도 유지한다.
- 호환성 → 무필터 전체 조회, 오래된 마감 공고, 저장순·동률 정렬, bookmarked=true, regionUnknownCount=0, 비활성 resultFilter, 인증과 회원 격리, 숨긴 공고 제외를 확인한다. A11 JSON은 그대로 유지한다.
- 구현 상세 → 지역 필터에 포함돼 있던 A11 정렬을 A11 호출부로 옮겨, 필터는 재사용하면서 스크랩의 저장순을 보존한다. 공개 A11의 정렬 결과는 유지한다.
- 로컬 검사 → Docker Desktop 실행 여부를 확인하고 Windows에서 `./gradlew.bat build`를 실행한다. Checkstyle, 컴파일의 NullAway·시간대 검사, ArchUnit, Testcontainers PostgreSQL 통합 테스트를 포함한다. 실행 실패·환경 제한은 통과로 기록하지 않는다.
- diff·가독성 → 요청 변환부터 필터·집계·페이지·카드 조립까지 흐름과 기존 호출부를 검토하고 `git diff --check`를 확인한다.

## 하지 않을 것

- FE 수정, 새 필터(q·result·regionUnknown) 추가, A11 기본값·정렬 변경.
- DB 스키마·인덱스·애그리거트 변경, 신규 의존성, 무관한 구조 정리.
- 승인 전 구현, 커밋·push·MR 및 배포. 머지는 사람이 수행한다.

## 열린 질문

- 없음. 요청한 조건과 최신 명세를 따른다.
- 사용자가 A11과 같은 JDBC·Java 필터 분담을 확인하고 구현을 승인했다.
