# S15P31A303-374 — 홈 공고 일정 조회 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-374
- 브랜치: `feat/S15P31A303-374-home-schedules`
- 계획서: [계획](../../plan/backend/S15P31A303-374-home-schedules.md)
- 요약: 관심 지역의 접수 일정과 내 진행 중 신청의 확정 일정을 합친 A21 API 및 최소 신청 조회 계약 구현.

## 2. 구조

- notice의 HomeScheduleController → HomeScheduleService → 기존 NoticeListReader·NoticeQuery를 사용한다.
- housingapplication의 ActiveApplicationNoticeQuery 공개 계약과 JDBC 구현으로 회원의 연결 공고 ID 집합을 제공한다. 252 전체 API에 의존하지 않는다.
- 응답·입력 오류·OpenAPI와 A21 명세 및 모듈 설명을 갱신했다.

## 3. 코드

- 기존 접수 상태·지역 매칭 규칙을 재사용한다. 일반 공고는 취소·마감을 제외하고 APPLY만, 내 신청 공고는 지역·접수 상태와 관계없이 모든 FIXED 일정을 조회한다.
- A22와 동일하게 CLOSED만 종료로 제외한다. UNKNOWN·CONTRACTED는 포함하고 MANUAL은 제외한다.
- 현재 버전·규칙 차수의 일정만 사용한다. 기간 끝점을 요청 범위에 맞춰 포함하며 원문에 없는 시각을 생성하지 않는다.
- 공고·원본 일정 ID·끝점으로 key를 구성해 별개 모집 일정의 유실 없이 중복을 제거한다. 날짜·시각·ID로 정렬한다.
- 가독성: 조회·범위 선택과 끝점 조립을 분리하고 공개 계약에 신청 상태 의미를 적었다. 끝점 생성에는 여러 위치 인자가 남아 있으나 일정 한 건의 생성부 안으로 사용을 제한했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` | 성공. 컴파일·NullAway·Checkstyle·전체 테스트 포함 |
| `.\gradlew.bat test --tests com.oinkoink.domain.notice.application.HomeScheduleServiceTest checkstyleTest` | 이후 추가한 현재 차수·정렬·중복 회귀 테스트 통과. import 정렬 위반 수정 후 스타일도 성공 |
| 실제 PostgreSQL·JWT·MockMvc 통합 테스트 | 지역 밖 내 신청, 사용자 격리, UNKNOWN·CLOSED, 일반 공고 APPLY만 포함, 두 범위 중복 제거, TBD 제외, 잘못된 지역·날짜·기간·인증 검사 통과 |
| 단위 테스트 | 31일/32일·역전·KST·빈 목록·미확정·시각 null·하루/기간·현재 차수·정렬·별개 일정 보존 통과 |
| `git diff --check` | 통과 |

- 최초 일반 권한 build는 Gradle 캐시 접근 거부로 실패하여 승인된 확장 권한으로 실행했다.
- 첫 전체 테스트의 OpenAPI 경로 수 기대값을 26으로 갱신했다. 후속 테스트 import 정렬 실패도 수정했다.
- 최신 기준: origin/develop `fc85653`으로 3개 커밋을 충돌 없이 rebase했다. 반영 후 `.\gradlew.bat build` 성공(1분 29초).

## 5. 남은 것·위험

- 미충족 완료 기준: FE 계약 공유·리뷰·실제 머지, 252/신청 생성·상태 변경 API 연결 후 실제 흐름 통합 검증.
- 실제 DB fixture 검증은 통과했지만 아직 없는 신청 API를 통한 검증을 대체하지 않는다.
- 후보 공고 전체를 읽고 현재 버전·일정을 건별 조회한다. 기존 지역·접수 판정을 그대로 쓰기 위한 최소 구현이며 공고 증가 시 일괄 조회 최적화가 필요할 수 있다.
- 전달 상태: 사용자 승인으로 신청 조회 계약 / 홈 일정 API·테스트 / 명세·작업 문서의 3개 커밋으로 분리. 원격 작업 브랜치 push 승인됨. MR 미생성·미머지이며 Jira 완료 처리하지 않음.

## 승인된 커밋 구성

- `feat: [S15P31A303-374] 진행 중 신청 공고 조회 계약 구현`
- `feat: [S15P31A303-374] 홈 공고 일정 API와 테스트 구현`
- `docs: [S15P31A303-374] 홈 일정 명세와 작업 문서 갱신`
- 사용자 승인된 아래 파일만 개별 경로로 stage하고 status·staged diff를 확인했다.

- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/ActiveApplicationNoticeQuery.java`
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcActiveApplicationNoticeQuery.java`
- `backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/HomeScheduleResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/HomeScheduleService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/HomeScheduleController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/README.md`
- `backend/src/test/java/com/oinkoink/domain/notice/application/HomeScheduleServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `docs/api/notice-analysis-api.md`
- `docs/plan/backend/S15P31A303-374-home-schedules.md`
- `docs/result/backend/S15P31A303-374-home-schedules.md`
