# S15P31A303-436 — notice 모듈에 패키지 배치·명칭 규칙 적용 (MR 2/5)

## 1. 머리말

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436)
- 브랜치: `refactor/S15P31A303-436-notice-package-rules` (!265의 끝 커밋 de71f1c에서 분리, 커밋 뒤 `origin/develop` efe6d47 위로 rebase)
- 계획서: [docs/plan/backend/S15P31A303-436-notice-package-rules.md](../../plan/backend/S15P31A303-436-notice-package-rules.md)
- 한 줄 요약: `notice` 모듈의 조회 계약 이름, application·presentation 하위 패키지를 규칙에 맞추고 검사의 적용 모듈에 `notice`를 넣었다. JSON 응답은 그대로이고 OpenAPI는 응답 클래스 이름을 바꾼 스키마 이름 두 개만 달라졌다.

## 2. 구조

`notice` 모듈의 바뀐 배치다. 괄호 안에 옮기거나 새로 만든 것을 적었다.

```text
notice/
├── presentation/
│   ├── Controller 5개, 예외 핸들러 3개
│   ├── api/   *Api 4개, *Examples 4개               (presentation 루트에서 옮김)
│   │          HomeScheduleApi                       (새 파일)
│   └── dto/   *Request 3개                          (presentation 루트에서 옮김)
├── application/
│   ├── 서비스 9개, NoticeBatchScheduler, NoticePageAssembler, EvidenceClauseFilter, FileUrlSigner
│   ├── NoticeQueryRepository, NoticeTrackQueryRepository, NoticeEvidenceQueryRepository   (이름 변경)
│   ├── NoticeListQueryRepository, ApplicationNoticeSearchQueryRepository                  (새 interface)
│   ├── NoticeCandidate                              (infrastructure에서 옮김)
│   ├── NoticeRegionOption                           (그대로)
│   ├── dto/request/    NoticeSearchServiceRequest   (NoticeSearchQuery에서 이름 변경)
│   ├── dto/response/   *Response 17개               (application 루트에서 옮김)
│   └── exception/      예외 6개                     (application 루트에서 옮김)
├── domain/             (변경 없음)
└── infrastructure/
    ├── JdbcNoticeQueryRepository, JdbcNoticeTrackQueryRepository, JdbcNoticeEvidenceQueryRepository  (이름 변경)
    └── JdbcNoticeListQueryRepository, JdbcApplicationNoticeSearchQueryRepository                     (Reader에서 이름 변경, interface 구현)
```

| 종류 | 수 |
| --- | --- |
| 옮기거나 이름을 바꾼 파일(main 44, test 2) | 46 |
| 새 파일(interface 2, `HomeScheduleApi`, `package-info.java` 5) | 8 |
| import·타입 이름만 바뀐 다른 모듈 main 파일(`judgment` 13, `housingapplication` 6, `preparation` 1) | 20 |
| 고친 테스트 파일(이름을 바꾼 2개 포함) | 39 |
| 문서(`notice`·`judgment`·도메인 README, 가독성 문서, API 명세, `backend/AGENTS.md`) | 6 |
| 동결 목록(`backend/config/archunit/`) | 1 |

## 3. 코드

### 조회 계약

| 전 | 후 |
| --- | --- |
| `NoticeQuery`, `NoticeTrackQuery`, `NoticeEvidenceQuery` | `NoticeQueryRepository`, `NoticeTrackQueryRepository`, `NoticeEvidenceQueryRepository` |
| `JdbcNoticeQuery`, `JdbcNoticeTrackQuery`, `JdbcNoticeEvidenceQuery` | 각각 뒤에 `Repository`를 붙임 |
| `infrastructure/NoticeListReader`(클래스) | `application/NoticeListQueryRepository`(interface) + `infrastructure/JdbcNoticeListQueryRepository` |
| `infrastructure/ApplicationNoticeSearchReader`(클래스) | `application/ApplicationNoticeSearchQueryRepository`(interface) + `infrastructure/JdbcApplicationNoticeSearchQueryRepository` |

- 새 interface 두 개의 메서드는 기존 클래스의 공개 메서드 그대로다. 구현 클래스에는 `implements`와 `@Override`만 보탰고 SQL과 매핑은 고치지 않았다. 메서드 주석은 interface로 옮겼다.
- `NoticeCandidate`는 application 루트의 별도 파일로 옮겼다. package 선언과 import만 바뀌었다. 근거는 계획서의 "열린 질문" 절에 적었다.
- `ApplicationNoticeSearchReader` 안에 있던 `SearchResult`, `Row`는 새 interface 안으로 옮겼다. 지금도 중첩 record였고 조회 결과를 나르기만 한다.
- 이 변경으로 `NoticeListService`, `HomeScheduleService`, `ApplicationNoticeSearchService`가 `infrastructure`를 import하지 않는다. 남은 application → infrastructure 참조는 `NoticeBatchScheduler`의 `NoticeBatchClient` 하나다(범위 밖).

### application

- `*Response` 17개를 `dto/response`로, 예외 6개를 `exception`으로 옮겼다. 본문은 그대로다.
- `HomeNoticeCountResponse` → `NoticeStatusCountResponse`, `NoticeListService.countHomeNotices` → `countNoticesByStatus`. 필드와 계산은 그대로다.
- `NoticeSearchQuery` → `dto/request/NoticeSearchServiceRequest`, `NoticeSearchRequest.toQuery()` → `toServiceRequest()`.
- `HomeScheduleResponse`는 위치만 옮겼다. 이름과 `HomeScheduleService`는 S15P31A303-443에서 다룬다.

### presentation

- `*Api` 4개와 `*Examples` 4개를 `api`로, 요청 DTO 3개를 `dto`로 옮겼다.
- `HomeScheduleApi`를 새로 만들어 `HomeScheduleController`의 매핑·`@Operation`·`@Parameter`·바인딩을 옮겼다. Controller에는 `region`이 빈 목록일 때 예외를 던지는 본문만 남았다. 바인딩 이름은 다른 `*Api`처럼 명시했다(`@RequestParam("from")`).
- `ApplicationNoticeSearchRequest`의 `keyword()`, `pageOrDefault()`, `sizeOrDefault()`를 `public`으로 바꿨다. Controller와 패키지가 달라졌기 때문이다.
- `*Api` 4개의 주석에 있던 `{@link …Controller}`를 `{@code …Controller}`로 바꿨다. 링크를 유지하려면 `api` 패키지가 주석 때문에 Controller를 import해야 한다.

### 옮긴 파일의 본문 대조

옮기거나 이름을 바꾼 46개 파일을 옮기기 전 내용과 대조했다. package·import 줄을 빼고 이름 변경을 적용한 뒤 공백을 무시하고 비교했다.

- 39개는 완전히 같다.
- 7개는 위에 적은 의도한 변경이 있다: 조회 구현 2개(`implements`, `@Override`, 주석 이동), `*Api` 4개(주석 링크), `ApplicationNoticeSearchRequest`(`public`).

### 계획과 달라진 점

- 기준 커밋: 계획서는 열린 MR이 모두 머지된 뒤의 develop에서 분리한다고 적었다. 실제로는 사용자 지시에 따라 !265의 자동 머지를 기다리지 않고 !265의 끝 커밋(de71f1c)에서 시작했다. !265는 작업 도중 머지됐다.
- `NoticeFilterChoices`: !265가 지워서 대상이 아니다. `NoticeRegionOption`은 조회 결과로만 쓰여 application 루트에 그대로 뒀다.
- 다른 모듈 main 파일: 계획서는 조회 계약을 쓰는 13개로 셌다. 응답·예외의 패키지가 바뀌면서 import가 바뀐 파일까지 20개다.
- 커밋 단위: 계획서는 refactor 커밋을 세 개(조회 계약, application, presentation)로 나눴다. 세 단계가 같은 서비스·Controller 파일을 고쳐서 파일 경로로 나눌 수 없다. refactor 커밋 하나로 합친다.
- `backend/AGENTS.md`: 표 한 줄 말고 문장 하나를 더 보탰다. 조회 객체 항목에 "조회 결과 타입은 계약 안에 중첩 record로 두거나 계약 옆에 별도 파일로 둔다."를 넣었다. 표만으로는 두 방식이 모두 허용된다는 점이 드러나지 않는다.
- 문서: 계획서에 없던 두 곳도 이름을 고쳤다. `docs/api/notice-analysis-api.md` 한 줄과 도메인 README 한 줄이다.
- `OpenApiDocumentationTest`: 스키마 이름을 문자열로 확인하는 단언 하나가 `HomeNoticeCountResponse`를 담고 있어 `NoticeStatusCountResponse`로 바꿨다. 그 밖의 테스트 단언은 타입·메서드 이름과 줄바꿈만 바뀌었다.

### 가독성 검토

- 이름이 길어져 120자를 넘긴 줄 15곳을 줄바꿈했다. 다른 모듈에서는 변수·필드 이름을 바꾸지 않아 `NoticeTrackQueryRepository noticeTrackQuery`처럼 타입과 변수 이름이 어긋나는 곳이 있다.
- 남은 한계: `NoticeListQueryRepository.findNotices`가 서비스 입력 타입인 `NoticeSearchServiceRequest`를 받는다. 기존 `NoticeListReader`가 `NoticeSearchQuery`를 받던 것을 그대로 둔 결과다. 조회 계약이 서비스 입력 타입에 기대는 모양이라 따로 정리할 여지가 있다.

## 4. 검증 결과

모두 rebase 전 de71f1c 위의 작업 트리에서 실행했다. rebase 뒤에는 `backend/` 내용이 같아 다시 실행하지 않았다(아래 "최신 기준 브랜치 반영 여부").

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | 성공(2분 51초). 테스트 108개 묶음 1,089건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건. 첫 실행은 테스트가 모두 통과했지만 Checkstyle이 import 순서 27건으로 실패해, 순서를 고친 뒤 다시 실행한 결과다 |
| `PackagePlacementRulesTest`(`APPLIED_MODULES`가 `preparation`, `notice`) | 11건 통과. 옮기기 전에는 P2 17건, P3 6건, P6 3건, P7 8건, P8 300건으로 실패했다 |
| `DependencyRulesTest` | 5건 통과. 동결 목록을 `-PrefreezeArchRules`로 다시 적은 뒤의 결과다 |
| 동결 목록을 옮기기 전과 대조 | 79줄 그대로. 옮기기 전 목록에 이름·패키지 변경을 적용하고 줄 번호를 지워 비교하니 차이 0건이다. 35줄은 줄 번호만 달라졌다 |
| `notice` 테스트 28개 묶음 | 188건 통과 |
| 테스트 메서드·파일 수를 작업 전후로 세어 비교 | 테스트 애너테이션 662개, 파일 111개로 같다 |
| `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교 | 경로 48개, 스키마 172개로 같다. 차이는 스키마 이름 `HomeNoticeCountResponse` → `NoticeStatusCountResponse`, `ApiResponseHomeNoticeCountResponse` → `ApiResponseNoticeStatusCountResponse`와 그 참조 3곳뿐이다. 두 이름을 바꿔 적용하면 차이 0건이다 |
| `notice`의 application·infrastructure에서 `*Query.java`, `*Reader.java` 검색 | 0건 |
| `notice`의 presentation 밖에서 `Home` 검색 | `HomeScheduleService`, `HomeScheduleResponse`만 남았다(S15P31A303-443 대상) |
| 풀리지 않는 주석 링크, 쓰지 않는 `notice` import, 120자를 넘는 줄 검색 | 0건 |
| 고친 문서의 링크 대상 확인 | 가독성 문서의 두 링크 대상 파일이 있다 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: **반영했다.** 커밋 네 개를 만든 뒤 `origin/develop` efe6d47(!265 머지) 위로 rebase했고 충돌은 없었다. develop이 de71f1c 이후 바꾼 파일은 `docs/` 아래 문서 3개뿐이다. `backend/` 트리의 해시가 rebase 전후로 같아서(c16e794) 위 검사를 다시 실행하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 이 MR의 기준은 모두 충족했다. 티켓 전체로는 세 모듈(`housingapplication`, `judgment`, `member`) 적용, `HomeApplications*` 이름 변경, MR 세 개가 남아 있다.
- 남은 작업·위험:
  - 조회 계약의 이름이 바뀌어 `notice`의 계약을 쓰는 진행 중 브랜치는 rebase할 때 import 충돌이 난다. 원격에 `feat/S15P31A303-242-application-record-edit-delete`가 새로 올라와 있다.
  - `*Query`·`*Reader` 이름을 막는 검사는 없다. 새로 그런 이름이 들어와도 테스트가 잡지 못한다.
  - 과거 계획서·결과 문서에는 옛 이름이 그대로 있다. 기록이라 고치지 않았다.
  - S15P31A303-434의 통합 대상 이름은 이제 `NoticeTrackQueryRepository`다(티켓 본문에 적어 둠).
- 전달 상태: 커밋 네 개를 만들고 rebase했다. push와 MR은 하지 않았고 승인이 필요하다. 머지는 사람이 한다.
