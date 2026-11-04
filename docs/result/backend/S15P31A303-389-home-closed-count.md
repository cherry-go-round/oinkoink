# S15P31A303-389 — 홈 공고 건수에 마감 건수 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-389
- 브랜치: `feat/S15P31A303-389-home-closed-count`
- 계획서: [승인된 계획](../../plan/backend/S15P31A303-389-home-closed-count.md)
- 한 줄 요약: A20 응답에 A11 CLOSED 목록과 같은 노출·지역 규칙을 적용한 `closedCount`를 추가했다.

## 2. 구조

- notice/application: 기존 홈 집계에서 마감 후보를 포함하고 응답 DTO에 세 번째 건수를 추가했다.
- notice/presentation: 기존 A20 OpenAPI 설명을 확장했다.
- 서비스·PostgreSQL/HTTP 통합·OpenAPI 테스트에서 건수 계약을 검증한다.
- API 명세와 notice README에 세 건수 계약을 반영했다.

## 3. 코드

홈 조회 조건의 `includeClosed`를 true로 설정해 기존 `findRows`와 지역 필터를 그대로 사용한다.
동일 기준 시각의 후보에서 CLOSED를 세므로 A11의 마감 후 30일 노출 경계를 재사용한다.
기존 UPCOMING(일정 미확인 포함)·OPEN 집계와 지역 입력 검증은 유지한다.
조회 오류를 잡아 0으로 바꾸지 않으며 판정 API를 호출하지 않는다.

가독성 검토: 집계 순서와 세 상태의 대응을 같은 메서드에서 확인할 수 있고,
추가 타입·계층·보조 호출 없이 응답 생성까지 연결된다.
기존 조회 조건 생성자의 빈 필터·boolean 위치 인자를 대조해야 하는 한계는 남지만,
이번 필드 추가를 위해 조회 계약 전체를 재설계하지 않았다.

사용자 승인으로 같은 파일의 `findFilterChoices`도 null 계약을 정정했다.
`displayType()`이 nullable이므로 이를 모은 지역 변수는 `List<@Nullable String>`으로 선언한다.
NullAway의 제네릭 추론에서 원소 타입이 non-null로 남지 않도록 `map`에도
`<@Nullable String>` 타입 인자를 명시했다.
11월 2일 `b7569df`에서 추가된 선언이며, 선택지 필터의 실행 동작은 바꾸지 않는다.

## 4. 검증 결과

- 고정 Clock 서비스 테스트: 접수 종료 시각, 마감 30일 포함·31일 제외, 지역별 A11 일치,
  전국 공고·복수/중복 지역, 기존 건수, 빈 결과·조회 오류 전파·판정 미호출을 검증한다.
- 실제 PostgreSQL/HTTP 테스트: 마감 30일·31일 fixture를 각각 생성해 A20 JSON과
  A11 CLOSED totalCount를 비교한다. 기존 OPEN·400·401 검증도 유지한다.
- OpenAPI 테스트: 생성된 HomeNoticeCountResponse 스키마의 세 필드를 확인한다.
- 첫 기본 샌드박스 실행은 사용자 Gradle 캐시 잠금 파일 쓰기 권한 부족으로 실패했다.
  이전 성공 실행처럼 `require_escalated`로 재실행해 해결했다.
- 초기 빌드의 줄 길이 위반·기존 쿼리 인자 검증·OpenAPI 참조 경로 실패를 수정했다.
- 추가 DB 테스트가 추출 일정 행을 수정해 불변 트리거에 걸렸으므로,
  각 날짜의 데이터를 처음부터 만드는 매개변수 테스트로 변경했다.
- 기존 A11은 시각 없는 종료일을 다음 날 00시 경계로 보정한다.
  31일 fixture가 이 보정으로 30일 경계에 포함되는 것을 확인했고,
  경계 검증 fixture에 종료 시각 18:00을 명시했다. A11 계산 규칙은 변경하지 않았다.
- 최종 `backend/.\gradlew.bat build`: BUILD SUCCESSFUL (2026-11-04).
  XML 집계 기준 테스트 392건, 실패·오류 0건, 건너뜀 0건. Checkstyle·NullAway·assemble 포함.
- `git diff --check`: 통과. staged 변경 없음.
- 사용자 승인 null 계약 정정 후 `backend/.\gradlew.bat compileJava checkstyleMain`: 통과.
  변수 타입만 바꾼 첫 시도는 NullAway 타입 추론 오류로 실패했고,
  `map` 타입 인자를 함께 명시한 최종 수정은 컴파일·NullAway·Checkstyle 모두 통과했다.
  타입 애너테이션만 바뀌어 실행 동작에 영향이 없으므로 전체 테스트는 재실행하지 않았다.
- `git fetch origin` 후 기준 브랜치와 공통 조상은 모두
  `88e2c88fee5a9a9ee2f0d11f54e35dd3232fcc22`였다. 추가 rebase는 필요 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰·실제 머지. Jira 완료 처리는 하지 않았다.
- 실제 FE 화면 연동·배포 검증은 수행하지 않았다.
- Notion 원본 명세 동기화는 별도 전달이 필요하다. 저장소 API 명세는 갱신했다.
- 전달 상태: 사용자 승인에 따라 기능·null 계약·문서의 세 커밋으로 분리했다.
  기능 커밋은 `4c95e51`이다. push·MR은 수행하지 않았다. 사람의 실제 머지 후 완료 조건을 확인한다.

## 커밋 승인안

### 1. 기능·회귀 테스트·API 계약

메시지: `feat: [S15P31A303-389] 홈 공고 마감 건수 추가`

승인 후 다음 파일을 각각 정확한 경로로 stage한다.

- `backend/src/main/java/com/oinkoink/domain/notice/application/HomeNoticeCountResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`: 홈 집계 변경 hunk만. null 계약 정정은 제외한다.
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `docs/api/notice-analysis-api.md`

### 2. 기존 null 계약 정정

메시지: `fix: [S15P31A303-389] 공고 유형 목록의 nullable 원소 계약 정정`

- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`: findFilterChoices의 nullable 목록·map 타입 인자 정정 hunk만.

### 3. 계획·결과 기록

메시지: `docs: [S15P31A303-389] 마감 건수 작업 계획과 검증 결과 기록`

- `docs/plan/backend/S15P31A303-389-home-closed-count.md`
- `docs/result/backend/S15P31A303-389-home-closed-count.md`

stage 후 `git status`·`git diff --cached`를 검토한다. push·MR은 별도 승인 대상이다.
