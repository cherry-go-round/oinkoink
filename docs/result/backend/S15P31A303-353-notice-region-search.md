# S15P31A303-353 — 지역 스키마·공고 목록·검색·필터 API

## 1. 머리말

- 티켓: [S15P31A303-353](https://ssafy.atlassian.net/browse/S15P31A303-353)
- 브랜치: `feat/S15P31A303-353-notice-region-search`
- 계획서: [계획](../../plan/backend/S15P31A303-353-notice-region-search.md)
- API 계약: [공고 목록·지역 계약](../../api/notice-list-api.md)
- 한 줄 요약: 공통 지역 사전·모집단위 다지역 연결과 목록·검색·6축 필터 API를 구현했다.
  다건 판정의 유형 식별 상태를 추가해 사용자 해당 칩과 필터 선택 칩을 구별한다.

## 2. 구조

| 위치 | 추가·변경 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611021250__create_regions_and_notice_region_links.sql` | 지역 사전 284행, 모집단위 연결, 기존 데이터 채우기, 적재 함수·역할별 권한 |
| `backend/.../notice/domain` | 지역 선택·포함 관계, KST 모집 상태·순위별 접수 기간 |
| `backend/.../notice/infrastructure` | 다중 관계를 별도로 집계하는 목록 SQL, 검색·지역·선택지 조회 투영 |
| `backend/.../notice/application` | 필터·정렬·20건 페이지, 대표 판정·칩 조립, 홈용 지역 필터 계약 |
| `backend/.../notice/presentation` | GET `/api/notices`, `/api/notices/filter-options`, Swagger·검증·공통 응답 |
| `ai/.../store/notice_store.py` | 저장 트랜잭션 안에서 새 모집단위 지역 연결 |
| Python·Java `TrackSummary` | 선택적인 `id_status`/`idStatus`를 추가해 상세와 같은 네 식별 상태 전달 |
| BE notice 테스트·기존 DTO/OpenAPI/권한 테스트, AI 적재·엔진·예시 | 회귀 검증 및 기존 계약 호환성 |
| ADR 0006·모듈 README·API 문서 | 지역 기준과 소유권, 351·247 재사용 계약, 배포 순서 |

## 3. 코드

### 지역과 적재

- 공식 법정동 전체 자료에서 현존 시·도/시·군·구를 고정하고 앞 5자리를 키로 쓴다.
  이름이 같은 구는 합치지 않는다. 시 전체·일반구 관계와 세종 코드 36110을 보존한다.
- 주소가 있으면 더 구체적인 주소로 연결하고, 없으면 구조화한 시·도/시·군·구 또는 물색형에 명시된 시·도 열거를 쓴다.
  한 공고의 서로 다른 지역을 모두 포함한다. 전국과 미확인은 별도 상태이며 미확인을 전국으로 추정하지 않는다.
- 전남·광주는 현행 상위 지역 `12000`을 사용한다. 옛 시·군·구 정식명·약칭은 별도 별칭으로 같은 현행 코드에 연결한다.
  사용자 수정 승인에 따라 붙어 있던 별칭 27행을 분리했다. 옛 광역명만 있는 자료는 범위를 확대하지 않고 미확인으로 유지한다.
- 마이그레이션은 기존 자료를 채우며, 새 적재는 DB 함수를 호출한다. backend의 목록 조회는 쓰기를 수행하지 않는다.
  추출 JSON은 그대로 되읽을 수 있다. 지역 사전은 backend·ai_worker SELECT, 연결은 ai_worker만 INSERT한다.

### 목록·판정

- 현재 버전·활성 차수의 지역·일정·유형·임대조건을 집계한다. 아직 분석하지 못했거나 현재 판본 연결이 없는 공고도 남긴다.
- 서로 다른 다중 관계를 직접 곱하지 않고 각각 집계한다. 카드 1건·20건에서 목록 집계 SQL은 각각 한 번이다.
- 모든 버전 제목으로 검색하지만 현재 카드 한 장을 반환한다. 정정 제목의 접두어만 제거하고 보조 정렬에는 최초 버전 공고일을 쓴다.
- 수시·순위별 기간·KST 시각과 마감 후 30일을 적용한다. 일시가 없으면 미확인이며 종료일을 새로 만들지 않는다.
- 6축 OR/AND와 부분 문자열 검색을 제공한다. 매입·전세는 -297 상품/표시 유형 키로 구별하고 미매핑은 유형 필터에서 제외한다.
- 대표 결과 필터는 후보 전체를 판정한 뒤 페이지를 만든다. 요청 장애 시 결과 필터를 끄고 목록을 유지한다.
  다른 공고의 정상 배지는 보존하고 실패한 공고 배지만 비운다. HTTP 200·success=true를 유지한다.
- 금액은 원 단위 최저/최고·값 상태·원문 메모와 공고일 기준을 내린다. 물색형 최대 지원 한도는 KRW 기준표의
  표시용 최대값을 집계하며 개인별 자격·한도를 Java에서 판정하지 않는다.
- 추가 승인 범위: 상세의 기존 MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK를 다건 요약에 전달한다.
  유형별 하나라도 MATCH면 `matchesUser=true`, 전부 NO_MATCH면 false, 정보 부족·구버전이면 null이다.
  `selected`는 요청한 필터 여부여서 사용자 해당 여부와 별개다.
- `NoticeListResponse`의 긴 record 선언은 필드를 한 줄씩 배치하고 각 응답 타입의 책임과
  필터 선택·사용자 해당 여부·금액 누락의 의미를 Javadoc으로 명시했다. 필드·타입·순서와 JSON 계약은 유지했다.
- `findNotices`는 후보 조회 → 지역 필터 → 판정 → 결과 필터 → 페이지·응답 순서로 읽히도록 정리했다.
  판정 요약·가용 상태·안내 문구는 내부 `ListJudgments`로 묶고, 프로필 없음·요청 실패 처리는 명시적인 분기로 분리했다.
  결과 필터가 있을 때 전체 후보를 판정하고 없을 때 현재 페이지만 판정하는 기존 동작은 유지했다.

### 출처와 범위

- Google Drive 공유 `Notion 동기화` 폴더의 [통합 기획안 NTC](https://docs.google.com/document/d/1hzZ8Mlm0jgNQXGZhIRVatsbetDxXIsFbx7oJAW6mmfQ/edit)에서
  U3 6.2·6.3과 U4 테스트 10에 대응하는 수용 기준을 확인했다. 최신 353/-249의 목록 실패 정책을 우선했다.
- -299를 선행으로 두지 않았으며, 상세·임대조건 전체 API를 이 티켓으로 가져오지 않았다.
- -351의 회원 관심 지역 저장과 홈 연결, -247의 홈 전체 응답은 구현하지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` | 성공. 177개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| 응답 DTO 가독성 정리 후 `.\gradlew.bat compileJava checkstyleMain` | 성공. 컴파일·NullAway·Checkstyle 통과. 선언 배치·Javadoc만 변경하여 동작 테스트는 재실행하지 않음 |
| 목록 처리 흐름 정리 후 `.\gradlew.bat test --tests com.oinkoink.domain.notice.application.NoticeListServiceTest checkstyleMain checkstyleTest` | 성공. 결과 필터·페이지 순서, 판정 장애, 프로필 없음, 유형 강조 등 기존 서비스 회귀 테스트 및 컴파일·NullAway·Checkstyle 통과 |
| 로컬 커밋 직전 `.\gradlew.bat build` | 성공. 가독성 수정이 포함된 최종 코드에서 177개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| 전남·광주 별칭 수정 후 amend 직전 `.\gradlew.bat build` | 성공. 197개 테스트 통과, 실패·건너뜀 0. 새·옛 주소 18건, 옛 광역 범위 비확대, 실제 지역 연결·통합 지역 필터 회귀 검증을 추가. Checkstyle·NullAway 통과 |
| `ai`에서 저장소 지정 uv 0.13.5로 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src` | 성공. 153개 Python 파일 형식 일치 |
| 같은 환경에서 `uv run pytest` | 752개 통과. TEST_DATABASE_URL을 제공해 DB 테스트도 실행 |
| 최종 전국 범위 가드 후 `uv run pytest tests/store/test_notice_regions_db.py -q` | 2개 통과. 새 마이그레이션의 AI 적재·되읽기 확인 |
| 로컬 PostgreSQL 18.6 + Flyway + backend + 샘플 Python 판정 API, 추출 샘플 3건 적재 | 실데이터 HTTP 검증 수행. 세부 내용 아래 |
| `git diff --check` | 추적 파일 검사 통과. 새 문서·코드도 내용과 링크를 별도 확인 |

실데이터 관통 검증은 운영 DB가 아닌 `codex-notice353-test` 컨테이너의 별도 DB에서 수행했다.

- 제주 청년매입·행복주택·청년 전세임대 샘플 3건을 기존 저장 API로 적재했다.
- 2026-11-02 기준 `includeClosed=true` 목록은 2건이었다. 행복주택 샘플은 마감 30일을 넘어 제외된다.
- 제주 검색·제주 시·도 필터는 각각 1건이었다. 지역 선택지는 284개, 공급유형 선택지는 HAPPY·PURCHASE·JEONSE_LEASE였다.
- `X-User-Id=minsu&results=ELIGIBLE`은 제주 공고 한 건, `judgmentStatus=JUDGED`, `tracksSummary[].idStatus=MATCH`,
  청년 칩 `matchesUser=true`를 반환했다. 전세임대 최대 지원 한도는 200,000,000원으로 조회됐다.
- Python 판정 서버를 종료해도 목록 HTTP 200·2건 유지, 결과 필터 비활성, 재시도 안내, 실패 배지 제거를 확인했다.
  이후 미지원 공고를 정상 판정 분모에 넣지 않도록 장애 집계를 보완하고 회귀 테스트를 추가했다.
- 수시 모집 제목의 표시와 실제 종료일이 없는 일정의 처리를 추가 보완하고 회귀 테스트를 추가했다.

실패·환경 보완 기록:

- 첫 마이그레이션 검증에서 세종의 상위 코드 가정이 잘못되어 FK가 실패했다. 실제 코드·계층으로 수정했다.
  새 시·도의 표시명 누락이 빈 주소를 지역으로 연결하는 문제도 검사로 발견해 별칭과 nonblank 제약을 보완했다.
- 초기 Checkstyle의 긴 줄·import 순서는 수정했다. 일부 테스트가 통과해도 전체 build 성공으로 기록하지 않았다.
- 호스트 uv는 0.12.7이라 저장소 요구 0.13.5와 달랐다. 전역 uv를 바꾸지 않고 `uv tool run --from uv==0.13.5 uv ...`로 실행했다.
- localhost 이름 해석 대기 때문에 AI 테스트가 정체되어 테스트 환경의 POSTGRES_HOST와 TEST_DATABASE_URL만 127.0.0.1로 지정했다.
- 첫 로컬 bootRun은 임시 JWT 값을 Base64로 넣지 않아 실패했고, 기존 설정 계약대로 인코딩한 뒤 실행했다.

최신 기준 브랜치 반영 여부:

- 시작 시 `ecd91ce`를 반영했다. 최종 `git fetch origin`에서 원격 develop에 6커밋이 추가되어 `1cda0e6`가 된 것을 확인했다.
- 원격 변경에는 이 작업도 수정한 `ai/.../judgment/contract.py`, `ai/tests/judgment/test_engine.py`가 포함된다.
  미커밋 상태라 임시 커밋·stash로 rebase하지 않았다. 사용자 커밋 승인 후 최신 develop을 반영하고 영향을 받는 검사를 다시 실행해야 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: **01 FE 화면에서 실데이터 표시 확인**. 현재 화면이 목 데이터를 사용하며 이번 승인 범위는
  backend와 AI 연결이다. BE API의 실데이터 응답은 위 관통 검증으로 확인했고 FE 연결 후 화면 확인이 필요하다.
- 미완료 전달 작업: 최신 develop rebase와 영향 검사, 별도 승인 후 push·MR. 실제 머지 확인 전 Jira는 진행 중으로 유지한다.
- 후보 전체를 읽는 현재 목록 조회와 결과 필터의 판정 요청량은 대량 데이터 부하 검증을 하지 않았다.
- 주소·지역 범위를 확실히 읽지 못한 자료는 미확인으로 남는다. 포괄적인 물색형 문구를 전국으로 추정하지 않는다.
- 배포는 backend 마이그레이션 후 새 AI 적재 코드 순서다. DB 변경에 대한 담당자 머지 승인이 필요하다.
- 전달 범위: 사용자 승인에 따라 현재 코드를 아래 두 로컬 커밋으로 기록한다. push·MR은 별도 진행한다.
  이번 작업의 로컬 backend·Python API를 종료했고, 일회용 DB 컨테이너와 볼륨도 정리했다.

## 승인된 커밋 구분

### 1. `feat: [S15P31A303-353] 공통 지역 사전과 공고 지역 적재 연결`

각각 개별 경로로 add할 파일:

- `backend/src/main/resources/db/migration/V202611021250__create_regions_and_notice_region_links.sql`
- `backend/src/main/resources/db/migration/README.md`
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`
- `ai/src/oinkoink_ai/store/notice_store.py`
- `ai/src/oinkoink_ai/store/README.md`
- `ai/tests/store/test_notice_regions_db.py`

### 2. `feat: [S15P31A303-353] 공고 목록 검색 필터와 유형 식별 API 구현`

각각 개별 경로로 add할 파일(삭제하는 .gitkeep도 개별 지정):

- `ai/src/oinkoink_ai/judgment/contract.py`
- `ai/src/oinkoink_ai/judgment/engine.py`
- `ai/tests/judgment/test_engine.py`
- `ai/tests/fixtures/judgment_api/04-list-batch.expected.json`
- `backend/src/main/java/com/oinkoink/domain/judgment/infrastructure/client/dto/TrackSummary.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`
- `backend/src/test/java/com/oinkoink/domain/judgment/infrastructure/client/dto/JudgmentDtoTest.java`
- `backend/src/test/resources/judgment/api/04-list-batch.expected.json`
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`
- `backend/src/main/java/com/oinkoink/domain/notice/application/.gitkeep`
- `backend/src/main/java/com/oinkoink/domain/notice/application/InvalidNoticeFilterException.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeFilterOptions.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeSearchQuery.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/.gitkeep`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptPeriod.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptStatus.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/RecruitmentStatus.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/RegionSelection.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/.gitkeep`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeCandidate.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeListReader.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/.gitkeep`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListExamples.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeSearchRequest.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/README.md`
- `backend/src/test/java/com/oinkoink/domain/notice/domain/ReceiptStatusTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/domain/RegionSelectionTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/presentation/NoticeListControllerTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `backend/docs/adr/0006-region-reference-and-link-storage.md`
- `backend/docs/adr/README.md`
- `docs/api/notice-list-api.md`
- `docs/README.md`
- `docs/plan/backend/S15P31A303-353-notice-region-search.md`
- `docs/result/backend/S15P31A303-353-notice-region-search.md`
