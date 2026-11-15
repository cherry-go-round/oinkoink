# S15P31A303-815 — 스크랩 목록 필터와 전체 스크랩 수

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-815
- 브랜치: `feat/S15P31A303-815-bookmark-filters`
- 계획서: [S15P31A303-815-bookmark-filters.md](../../plan/backend/S15P31A303-815-bookmark-filters.md)
- 한 줄 요약: `GET /api/me/notice-bookmarks`에 A11의 다섯 필터와 필터 전 전체 건수를 추가하고 저장순을 유지한다.
- Jira: 홍석호 / High / 2 SP / 현재 활성 6주차 스프린트 / 진행 중. -797·-738과 관련 링크를 연결했다.

## 2. 구조

- bookmark presentation의 `NoticeBookmarkSearchRequest`가 HTTP 조건과 페이지를 검증하고 기존 `NoticeSearchServiceRequest`로 변환한다. Controller는 변환한 서비스 입력을 전달한다.
- bookmark application의 `NoticeBookmarkPageResponse`가 기존 페이지 필드와 카드 타입을 재사용하고 `bookmarkTotalCount`를 추가한다. A11의 `NoticePageResponse`는 변경하지 않았다.
- `NoticeBookmarkRepository`는 숨기지 않은 회원 스크랩 ID 전체를 저장 시각 내림차순·동률 내부 공고 ID 내림차순으로 조회한다.
- `JdbcNoticeListQueryRepository`는 공고 후보 조회의 조건을 하나로 유지하고 스크랩 조회에 ID 제한만 추가한다.
- `NoticeListService`는 요청 검증 → JDBC 후보 조회 → 저장순 복원 → 접수·지역 필터 → 건수·페이지 → 현재 페이지 판정·카드 조립 순서로 실행한다.
- 새 요청·응답 패키지마다 `@NullMarked`를 선언했다. DB·스키마·새 의존성은 변경하지 않았다.

## 3. 코드

### 필터와 호환성

- `agency`·`displayType`·`applicantType`은 A11의 SQL 조건을 재사용한다. 접수 상태 계산과 지역 대조도 A11의 Java 로직을 재사용한다.
- `UPCOMING`은 내부의 `BEFORE_RECEIPT`·`UNKNOWN`, `OPEN`은 `RECEIVING`, `CLOSED`는 `CLOSED`로 바꾼다. 생략 시 조건 없는 목록으로 만들어 오래된 마감 공고도 반환한다.
- `totalCount`는 필터 후 전체 후보 수, `hasNext`는 그 수와 요청한 page·size로 계산한다. 필터 전에 페이지를 자르지 않는다.
- `bookmarkTotalCount`는 기존 `count(memberId)`로 구하므로 필터·페이지에 영향을 받지 않는다. 기존 정책대로 숨긴 공고는 제외한다.
- `regionUnknownCount=0`, 비활성 `resultFilter`, `bookmarked=true` 카드, 인증과 회원 격리를 유지한다. 사용자 작성 최신 API 명세가 이미 일치하여 해당 명세는 수정하지 않았다.

### 정렬과 가독성 검토

- 재사용한 지역 필터에 A11 정렬이 포함돼 있어 스크랩 저장순을 바꿀 수 있었다. 회귀 테스트가 이 문제를 찾아냈고, `.sorted(rowOrder())`를 A11 호출부로 옮겼다. 지역 필터는 순서를 보존하며 A11은 이전과 같은 정렬을 명시적으로 적용한다.
- `rows` → `filtered` → `pageRows`를 구분하여 필터·집계·페이지·판정 순서가 공개 메서드에서 드러난다. 긴 생성자 호출은 인자별로 나눠 선언과 대조할 수 있게 했다.
- JDBC 필터를 별도로 복사하지 않고 기존 필터 조립을 공유한다. 응답 타입의 Javadoc에 두 건수의 기준을 구분했다.
- 한계: 후보 전체 ID와 조건에 맞는 공고 자료를 메모리에 올린다. 대량 스크랩에 대한 DB 페이징 최적화는 이번 범위에 포함하지 않았다. 시점에 따라 계산되는 접수 상태와 API의 평탄한 위치 인자는 남아 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava compileTestJava` | 성공. main의 NullAway·시간대 정적 검사 및 테스트 컴파일 포함 |
| `.\gradlew.bat test --tests '*NoticeBookmarkIntegrationTest' --tests '*NoticeListServiceTest' --tests '*HiddenNoticeQueryTest' checkstyleMain checkstyleTest` | 첫 실행 실패. Windows 한글 사용자 경로의 Mockito 동적 Byte Buddy 에이전트를 로딩하지 못함 |
| `.\gradlew.bat -I build/test-agent/agent.init.gradle test --tests '*NoticeBookmarkIntegrationTest' --tests '*NoticeListServiceTest' --tests '*HiddenNoticeQueryTest' checkstyleMain checkstyleTest` | 임시 에이전트 설정으로 실행. 초기에 저장순 회귀 2건을 발견해 정렬을 수정. 다음 실행에서 테스트 55개 통과 후 import 순서 경고 1건으로 스타일 실패하여 수정 |
| `.\gradlew.bat -I build/test-agent/agent.init.gradle build` | 최종 성공(3분 1초). 187개 suite, 테스트 1,723개, 실패 0·오류 0·건너뜀 0. Checkstyle main/test 위반 0. assemble, NullAway·시간대 검사, ArchUnit 및 PostgreSQL 통합 테스트 포함 |
| 주요 회귀 | 북마크 통합 16개·공고 목록 서비스 21개·숨김 조회 3개 통과. 필터 축 조합·복수 선택·잘못된 값·무필터·빈 결과·회원 격리·범위 밖 페이지·저장순·동률·숨김·오래된 마감·미확인 일정과 현재 페이지에만 판정 호출을 검증 |
| `git diff --check` | 성공. 최종 문서 작성 후에도 확인 |

- 실행 환경: Docker Desktop을 시작해 Testcontainers PostgreSQL을 사용했다. 별도 사용자 컨테이너는 변경하지 않았다.
- 로컬 우회: 정상인 `byte-buddy-agent-1.18.15.jar`를 영문 경로 `backend/build/test-agent/`에 복사하고 임시 Gradle init script로 `-javaagent`를 지정했다. 저장소의 build.gradle은 변경하지 않았다. 이 두 파일은 무시되는 빌드 산출물이므로 커밋 대상이 아니다. 이 환경에서 재실행할 때 위 `-I` 옵션이 필요하다.
- 최신 기준 브랜치: `git fetch origin`으로 `origin/develop=b7438d87`을 확인했다. 현재 작업 기반 `12cc1f5c`보다 6개 커밋 앞서며 추가 변경은 AI 및 해당 계획·결과 문서로, backend 경로의 변경은 없다. 사용자의 커밋·push·MR 승인 후 커밋하고 `git rebase origin/develop`을 수행해 충돌 없이 최신 기준을 반영했다. rebase 전후 backend 경로의 diff가 없고 전체 추가 변경은 AI 경로 및 그 문서이므로 기존 전체 빌드·curl 결과가 그대로 유효하다. 동일 내용에 대한 검사는 중복 실행하지 않았다.
- 생략: FE 코드는 변경하지 않았고 FE 검사·화면 검증·배포는 수행하지 않았다.


### 실제 HTTP curl 확인 (추가)

- `./gradlew.bat bootTestRun --args='--server.port=19080 --server.address=127.0.0.1 --management.server.port=19090 --management.server.address=127.0.0.1'`으로 전용 Testcontainers PostgreSQL을 사용하는 로컬 서버를 실행했다. health 응답은 UP이었다.
- 전용 테스트 DB에 기존 `sample-notices.sql`을 적재하고 실제 회원가입 API로 테스트 회원 2명과 JWT를 만들었다. 서버·인증 필터·MVC 바인딩·서비스·JDBC·PostgreSQL·JSON 직렬화를 통과한 실제 HTTP 응답이다. 테스트 더블은 사용하지 않았고 프로필 미완료 회원이므로 외부 판정 호출 결과는 이 확인의 범위가 아니다.
- Windows `curl.exe`로 22건의 HTTP 요청과 결과 assertion을 실행해 모두 통과했다(회원가입 2, 저장 2, 목록·오류 17, OpenAPI 1). health 요청은 별도다.

| 요청 조건 | HTTP | totalCount | bookmarkTotalCount | 확인 |
| --- | --- | --- | --- | --- |
| 없음 | 200 | 2 | 2 | 최근 저장순 SH428 → M08, 마감된 공고 포함 |
| agency=LH | 200 | 1 | 2 | M08 |
| displayType=HAPPY | 200 | 1 | 2 | SH428 |
| applicantType=STUDENT | 200 | 1 | 2 | SH428 |
| region=11000 | 200 | 1 | 2 | SH428 |
| agency=SH & displayType=PURCHASE | 200 | 0 | 2 | 조건 불일치 빈 결과와 전체 스크랩 수 구분 |
| agency=LH·SH & displayType=HAPPY·PURCHASE | 200 | 2 | 2 | 축 안 OR·축 사이 AND |
| receiptStatus=UPCOMING / OPEN / CLOSED | 200 | 0 / 0 / 2 | 2 | 샘플 공고의 실제 마감 상태와 일치 |
| size=1, page=0 / 1 / 2 | 200 | 2 | 2 | 각각 SH428 / M08 / 빈 목록, hasNext=true / false / false |
| agency=LH & size=1 | 200 | 1 | 2 | 원본 첫 페이지 뒤의 항목도 필터 후 정상 반환 |
| 다른 회원 & agency=LH | 200 | 0 | 0 | 회원 격리와 전체 스크랩 없음 |
| 미인증 | 401 | — | — | 인증 유지 |
| agency=INVALID | 400 | — | — | INVALID_NOTICE_FILTER |
| /v3/api-docs | 200 | — | — | 다섯 필터·page·size 및 NoticeBookmarkPageResponse.bookmarkTotalCount 확인 |

- 재현용 스크립트·요약은 무시되는 `backend/build/curl-smoke/verify.ps1`, `results.json`에 남겼다. 마지막 응답도 테스트 데이터이며 커밋하지 않는다. 검증 중 제품 코드는 변경하지 않았다.

## 5. 남은 것·위험

- 기능 구현 및 로컬 검사 완료 기준의 미충족 항목: 없음.
- 전달 절차: 사용자가 커밋·push·MR 생성을 승인했다. 승인된 17개 경로를 각각 stage하고 status·cached diff를 확인해 커밋했다. 최신 develop 반영까지 확인했다. 이 문서는 push 직전의 기록이며 원격 push·MR 생성 결과는 최종 보고에 남긴다. 머지·배포는 사람이 확인하며 Jira는 진행 중으로 유지한다.
- 위험: Java에서 필터·페이지를 처리하는 기존 방식의 메모리 비용, 로컬 Mockito 에이전트 경로 문제. 최신 원격 반영 이후 내용이 바뀌면 영향 검사를 다시 수행한다.
- 문서 기록 시점에는 커밋·최신 기준 반영 완료, push·MR 생성 예정, 미머지·미배포다.

### 검토용 커밋 계획

단일 목적의 커밋 1개:

`feat: [S15P31A303-815] 스크랩 목록 필터와 전체 건수 제공`

아래는 사용자가 승인한 저장소 루트 기준의 개별 add 대상이다. 각 경로를 하나씩 지정한 뒤 `git status`, `git diff --cached`를 확인하고 커밋했다.

```text
backend/src/main/java/com/oinkoink/domain/notice/README.md
backend/src/main/java/com/oinkoink/domain/notice/bookmark/application/NoticeBookmarkService.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/application/dto/response/NoticeBookmarkPageResponse.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/application/dto/response/package-info.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/infrastructure/NoticeBookmarkRepository.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/NoticeBookmarkController.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/api/NoticeBookmarkApi.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/dto/NoticeBookmarkSearchRequest.java
backend/src/main/java/com/oinkoink/domain/notice/bookmark/presentation/dto/package-info.java
backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListQueryRepository.java
backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListService.java
backend/src/main/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepository.java
backend/src/test/java/com/oinkoink/domain/notice/bookmark/presentation/NoticeBookmarkIntegrationTest.java
backend/src/test/java/com/oinkoink/domain/notice/search/application/NoticeListServiceTest.java
backend/src/test/java/com/oinkoink/domain/notice/search/infrastructure/HiddenNoticeQueryTest.java
docs/plan/backend/S15P31A303-815-bookmark-filters.md
docs/result/backend/S15P31A303-815-bookmark-filters.md
```
