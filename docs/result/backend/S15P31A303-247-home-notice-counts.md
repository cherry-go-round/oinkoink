# S15P31A303-247 — 홈 공고 건수 API(A20)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-247
- 브랜치: feat/S15P31A303-247-home-notice-counts
- 계획서: [A20 계획](../../plan/backend/S15P31A303-247-home-notice-counts.md)
- 한 줄 요약: 지역 코드로 홈 접수 전·접수 중 공고 건수를 조회하는 A20을 구현했다.

## 2. 구조

- notice/presentation: NoticeListApi·NoticeListController·HomeNoticeCountRequest와 기존 필터 오류 처리.
- notice/application: HomeNoticeCountResponse와 NoticeListService의 집계 메서드.
- 기존 서비스·실제 PostgreSQL 통합·OpenAPI 테스트 확장.
- API 명세와 ADR 0007에 코드 전달·기기 지역 목록·이름 입력 호환성 기록.

## 3. 코드

GET /api/me/home/notice-counts는 region 반복 쿼리로 5자리 코드를 받는다.
생략하면 전국, 복수는 OR이며 잘못된 코드·빈 값·ALL·이름은 400이다.
기존 JWT 필터로 인증하며 집계는 회원별 데이터가 아니므로 회원 ID를 조회하지 않는다.
한 번 읽은 후보와 같은 KST 기준 시각에서 두 건수를 계산하며 판정을 호출하지 않는다.
지역과 상태는 목록 규칙을 재사용해 일정 미확인은 upcomingCount에 포함한다.
원래 목록에서 지원하던 코드 입력은 문서에 명시하고 이름 호환성은 유지했다.

가독성 검토: HTTP 입력·바인딩 처리는 요청 DTO, 응답 래핑은 Controller,
집계는 기존 목록 서비스에 두었다. 기존 private 조회 흐름을 재사용해 새 추상화는 추가하지 않았다.
남은 한계는 기존 후보 전체 메모리 조회·정렬 비용과 지역 포함 관계의 코드 규칙 의존이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| backend에서 .\gradlew.bat build 첫 실행 | 270건 중 2건 실패. 빈 region 바인딩과 OpenAPI 경로 수 검사 수정 |
| backend에서 .\gradlew.bat build 재실행 | 성공. 271 건, 실패 0 ·건너뜀 0. Checkstyle·NullAway·빌드 포함 |
| git diff --check | 통과 |
| git fetch origin 및 HEAD..origin/develop 확인 | 작성 시작 기준 104ab02 이후 develop 5개 커밋 추가 확인 |

첫 실행의 일반 sandbox는 Gradle 캐시 잠금 파일 접근이 거부되어 권한을 확보한 후 실행했다.
사용자 커밋 승인 후 origin/develop f03b038로 rebase를 완료했다.
357의 A5 추가가 OpenAPI 경로 수 검사·notice README·API 문서와 겹친다.
A5와 A20의 검사를 모두 보존하고 OpenAPI 경로 수를 17개로 맞췄다. README도 양쪽 설명을 보존했다.

## 5. 남은 것·위험

- A21·A22 및 247 전체 완료 기준은 미충족이다. Jira 완료 처리하지 않았다.
- FE SQLite·실제 Home 연동 및 실화면 검증은 수행하지 않았다.
- DB 스키마·운영 DB·사전 데이터는 변경하지 않았다.
- 최신 develop 반영 후 전체 빌드를 다시 실행했다. 최종 결과는 아래 후속 검증 기록을 따른다.
- 전달 상태: 사용자 승인에 따라 구현·테스트와 계약·기록 문서의 2개 단위로 커밋한다. 미push·MR 없음. push/MR은 별도 승인 필요.

## 커밋 승인안

메시지: feat: [S15P31A303-247] 홈 공고 건수 API 구현 / docs: [S15P31A303-247] 지역 코드 계약과 A20 작업 기록 정리

승인 후 아래 경로만 개별 지정해 stage한다. 디렉터리·와일드카드 staging은 하지 않는다.

- backend/docs/adr/0007-region-code-api-contract.md
- backend/src/main/java/com/oinkoink/domain/notice/application/HomeNoticeCountResponse.java
- backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java
- backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListController.java
- backend/src/main/java/com/oinkoink/domain/notice/presentation/HomeNoticeCountRequest.java
- docs/plan/backend/S15P31A303-247-home-notice-counts.md
- docs/result/backend/S15P31A303-247-home-notice-counts.md
- backend/docs/adr/README.md
- backend/src/main/java/com/oinkoink/domain/notice/README.md
- backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java
- backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java
- backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java
- backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java
- docs/api/notice-analysis-api.md
- docs/api/notice-list-api.md

## Controller 구성 수정

사용자 요청에 따라 A20을 기존 NoticeListApi·NoticeListController에 통합하고 별도 HomeNoticeApi·Controller는 제거했다. URL과 계약은 유지한다. 기존 필터 오류 처리 범위를 확장할 필요도 없어 원래 상태로 돌렸다. 수정 후 backend에서 .\gradlew.bat build 성공. 271건 테스트, 실패·건너뜀 0. Checkstyle·NullAway 포함.

## 최신 develop 반영 후 검증

- origin/develop f03b038로 rebase 완료. A5 추가와의 OpenAPI·README 충돌은 양쪽 내용을 보존해 해결했다.
- backend에서 .\gradlew.bat build 성공: 테스트 277건, 실패·건너뜀 0. Checkstyle·NullAway 포함.
- git diff --check 통과. 구현·테스트 및 계약·기록 문서 두 커밋으로 전달하며 push·MR은 수행하지 않았다.

## curl 실서버 검증

- backend에서 `bootTestRun --args="--server.port=18080"`으로 격리 PostgreSQL과 실제 Tomcat 실행.
- 저장소 `notice/sample-notices.sql` 샘플 3건을 임시 DB에 적재. 공개 테스트용 키의 10분 JWT 사용(토큰 미기록).
- curl.exe A20 전국 요청: HTTP 200, upcomingCount=0·openCount=1.
- region=50110: HTTP 200, 두 값 0.
- region=11110&region=41110: HTTP 200, upcomingCount=0·openCount=1.
- region=99999 및 빈 region: HTTP 400 INVALID_NOTICE_FILTER. 토큰 없음: HTTP 401 UNAUTHORIZED.
- A13 OPEN=1·UPCOMING=0으로 A20과 일치. 운영 서버·운영 DB는 사용하지 않음.
- 추가 curl 검증 기록은 사용자 push·MR 요청에 따라 문서 커밋에 포함한다.

## MR 직전 최신 반영

- origin/develop c3f835a로 rebase 완료. 회원가입·약관 API와 A20의 OpenAPI 검사를 보존해 전체 경로 수를 19개로 맞췄다.
- backend .\gradlew.bat build 성공: 테스트 296 건, 실패 0. Checkstyle·NullAway 포함.
- A20만 구현 완료이며 A21·A22 및 FE 연동은 범위 밖이다. MR에서 247 전체를 완료 처리하지 않는다.

## MR 충돌 해결

- origin/develop 5d53d5e로 rebase. OpenApiDocumentationTest의 A7~A10 검사와 A20 검사를 보존하고 경로 수를 23개로 수정했다.
- notice README의 원문·근거 설명과 홈 건수 설명을 모두 보존했다. 업무 API 코드는 충돌 없이 유지됐다.
- backend .\gradlew.bat build 성공: 테스트 309 건, 실패 0 ·건너뜀 0. Checkstyle·NullAway 포함.
- 기존 두 커밋 구성을 유지하고 force-with-lease로 MR 브랜치를 갱신한다. 머지는 수행하지 않는다.
