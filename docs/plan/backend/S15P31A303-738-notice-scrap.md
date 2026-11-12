# S15P31A303-738 — 공고 북마크 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-738
- 브랜치: `feat/S15P31A303-738-notice-scrap` (최신 `origin/develop` 기준 별도 worktree)
- [ ] 공고 북마크 저장·해제는 멱등하고, 존재하지 않는 공고는 404, 미인증은 401이다.
- [ ] 내 공고 북마크 목록을 A11과 같은 카드 형태로 페이지별 반환한다.
- [ ] A11·A14에 `bookmarked`를 추가하고 미로그인은 `false`다.
- [ ] API 명세와 테스트를 갱신한다.

## 왜 필요한가

공고 카드에서 회원별 북마크 상태를 유지하고 다시 찾을 수 있게 한다. 기존 `totalUnits` 계약은 유지한다.

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/`: 회원·공고별 유일성과 조회 인덱스를 갖는 북마크 테이블을 추가한다. 회원 삭제 및 공고 참조 정책은 기존 테이블을 따른다.
- `backend/src/main/java/com/oinkoink/domain/notice/`: 북마크 저장·삭제·목록 API, 저장소와 응답을 구현하고 기존 A11 카드 조립을 재사용한다. 대량 조회 시 카드별 추가 쿼리를 피한다.
- `backend/src/main/java/com/oinkoink/domain/notice/search/`, `detail/`: A11·A14에 현재 회원의 북마크 상태를 추가한다. 판정 정보는 인증 사용자에게만 조회한다.
- `backend/src/main/java/com/oinkoink/global/config/SecurityConfig.java` 및 인증 인자 처리: A11과 A14 GET만 비로그인 접근을 허용하고 다른 공고 API와 `/api/me/**`의 인증은 유지한다. 잘못된 토큰 처리는 기존 보안 규칙을 따른다.
- `backend/src/test/java/`: 북마크 및 목록·상세·보안·마이그레이션 관련 회귀 테스트를 추가한다.
- `docs/api/notice-analysis-api.md`: 북마크 API와 응답·인증 계약을 명시하고 A11의 기존 제외 표를 갱신한다. A21 스크랩 필터는 별개 범위로 유지한다.
- `backend/src/main/java/com/oinkoink/domain/README.md` 등: 새 영역과 설계가 요구하는 문서만 갱신한다.

## 애그리거트와 패키지

- 공고 북마크 한 건을 회원 × 공고로 식별하는 독립 애그리거트로 둔다. 루트 `NoticeBookmark`는 대상과 저장 시각을 나타내며, 생성·삭제는 이 경계를 통해 처리한다. 동일한 회원·공고의 중복 방지와 동시 요청의 멱등성은 DB UNIQUE 제약과 원자적 저장으로 보장한다. 회원의 전체 북마크를 한 번에 복원하지 않는다.
- `notice/bookmark` 애그리거트 영역의 `domain`은 루트, `presentation`은 HTTP 계약, `application`은 저장·해제·목록 조율, `infrastructure`의 `NoticeBookmarkRepository`는 루트 저장·복원을 담당한다. 목록과 상태 조회는 필요한 조회 계약을 사용한다. JDBC 사용 여부와 애그리거트 여부는 구분한다. 새 모듈은 만들지 않으며 공고 기준 데이터는 계속 읽기만 한다.
- 기존 `housingapplication/wishlist`의 `NoticeHouseLikes`는 공고 안의 주택 찜과 저장한 주택 하나의 불변 조건을 관리한다. 공고 북마크는 주택 선택과 독립이므로 그 애그리거트에 넣지 않는다. A11·A14에서 뒤 순서의 `housingapplication`을 참조하지 않도록 공고 북마크 기능은 `notice` 모듈에 둔다.
- `notice/search`의 카드 조립과 조회를 재사용하고 `notice/detail`은 북마크 상태를 조회한다. 애그리거트 구조도·영역 구조·용어와 기존 notice 읽기 전용 설명을 갱신하고, 경계 및 동시성 결정은 ADR에 기록한다.

## 검증 — 단계 → 확인 방법

- API 및 DB 통합 테스트 → 중복·동시 저장, 반복 삭제, 사용자 격리, 없는 공고, 미인증, 페이징 경계와 빈 결과, A11·A14의 로그인/비로그인 상태 확인.
- 회귀 및 정적 검사 → `backend`에서 `./gradlew build` (Windows `./gradlew.bat build`); PostgreSQL Testcontainers에 Docker 필요. 실행 불가 시 사유와 실제 실행 결과를 기록한다.
- 문서·diff → 기존 계약과 스크랩 목록 정렬·노출 범위, 응답 예시 및 인증 조건을 대조한다.

## 하지 않을 것

- 프런트엔드 UI 연동, A21 일정의 스크랩 필터, 주택 찜 API 변경, `totalUnits` 계산 변경.

## 열린 질문 및 제안

- 경로는 `/api/me/notices/{noticeId}/bookmark`, `/api/me/notice-bookmarks`를 사용한다.
- 내 공고 북마크는 오래된 마감 공고도 보존하고 저장 시각 내림차순, 동률은 공고 ID로 안정 정렬하는 안을 제안한다. 페이지 크기·응답 외형은 A11 계약을 따른다.
- 현재 A11·A14를 포함한 공고 API는 모두 로그인 필수다. 요청하신 비로그인 `false`가 실제로 관찰되도록 이 두 GET만 공개하는 안을 제안한다. 인증 없는 판정 결과는 기존 미판정 계약으로 처리한다.
- 상세 설계 중 위 범위나 계약을 바꿀 결정이 필요하면 계획을 갱신하고 다시 확인받는다.
