# S15P31A303-738 — 공고 북마크 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-738
- 브랜치: `feat/S15P31A303-738-notice-scrap`
- 계획서: [공고 북마크 계획](../../plan/backend/S15P31A303-738-notice-scrap.md)
- 한 줄 요약: 회원별 공고 북마크 저장·해제·목록과 공고 목록·상세의 북마크 상태를 제공한다.

## 2. 구조

- `notice/bookmark`: 회원 × 공고의 독립 `NoticeBookmark` 애그리거트, 저장소와 API.
- `notice/search`, `notice/detail`: 기존 공고 카드 조립을 재사용하며 회원별 북마크 여부를 제공한다.
- `notice_bookmark`: 회원·공고를 기본키로 하여 중복을 방지하고 저장 시각으로 정렬한다.
- [ADR 0029](../../../backend/docs/adr/0029-notice-bookmark-aggregate.md)와 API 명세·용어·구조도를 갱신했다.

## 3. 코드

- 저장은 유일 제약과 `ON CONFLICT DO NOTHING`으로 중복 요청에도 첫 저장 시각을 유지한다. 해제는 이미 없는 북마크도 성공하며 없는 공고는 404다.
- 북마크 목록은 오래된 마감 공고도 포함하고 저장 시각 및 공고 ID 역순으로 페이지를 나눈다. 페이지의 카드와 북마크 상태는 묶음 조회한다.
- A11·A14만 비로그인 조회를 허용하며 `bookmarked`는 false다. 개인 북마크 API, A13 및 나머지 상세 API는 인증이 필요하다.
- 가독성 검토: 주택 찜 애그리거트와 공고 북마크를 분리하고, 저장과 페이지 조회를 이름이 드러나는 메서드로 나눴다. 기존 목록 서비스는 카드 조립 책임이 커 향후 조회 정책이 늘면 분리 검토가 필요하다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/.\\gradlew.bat build` | 성공. 정적 검사·빌드·테스트 1,676건 통과, 실패·건너뜀 없음 |
| `git diff --check` | 성공 |
| Figma 카드 01-2 | 저장 전·후 북마크 아이콘과 카드 공급 호수 표시 확인 |

- 최초 전체 실행은 A11 인증 기대값, OpenAPI 경로 수와 DB 권한 검사 세 건이 이전 계약을 기대해 실패했다. 해당 테스트를 갱신한 뒤 전체 빌드를 다시 통과했다.
- 초기 `origin/develop` 기준 `38e37764`에서 작업했다. 이후 `121f6b66`으로 갱신되었으며 변경 파일은 프런트엔드와 그 문서다. 미커밋 변경을 보존하기 위해 최신 기준 rebase는 커밋 승인 이후 수행해야 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 구현과 로컬 검증은 충족. 최신 기준 반영 및 이후 필요한 검증, 리뷰·실제 머지는 남았다.
- 남은 작업·위험: DB 스키마 변경에 해당하므로 머지 전 담당자 승인이 필요하다. 변경 파일은 현재 `develop`의 신규 프런트엔드 변경과 겹치지 않지만 최신 기준에 반영한 뒤 다시 확인한다.
- 전달 상태: 미커밋·미push·MR 미생성·미머지.

## 커밋 계획

- 메시지: `feat: [S15P31A303-738] 공고 북마크 API 구현`
- 승인 후 개별 파일만 stage한다.

- `backend/docs/애그리거트구조.mmd`
- `backend/docs/adr/0029-notice-bookmark-aggregate.md`
- `backend/docs/adr/README.md`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/application/NoticeBookmarkService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/application/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/domain/NoticeBookmark.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/domain/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/infrastructure/NoticeBookmarkRepository.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/infrastructure/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/api/NoticeBookmarkApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/api/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/NoticeBookmarkController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/application/dto/response/NoticeStatusResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/application/NoticeDetailService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/presentation/api/NoticeDetailApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/presentation/api/NoticeDetailExamples.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/presentation/NoticeDetailController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/detail/presentation/NoticeDetailExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`
- `backend/src/main/java/com/oinkoink/domain/notice/search/application/dto/response/NoticePageResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListQueryRepository.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticePageAssembler.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepository.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/presentation/api/NoticeListApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/presentation/NoticeListController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/search/presentation/NoticeListExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/README.md`
- `backend/src/main/java/com/oinkoink/global/config/SecurityConfig.java`
- `backend/src/main/resources/db/migration/V202611121626__create_notice_bookmark.sql`
- `backend/src/main/resources/db/migration/README.md`
- `backend/src/test/java/com/oinkoink/domain/notice/bookmark/application/NoticeBookmarkConcurrencyTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/bookmark/application/NoticeBookmarkIntegrationTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/detail/application/NoticeDetailRentOrderTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/detail/presentation/NoticeDetailControllerTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/search/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepositoryTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`
- `docs/용어사전.md`
- `docs/api/notice-analysis-api.md`
- `docs/plan/backend/S15P31A303-738-notice-scrap.md`
- `docs/result/backend/S15P31A303-738-notice-scrap.md`
