# S15P31A303-353 — 지역 스키마·공고 지역 연결·목록·검색·필터 API와 홈 지역 필터

## 티켓·완료 기준

- 티켓: [S15P31A303-353](https://ssafy.atlassian.net/browse/S15P31A303-353)
- 브랜치: `feat/S15P31A303-353-notice-region-search`
- 기준: 2026-11-02에 확인한 `origin/develop`의 `ecd91ce`에서 분리.
- 크기: 큼. 지역 저장 계약·마이그레이션·목록 조회·판정 연동과 후속 티켓의 공통 계약이 포함된다.
- 주 담당: backend. 새 수집분의 지역 연결을 유지하는 AI 저장 코드도 영향을 받는 제안이다.
- 상태: 2026-11-02 사용자 구현 승인. 다건 판정 요약의 경로 식별 상태 추가도 별도로 승인받았다.
- 완료 기준:
  - [ ] 시·도/시·군·구 지역 목록과 초기 데이터, 지역 식별·계층·선택값 계약을 제공한다.
  - [ ] 여러 지역에 걸친 공고를 연결하고 기존 데이터와 새 수집분 모두 지역 조회에 반영한다.
  - [ ] 전국·선택 없음·시·도 전체·지역 미확인을 구별하는 필터를 목록과 홈에서 재사용한다.
  - [ ] 현재 버전당 카드 하나, 모집 상태·노출 범위·정렬·20개 페이지네이션·카드 정보를 제공한다.
  - [ ] 목록 집계는 N+1 없이 조회하며 다건 판정 결과와 실패 상태를 연결한다.
  - [ ] 기관·공급유형·지역·모집 상태·신청자 유형·판정 결과 필터, 검색, 필터 선택지 API를 제공한다.
  - [ ] Swagger·공통 응답·JSpecify 규칙을 적용하고 수용 기준과 관통 검증 결과를 기록한다.

## 왜 필요한가

현재 공고에는 지역 연결이 없고 `recruitment_unit.payload_json`의 `sido`·`sigungu`·`gu`,
`houses_json`의 주소 등에 지역 정보가 나뉘어 있다. FE는 임시 지역 목록과 공고 목 데이터를 사용한다.
공통 지역과 공고의 관계를 먼저 정해야 목록 필터·지역 요약·지역명 검색과 홈 지역 필터가 같은 의미로 동작한다.

작업 순서는 사용자 요청에 따라 **353 → 351**이다. 회원 관심 지역 테이블·저장·조회 API와
저장값의 홈 연결은 351에 남긴다. 이 티켓에서는 지역 선택값을 직접 입력해 홈 필터를 검증할 수 있어야 한다.

확인된 기반과 제약:

- `notice.current_notice_version_id`, `notice_version.rule_revision`이 현재 표시할 버전·활성 차수를 가리킨다.
  현재 판본의 추출 실패나 분석 중 상태 때문에 공고 자체가 목록에서 사라지지 않아야 한다.
- -280의 `NoticeJudgmentService.findNoticeJudgmentSummaries(userId, noticeVersionIds)`는 존재한다.
  외부 판정 계약과 기존 상세 API를 보존하고 이 application 계약으로 호출한다.
- -297 공급유형 매핑은 머지되어 있다. 상품·표시 유형과 판정 개방 여부를 재사용한다.
- -299는 「ai 스키마 조회 계층과 공고 상세·임대조건 표 API」를 담당하는 별도 작업이며,
  사용자 확인에 따라 353의 선행 조건으로 두지 않는다. 353의 목록 집계 조회는 이 티켓의 원래 범위로 구현한다.
- 홈 API(-247)도 현재 develop에 없다. 홈 전체 응답을 새로 만드는 대신 지역 필터의 공개 application 계약을 제공한다.
- 공고 원본 데이터는 backend가 읽기만 한다. 지역 연결을 유지하려고 조회 API에서 원본이나 파생 데이터를 갱신하지 않는다.

## 설계 제안

### 1. 지역 계약과 저장

- `housing.region`에 안정적인 식별 키, 정식 지역명·표시명, 상위 지역을 저장한다.
  시·도와 시·군·구를 구별하며 이름이 같은 구도 상위 지역을 포함해 식별한다.
- 초기 데이터는 공식 지역 자료를 확인해 출처·기준일과 함께 넣는다. 서울·경기만 있는 FE 목 데이터를
  전국 지역 목록으로 간주하지 않는다. 시와 일반구가 함께 있는 지역의 선택 단위도 문서화한다.
- 내부 지역 선택 계약은 시·도 식별 키와 선택적 시·군·구 식별 키를 사용한다.
  시·군·구 없음은 해당 시·도 전체이며, 전국·선택 없음은 필터 없음으로 정규화한다.
  FE의 현재 `{province, district}` 이름 기반 값과 식별 키 사이의 대응을 API 명세에 남긴다.
- 모집단위와 지역을 잇는 `housing.recruitment_unit_region`을 제안한다.
  원본 모집단위의 버전·차수를 보존하고 여러 주택 주소가 서로 다른 지역이면 여러 행을 연결한다.
  공고 단위 지역 집계는 현재 버전·활성 차수의 연결을 중복 제거한다.
- 전국과 미확인을 빈 연결만으로 동일하게 해석하지 않는다. 명시적 지역 범위 상태를 둔다.
  구조화한 `sido`·`sigungu`·`gu`를 우선하고, 주택 주소의 확인 가능한 지역명을 보조로 사용한다.
  물색형도 명시된 모집 지역을 먼저 사용하며, 주소가 없다는 이유만으로 전국으로 바꾸지 않는다.
- 기존 데이터 연결은 새 마이그레이션에서 채운다. 이후 AI 저장 트랜잭션에서 같은 DB 지역 해석·연결
  함수를 호출하는 안을 제안한다. 지역 해석 규칙의 Java/Python 중복과 읽기 API의 쓰기를 피한다.
  일치하지 않는 값은 미확인으로 남겨 원본 수집·분석을 방해하지 않는다.
- 새 테이블·함수에는 역할별 최소 권한을 함께 정의하고 `DbRolePermissionTest`에 분류를 추가한다.
  이미 머지된 Flyway 파일과 추출 JSON은 수정하지 않는다.

### 2. 목록 조회와 필터

- `GET /api/notices`와 `GET /api/notices/filter-options`를 제안한다. 실제 파라미터·응답은
  `docs/api/notice-list-api.md`에 정리하고 `<대상>Api`·`<대상>Examples`와 일치시킨다.
- `notice/infrastructure`의 전용 조회 DTO·SQL과 `notice/application` 서비스로 구성한다.
  -299의 상세·임대조건·근거 전체 조회를 가져오거나 `JudgmentTargetReader`를 확대하지 않는다.
- 일정은 KST 시계로 계산한다. 순위별 접수는 최초 시작~최종 종료를 기준으로 하고 현재 접수 순위 문구를
  별도로 만든다. 수시·추후 공지·일정 미확인을 확정 일시와 구별한다.
- 접수 중 마감 임박순 → 접수 예정 시작 임박순 → 마감 최신순 → 일정 미확인 순으로 정렬한다.
  최초 공고일과 고유 ID를 보조 키로 써 페이지 경계를 안정화한다.
- 마감은 기본 제외하고 포함 요청일 때 마감 후 30일까지 노출한다. 현재 버전당 카드 하나를 반환하며
  정정 제목의 접두사·정정 배지·취소 배지·지역 요약·모집 구분·금액 기준일을 티켓대로 처리한다.
- 필터는 축 안 OR, 축 사이 AND다. 공급유형은 -297의 실제 매핑 코드를 사용하고 미매핑은
  공급유형 필터 적용 시 제외한다. 지역 미확인 건수와 공고가 있는 유형 선택지를 제공한다.
- 검색은 모든 버전 제목·현재 모집 지역·단지명·주택 주소를 대상으로 한다.
  `EXISTS`와 공고 단위 집계 등으로 원공고·정정 제목 모두 같은 카드 한 건으로 찾는다.
- 모집단위·신청자 유형 등 다중 관계를 바로 조인해 개수·금액이 부풀지 않도록 별도 집계한다.
  조회 수는 카드 수에 비례하지 않도록 고정된 집계·일괄 조회로 구성한다.
- 결과 필터가 있으면 판정 대상 전체 후보에 결과 조건을 적용한 뒤 페이지를 만든다.
  20개를 먼저 자른 후 결과 필터를 적용해 누락·잘못된 총건수가 발생하지 않게 한다.
  다건 판정의 후보 규모·호출 비용과 부분 실패 때 페이지/총건수의 의미를 API 명세에 명시한다.
- 판정 호출 전체 실패는 HTTP 200·`success=true`를 유지하고 data에 실패 상태·결과 필터 비활성 정보를
  반환한다. 일부 실패는 해당 카드의 배지만 비운다. NOT_READY는 UPDATING, 프로필 없음은
  NOT_EVALUATED로 처리하고 미지원과 판정 실패를 지원 불가 결과로 바꾸지 않는다.
- 신청자 유형·지역 필터 컨텍스트를 상세 화면에 전달할 수 있게 응답 계약에 포함한다.
- 사용자 추가 승인: Python `TrackSummary.id_status`와 Java `TrackSummary.idStatus`를 선택 칸으로 추가한다.
  상세에서 이미 사용하는 MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK를 그대로 쓰며 UNKNOWN을 새로 만들지 않는다.
  카드의 유형 칩은 `matchesUser`(true/false/미확인)와 필터 선택 여부 `selected`를 구별한다.
- 신규 목록의 사용자 식별 방식은 기존 임시 `X-User-Id`와 JWT의 차이를 명시해 확인받는다.
  기존 판정 API의 인증 계약을 함께 교체하지 않는다.

## 할 일 — 파일 단위

아래 새 Java 클래스의 세부 이름은 책임을 드러내도록 구현 시 확정하며 새 내부 패키지마다 `package-info.java`를 둔다.

| 경로 | 변경과 목적 |
| --- | --- |
| `backend/src/main/resources/db/migration/V<작성시각>__create_regions_and_notice_region_links.sql` | 지역 목록·초기 데이터·연결·기존 데이터 채우기·권한. 파일 시각은 실제 작성 시 KST로 정한다. |
| `backend/src/main/java/com/oinkoink/domain/notice/domain/` | 지역 선택·모집 상태·날짜 계산 등 업무 규칙 |
| `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/` | 읽기 전용 목록 집계·조건 검색·지역 조회·선택지 조회 |
| `backend/src/main/java/com/oinkoink/domain/notice/application/` 및 결과 DTO | 목록 조립·다건 판정 연결·지역 필터 공개 계약 |
| `backend/src/main/java/com/oinkoink/domain/notice/presentation/` | 목록·선택지 Api/Controller/Examples·입력 검증·업무 오류 변환 |
| `ai/src/oinkoink_ai/store/notice_store.py` | 모집단위 저장 후 같은 트랜잭션에서 지역 연결 함수 호출. 제안 범위 승인 후 수정 |
| `ai/src/oinkoink_ai/judgment/contract.py`, `engine.py`, Java `judgment/infrastructure/client/dto/TrackSummary.java` | 승인받은 다건 식별 상태 추가. 기존 필드·이전 응답 수용 유지 |
| `backend/src/test/java/com/oinkoink/domain/notice/` | 지역·일정·서비스·HTTP·집계 SQL 회귀 테스트 |
| `backend/src/test/resources/notice/` | 다지역·정정·접수일·미확인·다건 판정 테스트 픽스처 |
| `backend/src/test/java/com/oinkoink/support/FlywayMigrationTest.java`, `DbRolePermissionTest.java` | 새 마이그레이션과 역할별 권한 검증 |
| `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java` | 신규 API 스키마·예시 검증 |
| `ai/tests/store/test_notice_store_db.py` | 신규 적재·재시도·여러 지역·새 차수의 지역 연결 검증 |
| `docs/api/notice-list-api.md` | 351·247·FE가 재사용할 지역/목록 입력·응답·실패·페이지 계약 |
| `backend/docs/adr/NNNN-region-reference-and-link-storage.md`, `backend/docs/adr/README.md` | 지역 저장·연결 갱신 방식의 결정과 비용. 미확정 상태는 Proposed |
| `backend/src/main/java/com/oinkoink/domain/README.md`, `notice/README.md`, DB migration README, AI store README | 실제 책임·조회 계약·쓰기 위치·지역 초기 데이터 관리 규칙 |
| `docs/result/backend/S15P31A303-353-notice-region-search.md` | 구현 구조·코드·실행한 검증·미충족 기준·전달 상태 |

## 검증 — 단계 → 확인 방법

- 변경 전 기준 → 최신 develop 반영과 작업 트리 확인. 구현 후 원격이 바뀌면 저장소 절차대로 반영한다.
- 지역 마이그레이션 → Testcontainers PostgreSQL에 전체 Flyway 적용, FK·중복·역할별 권한과 기존 데이터 채우기 확인.
- 지역 계약 → 전국·빈 선택·시·도 전체·같은 이름의 구·여러 시·군·구·부분 미확인·주소 없는 물색형을 검증한다.
- 현재 버전 → 원공고와 정정의 제목으로 검색해도 카드 한 장, 현재 차수의 지역·일정만 반영한다.
- 모집 상태 → KST 경계·순위별 접수·수시·일정 없음·마감 30일 경계·동률 정렬을 고정 Clock으로 검증한다.
- 필터 → 6축 OR/AND, 두 지역, 신혼·신생아Ⅰ 매입/전세 구분, 미매핑 제외·미확인 건수·빈 선택지를 검증한다.
- 판정 → 정상·미평가·미지원·분석 중·전체 실패·부분 실패와 결과 필터 적용 후 페이지/총건수를 검증한다.
- N+1 → 같은 조회 조건에서 1건·20건·여러 페이지 픽스처의 DB 조회 수가 카드 수에 비례하지 않는지 확인한다.
- HTTP/OpenAPI → 정상·빈 목록·잘못된 입력·판정 장애 응답과 ApiResponse·필수 파라미터·예시·null 계약을 검증한다.
- BE 전체 검사 → `backend`에서 `.\gradlew.bat build` 1회. main 컴파일의 NullAway, Checkstyle, 테스트를 포함한다.
  Docker Desktop 실행과 Java toolchain 요건을 따른다. 실행 불가는 성공으로 기록하지 않는다.
- AI 변경 검사 → `ai`에서 CI에 정의된 `uv run ruff check .`, `uv run ruff format --check .`,
  `uv run python -m compileall -q src`, `uv run pytest`를 실행한다. DB 테스트는 일회용 로컬 DB의
  `TEST_DATABASE_URL`을 제공해 실제 실행하고 건너뛴 DB 검사를 통과로 기록하지 않는다.
- 실데이터 관통 → 저장소 추출 샘플을 일회용 로컬 DB에 적재해 목록·선택지·검색·지역 요약·판정 응답을 확인한다.
  01 화면 실데이터 표시까지 확인 가능한 FE 연동 환경이 없으면 해당 완료 기준을 미충족으로 기록한다.
- U3 6.2·6.3 / U4 테스트 10 → Google Drive 공유 `Notion 동기화`의 통합 기획안 NTC-01·02·03에
  수록된 수용 기준을 대조한다. 통합 문서보다 최근인 Jira의 다건 조회 실패 계약은 Jira를 따른다.

## 하지 않을 것

- -351의 회원 관심 지역 테이블·저장·조회 API와 저장값의 홈 연결.
- -247 홈 전체 API, -299 상세·임대조건·근거 전체 조회, FE 화면 재구현.
- Python 판정 엔진·LLM 추출 계약·공급유형 재분류·판정 개방 여부 변경.
- 기존 Flyway 파일 수정, 읽기 API의 암묵적 데이터 갱신, 운영 DB 직접 데이터 변경·배포.
- 사용자 허락 전 커밋·push·MR, AI의 머지, 기존 Jira 의존 링크 수정.

## 열린 질문

없음. 사용자 구현 승인에 따라 지역 연결은 DB 함수와 AI 적재 호출로 유지하고,
목록은 선택적인 `X-User-Id`를 사용한다. 기존 JWT·상세 API는 바꾸지 않는다.
추가로 다건 요약의 식별 상태 필드 확장도 명시적으로 승인받았다.

2026-11-02 확인: Google Drive의 공유 `Notion 동기화` 폴더에서 통합 기획안 NTC-01·02·03을 확인했다.
U3 6.2·6.3과 U4 테스트 10의 수용 기준이 통합 원본에 포함되어 있다.
최근 Jira -353/-249의 목록 판정 실패 정책이 통합 문서의 이전 결과 표시 문구보다 우선한다.
