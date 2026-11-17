# notice

공고·현재 버전·활성 차수의 읽기 전용 목록과 공통 지역 필터(-353), 공고 상세 공고 정보 A14~A17(-299)을 제공한다.
홈 전체 API(-247)는 별도 작업이다.

## 영역

공고 원본은 backend가 읽기만 하고, 개인 공고 북마크는 독립 애그리거트로 관리한다([ADR 0029](../../../../../../../docs/adr/0029-notice-bookmark-aggregate.md)). 아래 문서의 코드 경로는 영역부터 적는다.

| 영역 | 내용 |
| --- | --- |
| `bookmark/` | 회원 × 공고 북마크 애그리거트, 저장·해제·목록 |
| `search/` | 목록·건수(A11·A13), 지역 선택, 신청 기록용 공고 검색 계약, 판정 모듈이 구현하는 `NoticeJudgmentPort` |
| `detail/` | 공고 상세(A14~A17·A5·A28), 다른 모듈에 주는 조회 계약(`NoticeQueryRepository`·`NoticeTrackQueryRepository`·`NoticeActionQueryRepository`), `RentApplicabilityPort` |
| `schedule/` | 홈 공고 일정, 접수 기간·접수 상태, 신청 모듈이 구현하는 `ActiveApplicationNoticeQueryRepository` |
| `document/` | 첨부·파일 열기·근거(A7~A10) |
| `batch/` | 공고 수집 배치 호출 |

## 목록 (`search`)

| 위치 | 책임 |
| --- | --- |
| `presentation` | A11 목록·A13 건수의 HTTP 계약, JWT 회원 식별, 입력 검증과 공통 응답 |
| `application` | 목록 조립, 다건 판정 연결(판정 모듈이 구현하는 `NoticeJudgmentPort`, -280), 필터·페이지 순서, 홈에서 재사용할 지역 필터 계약 |
| `domain` | 지역 선택·모집 상태·순위별 접수 기간 계산 |
| `infrastructure` | 다중 관계별 집계 SQL과 목록 전용 조회 DTO. 원본·파생 데이터 모두 조회만 수행 |

- API·지역 계약: [notice-list-api.md](../../../../../../../../docs/api/notice-list-api.md)
- 지역 저장·적재 결정: [ADR 0006](../../../../../../../docs/adr/0006-region-reference-and-link-storage.md)
- 지역 초기 데이터·권한: [migration README](../../../../../resources/db/migration/README.md)

`NoticeListService.findNoticeVersionIdsByRegions`는 관심 지역 저장소를 직접 읽지 않는다.
351이 저장한 선택값을 전달하고 247이 응답을 조립하도록 경계를 유지한다.
지역 쓰기는 Flyway와 AI 적재 트랜잭션이 담당한다.

결과 필터는 후보 전체에 판정을 적용한 다음 페이지를 만든다. 그 외 요청은 표시할 페이지의 공고만 다건 판정한다.
공개 `NoticePageResponse`와 내부 `NoticeListResponse`의 구조 변환은 `NoticePageAssembler`가 담당한다.
`applicantTypes` 배열과 추가 `applicantTypeChips`를 구별하며 원문에 없는 접수 시각을 만들지 않는다.
현재 후보 집계·정렬은 메모리를 사용하므로 N+1 방지가 대량 데이터 성능 보장을 뜻하지는 않는다.

## 공고 북마크 목록 (-738·-815)

`GET /api/me/notice-bookmarks`는 `receiptStatus`, `region`, `applicantType`, `displayType`, `agency`를
A11과 같은 값·조합 규칙으로 받는다. 조건 생략 시 오래된 마감 공고까지 포함하며 저장 시각 내림차순
(동률 내부 공고 ID 내림차순)을 유지한다. 기관·표시 유형·신청자 유형은 A11의 JDBC 조건을 재사용하고,
지역·접수 상태는 같은 서비스 규칙으로 대조한 뒤 건수와 페이지를 계산한다. 판정은 최종 페이지에만 연결한다.

`NoticeBookmarkPageResponse`는 기존 카드·페이지 필드를 유지하며 `bookmarkTotalCount`를 더한다.
`totalCount`는 필터 결과 수, `bookmarkTotalCount`는 필터·페이지와 무관한 회원의 전체 스크랩 수다.
두 건수 모두 숨긴 공고는 제외한다. `regionUnknownCount`는 0, `resultFilter`는 비활성이다.
후보 전체를 읽는 현재 목록 방식의 메모리 비용은 동일하게 남는다.

## 공고 상세 (A14~A17 -299, A5 -357)

`NoticeDetailApi`·`NoticeDetailController` → `NoticeDetailService`. 계약은 [판정·근거 API 명세](../../../../../../../../docs/api/notice-analysis-api.md) A14~A17 섹션이다.

| 위치 | 책임 |
| --- | --- |
| `detail/application/NoticeQueryRepository` | 다른 모듈·서비스에 주는 ai 스키마 읽기 계약. 현재 버전·특정 버전·처리 상태, 모집단위·배정·일정·임대조건·보조 객체·근거 수 |
| `detail/infrastructure/JdbcNoticeQueryRepository` | 위 계약의 SQL. 계약 칸은 각 행 `payload_json`·차수 `supporting_objects_json`에서 계약 record로 옮긴다. 읽기 전용 트랜잭션(backend 계정은 공고 테이블 SELECT만) |
| `detail/application/NoticeDetailService` | A14~A17 조립. 차수가 공개 전이면 공고 칸만 있고 목록은 빈 배열. A14는 부른 시각 기준 현재 상황 `getStatus`(`NoticeStatusResponse`). 신청 기록 B9(-241)가 쓰는 공고 기본 정보 `getNoticeBasics`(`NoticeBasicsResponse`, 시각에 따라 바뀌지 않는 제목·기관·지역·공고일. 제목·기관·지역은 A11 목록과 같은 계산) |
| `NoticeTrackQueryRepository` | 판정 모듈 A1·A2·A6용 최소 조회(-355·-358)와 판정에 쓰는 버전 값(`JudgmentVersion`, -434). 상세용과 따로 둔다 |
| `detail/application/NoticeActionQueryRepository`·`detail/infrastructure/JdbcNoticeActionQueryRepository` | 준비 모듈의 다음 할 일(B17, -243)용 공고 행동(`procedure_guidance`) 읽기. 기재 순서, 신청 구분·기한 일정의 외부 id, `payload_json`의 검증 결과 |

- A14의 접수 정보·제목·호수·취소·정정은 목록과 어긋나지 않게 `NoticeListQueryRepository.findNotice`·`NoticeListService.findNoticeItem`(내부 목록 항목 `NoticeListResponse.NoticeItem`)·`NoticePageAssembler.receipt`(-353 계산)를 쓴다
- A17 `appliesToMe`는 공고 모듈 계약 `RentApplicabilityPort`로 받는다. 판정 모듈의 `RentApplicabilityService`가 구현하며 현재 버전 판정 기록의 `applies`를 읽는다
- 판정 규칙(rule·selection_method·household_scope)과 판정용 기준표는 읽지 않는다. 화면용 기준표(지원 한도·본인 부담·임대료 금리)만
- 테스트 데이터: `src/test/resources/notice/sample-notices.sql`(샘플 추출 JSON 3건의 실제 적재 결과). `ai/tests/fixtures/extraction_samples/export_backend_fixture.py`로 다시 만든다
- A5 선정 방식(-357)은 같은 `NoticeDetailApi`·`NoticeDetailController` 아래 `NoticeSelectionService`가 조립한다. 차수 보조 객체 `selection_method`와 순위를 주는 규칙(`ASSIGN_RANK`)의 표시 칸만 읽는다(조건식은 읽지 않음)
- A28 단지 위치·생활환경(-505)은 같은 `NoticeDetailApi`·`NoticeDetailController` 아래 `NoticeComplexService`가 조립한다. 단지가 하나인 공고는 `findComplexImages`와 `detail/domain/ComplexPhotoRule`로 고른 단지 사진 한 장을 서명해 싣는다(-737, 찜 F1과 같은 규칙). `detail/application/NoticeComplexQueryRepository`·`detail/infrastructure/JdbcNoticeComplexQueryRepository`가 `notice_complex`(AI 배치가 기관 단지 목록으로 채움)를 읽는다. 규칙 차수와 무관하게 현재 공고 버전의 행이고, 좌표·주변 시설은 미리 구한 값이라 외부 API를 부르지 않는다. 주변 시설은 `nearby_json`(snake_case)을 계약 record로 옮긴다. 종류별 반경(`radius_m`, 버스 정류장 500)이 있으면 그 종류의 `radiusM`이 된다(-522). 추출 모집단위(A15)와는 A28에서 잇지 않는다. 찜 카드(F1, -608)는 `detail/domain/ComplexMatchRule`(전체 이름(-636) + 이름 지명 + 블록 코드)로 모집단위를 단지에 잇고, 같은 계약의 `findComplexImages`(받은 이미지 문서)를 읽어 `detail/domain/ComplexPhotoRule`(단지가 하나인 공고만, 전경사진 → 단지조감도)로 단지 사진을 고른다

## 원문·근거 (A7~A10, -301)

`NoticeEvidenceApi`·`NoticeEvidenceController`가 A10 첨부 목록·A9 파일 열기·A8 공고 근거를 맡는다. A7(내 판정 근거)은 판정 모듈 `AssessmentEvidenceService`가 판정 기록에서 근거 id를 고른 뒤 `NoticeEvidenceService.createEvidences`로 조립한다.

| 위치 | 책임 |
| --- | --- |
| `document/application/NoticeEvidenceQueryRepository`·`document/infrastructure/JdbcNoticeEvidenceQueryRepository` | 문서(`notice_document`)·조항(`source_evidence`)·근거 연결(`evidence_link`) 읽기 |
| `document/application/NoticeFileService` | A10·A9. 열기 방식 규칙(`openAction`)을 근거 조립과 같이 쓴다 |
| `document/application/NoticeEvidenceService` | A8과 A7·A8 공통 근거 조립(역할·쪽 표시·섹션·위치 종류) |
| `document/application/EvidenceClauseFilter` | 시트에 보여 줄 조항 고르기(제목뿐·갈린 표 행·포함 조항 빼기, 문서·쪽 순서). 저장 데이터는 바꾸지 않는다 |
| `document/application/FileUrlSigner`·`document/infrastructure/client/S3FileUrlSigner`·`document/infrastructure/config/NoticeFileConfig` | S3 GET 서명 URL(AWS SDK v2 `S3Presigner`). 버킷·리전은 `oinkoink.files.*`, 키는 SDK가 `AWS_*` 환경 변수에서 읽는다. 버킷이 비면 서명하지 않는다 |

## 홈 공고 건수(A20)

GET /api/me/home/notice-counts는 로그인 후 지역 코드를 반복 쿼리로 받아 접수 전·접수 중·마감 건수를 반환한다. 각 건수는 A11과 같은 노출·접수 상태·지역 규칙을 적용한다.
NoticeListService의 후보·지역·접수 상태 규칙을 재사용하며 판정을 호출하지 않는다. 지역 생략은 전국이고 A21·A22는 후속이다.

## 공고 일정(A21)

`HomeScheduleApi`·`HomeScheduleController` → `NoticeScheduleService`. 기간(31일 미만)과 지역으로 공고 일정을 날짜별로 내린다. 회원이 신청 중인 공고는 모든 일정, 그 밖의 공고는 지역이 맞고 취소·마감이 아닐 때 접수 일정만 낸다. `includeOverlapping=true`면 범위와 겹치는 기간의 시작·끝 점을 범위 밖이어도 낸다(일정 탭, -324). 신청 중인 공고 ID는 이 모듈의 계약 `ActiveApplicationNoticeQueryRepository`로 받고 housingapplication이 구현한다.

## 신청 기록용 공고 검색(B8 -406)의 검색 SQL

B8 기능(`ApplicationNoticeSearchService`와 HTTP 계약)은 housingapplication에 있다(ADR 0017). 이 모듈에는 검색 계약과 SQL만 있다.

| 위치 | 책임 |
| --- | --- |
| `search/application/ApplicationNoticeSearchQueryRepository`·`search/infrastructure/JdbcApplicationNoticeSearchQueryRepository` | 전용 검색 계약과 SQL. A11과 달리 마감·취소 공고도 기간 제한 없이 읽고, 공고일 최신순(모르면 맨 뒤, 같으면 내부 id 역순)으로 SQL에서 페이지를 자른다. 검색 대상은 모든 공고 버전 제목·공급기관 코드와 정식 이름(LH·SH·GH 고정 대응)·현재 버전 지역명 |
| `application/NoticePageAssembler.summarizeRegions` | A11 카드와 B8이 같이 쓰는 지역 요약 |

notice SQL은 신청 기록 테이블을 읽지 않는다.

## 공고 수집 배치 호출(-390)

공고 수집은 ai-worker가 한다. backend는 정한 시각에 요청만 보낸다.

| 코드 | 내용 |
| --- | --- |
| `batch/application/NoticeBatchScheduler` | 매일 정한 시각에 `DAILY:YYYY-MM-DD`(서울 날짜)로 요청하고 결과를 로그로 남긴다 |
| `batch/infrastructure/client/NoticeBatchClient` | `POST /internal/batches`. 202 접수, 200 이미 있음, 409 다른 배치 진행 중. 503·연결 실패·시간 초과만 다시 보낸다 |
| `batch/infrastructure/config/NoticeBatchSchedulerConfig`·`NoticeBatchProperties` | `oinkoink.notice-batch.*`. `enabled`가 `true`일 때만 등록한다(기본 꺼짐) |
