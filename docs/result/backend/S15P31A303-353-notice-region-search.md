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
| `NoticeCandidate`·Reader·서비스·기존 테스트 | 22개 조회 값을 다섯 의미 단위로 조립·사용하도록 내부 투영 정리 |
| Java 가독성 문서·backend AGENTS·문서 색인 | 실제 변경 전후 사례, Javadoc·묶음·검토 기준과 필수 참조 연결 |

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

### NoticeCandidate 가독성 사례와 규칙

- 사용자 추가 승인에 따라 22개 값을 `SupplyClassification`(4), `Publication`(4), `RegionCoverage`(3),
  `Recruitment`(5), `Analysis`(2)로 묶었다. 식별자·제목·기관 4개와 다섯 묶음으로 최상위 인자는 9개다.
  이 조회 투영에만 필요한 중첩 record로 같은 파일에 두었다.
- Reader는 의미별 지역 변수로 컬럼을 조립하고 서비스는 필요한 묶음에 접근한다. 예를 들어 지역 필터는
  `RegionCoverage`의 확인된 지역·전국 여부를 함께 읽는다. 평탄한 접근자를 다시 위임 구현하지 않았다.
- 날짜·부분 지역 미확인·판정 개방 여부·현재 분석 상태의 차이를 각 record의 Javadoc으로 설명했다.
  기존 메서드의 결과 필터와 페이지 순서 설명도 Javadoc으로 옮겼다.
- [Java 코드 가독성](../../conventions/backend/readability.md)에 실제 선언·생성·사용부 예시와 선택 이유를 남겼다.
  backend AGENTS에서 코드 변경 전 필수 참조와 변경 후 가독성 검토를 연결했고 문서 색인에도 추가했다.
- 가독성 검토: 기존에는 한 생성자에서 날짜·문자열·boolean 22개를 대조해야 했다. 이제 각 묶음은 2~5개 값으로
  대응 범위가 작아졌고, 서비스에서 해당 값이 공급유형·게시 상태·지역·모집·분석 중 어디에 속하는지 드러난다.
- 비용·한계: 타입 다섯 개와 접근 단계가 늘었다. 묶음 내부의 같은 타입 값까지 뒤바뀔 수 없게 만든 것은 아니므로,
  SQL 별칭·타입·필드 순서와 API 조립의 대조는 계속 필요하다. 기존 `Amounts`·`Region` 타입의 계층 배치는 바꾸지 않았다.

### IntelliJ 코드 경고 정리

- 사용자 요청에 따라 이번 티켓의 Java 코드와 연결 테스트를 대상으로 IntelliJ IDEA 2026.2.4 MCP의
  실제 진단을 조회했다. 초기 배치에서 코드 진단 17건과 SQL·HTTP 헤더 환경 진단을 확인했다.
  사용자가 「우선 코드 경고만 수정」을 선택해 IDE의 SQL 데이터 소스·스키마 설정은 변경하지 않았다.
- 선택지의 출력 순서를 위한 List는 유지하고, 입력값의 포함 여부를 검증하는 Set을 따로 사용했다.
  중복 지역 조건과 정규식의 불필요한 이스케이프를 제거하고 null 필터는 메서드 참조로 표현했다.
- SQL은 고정된 문자열 절만 분기로 조립하고 값은 모두 기존 named parameter로 바인딩한다.
  컬럼명·파라미터명을 문자열 인자로 받아 조립하던 범용 helper를 제거해 실제 SQL 구조를 호출부에서 확인할 수 있다.
  IDE의 안전하지 않은 SQL 문자열 경고는 suppression 없이 해소했다.
- RowMapper·Proxy의 쓰지 않는 람다 인자는 Java 25의 이름 없는 인자 `_`로 표현했다.
  판정이 nullable인 테스트는 AssertJ에서 존재 여부를 확인한 뒤 값을 검증한다.
- 후속 247·351용 홈 필터 계약은 유지하고 기존 DB 통합 테스트에서 실제 호출했다.
  통합 지역 선택의 일치·다른 지역의 제외를 검증하며, 현재 운영 호출부가 없는 계약이라는 범위는 유지한다.
  검색어 `%`·`_`·`' OR 1=1 --`의 리터럴 처리를 파라미터화한 기존 테스트로 검증했다.
- 가독성 검토: 순서가 필요한 선택지와 집합 검증을 구분했고, SQL 절과 바인딩 이름을 같은 분기에서 읽을 수 있게 했다.
  같은 종류의 분기가 일부 반복되지만 SQL의 동적 이름 조립·별도 helper 추적은 줄었다.
- 최종에는 배치 결과의 누락·시간 초과를 구별하기 위해 29개 파일을 `get_file_problems`로 각각 검사했다.
  코드 진단은 0건이며 29개 모두 응답했고 시간 초과는 없었다. **전체 IDE 진단이 0건이라는 뜻은 아니다.**
  SQL 데이터 소스·스키마 해석 진단 247건, 개발용 `X-User-Id`의 알 수 없는 HTTP 헤더 안내 2건은 남아 있다.
  검사 연결·보고서는 Git에서 무시되는 `backend/build/idea-inspections-353/`에만 저장했다.

### 최신 A11~A13 정렬·JWT 연동

- 사용자 추가 승인에 따라 공개 입력·응답을 최신 명세에 맞췄다. 목록·선택지·건수는 모두 JWT 인증을 사용하고
  회원 ID에서 DB의 카카오 subject를 찾아 기존 프로필·다건 판정 로직을 호출한다. `X-User-Id`는 사용하지 않는다.
- A11은 `NoticePageResponse`로 `asOf`·`totalCount`·`regionUnknownCount`·`resultFilter`와 카드의
  `region`·`receipt`·`assessment`를 제공한다. `applicantTypes`는 문자열 배열이고 기존 강조 자료는
  `applicantTypeChips`에 보존했다. 내부 카드 자료와 공개 계약의 조립은 `NoticePageAssembler`로 구별했다.
- A12는 노출 범위 안에 공고가 있는 기관·표시 유형·신청자 유형을 고정 순서로 반환한다. 더 이상 사용하지 않는
  2단계 공급유형 선택지 조립을 제거하고 공통 지역 선택값은 `NoticeRegionOption`으로 보존했다.
- A13을 구현했고 결과 필터가 없는 건수 요청은 판정 API를 호출하지 않는다. 일부 요청 실패는 NO_RESULT로
  정상 결과 필터를 유지하고 전체 요청 실패만 결과 필터를 끈다.
- 날짜만 있는 일정은 원문 종료일·time=null을 제공하되 계산에는 다음 날 00:00 경계를 사용한다.
  여러 접수 행의 원문 라벨·신청 경로·시작/종료·상태를 보존한다. 취소는 CLOSED, 일정 미확인은 UPCOMING이다.
- 공급 호수는 모집 그룹 합을 우선하고 없으면 공유 물량 그룹 중복을 제외한 배정 호수를 센다.
  공개 차수가 없는 최신 분석 실패도 구별한다. 옛 광주·전남 필터는 해당 옛 시·군·구만 포함하고 통합 지역 전체로 확대하지 않는다.
- 가독성 검토: 서비스는 필터·판정·페이지 순서를 유지하고 공개 계약의 필드 변환은 별도 조립기로 모았다.
  비용은 내부 자료·공개 응답 타입의 대응을 함께 유지해야 한다는 점이다. 날짜 원문과 계산 경계를 함께 보존해
  응답으로 임의 시각이 새어 나가지 않도록 했다. 공급 호수 추가 후에도 NoticeCandidate 최상위 인자는 9개다.

## 4. 검증 결과

### NoticeListApi 선언 가독성 보완

- 사용자 지적에 따라 애너테이션 속성을 한 줄씩 배치하고 중첩 Content·ExampleObject의 들여쓰기와 닫는 괄호를
  단계에 맞췄다. 요청·회원 파라미터도 애너테이션과 타입·이름을 분리했다. HTTP·문서 값과 반환 타입은 유지했다.
- Swagger 애너테이션과 공통 응답 타입이 모두 ApiResponse여서 Java에서 같은 이름으로 import할 수 없다.
  공통 응답 타입을 import하고 Swagger 애너테이션은 전체 이름을 유지했다. 외부 이름 변경이나 새 감싸기 타입은 추가하지 않았다.
- 기존 지침의 선언·생성 인자 기준을 충분히 적용하지 못했고 문서 애너테이션의 중첩 배치 예시도 부족했다.
  가독성 문서에 HTTP 선언의 속성·파라미터 배치, 동명 import 처리와 실제 NoticeListApi 예시를 보완했다.
  줄 수는 늘었지만 속성·파라미터의 적용 범위를 같은 수준에서 읽을 수 있다.
- 동작 변화가 없는 선언·문서 수정으로 별도 구현 계획은 생략했다. 커밋·push는 후속 사용자 요청으로 승인받았다.
  기존 OpenAPI·목록 컨트롤러 테스트와 Checkstyle·컴파일 검사를 실행했다. 전체 backend·AI 검사는 반복하지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` | 성공. 177개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| 응답 DTO 가독성 정리 후 `.\gradlew.bat compileJava checkstyleMain` | 성공. 컴파일·NullAway·Checkstyle 통과. 선언 배치·Javadoc만 변경하여 동작 테스트는 재실행하지 않음 |
| 목록 처리 흐름 정리 후 `.\gradlew.bat test --tests com.oinkoink.domain.notice.application.NoticeListServiceTest checkstyleMain checkstyleTest` | 성공. 결과 필터·페이지 순서, 판정 장애, 프로필 없음, 유형 강조 등 기존 서비스 회귀 테스트 및 컴파일·NullAway·Checkstyle 통과 |
| 로컬 커밋 직전 `.\gradlew.bat build` | 성공. 가독성 수정이 포함된 최종 코드에서 177개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| 전남·광주 별칭 수정 후 amend 직전 `.\gradlew.bat build` | 성공. 197개 테스트 통과, 실패·건너뜀 0. 새·옛 주소 18건, 옛 광역 범위 비확대, 실제 지역 연결·통합 지역 필터 회귀 검증을 추가. Checkstyle·NullAway 통과 |
| NoticeCandidate 묶음 변경 후 `.\gradlew.bat build` | 성공. 기존 197개 테스트 통과, 실패·건너뜀 0. 컴파일·NullAway·Checkstyle 통과 |
| 변경 전후 투영·Reader·문서 사례 대조 | 22개 원래 값의 타입·null 허용 일치, 최상위 인자 9개. SQL SELECT와 ResultSet 읽기 32개 보존. 문서의 Java 예시 6개가 변경 전후 실제 코드와 일치 |
| IDE 경고 수정 후 `.\gradlew.bat build` | 성공. 199개 테스트 통과, 실패·건너뜀 0. 컴파일·NullAway·Checkstyle 통과 |
| IntelliJ MCP `get_file_problems(errorsOnly=false)` 개별 재검사 | 이번 티켓 Java 29개 파일 모두 응답, 시간 초과 0. 코드 진단 0. SQL·HTTP 헤더 환경 진단은 별도 기록 |
| IntelliJ MCP `build_project(filesToRebuild=수정한 Java 파일)` | `isSuccess=true`, `problems=[]`. IDE 프로젝트 설정에서도 컴파일 성공 |
| `ai`에서 저장소 지정 uv 0.13.5로 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src` | 성공. 153개 Python 파일 형식 일치 |
| 같은 환경에서 `uv run pytest` | 752개 통과. TEST_DATABASE_URL을 제공해 DB 테스트도 실행 |
| 최신 develop 반영 후 `.\gradlew.bat build` | 성공. 217개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| MR 직전 `b584f62` 반영 후 `.\gradlew.bat build` | 성공. 230개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| A11~A13·JWT 수정 및 최신 `93128e0` 반영 후 최종 `.\gradlew.bat build` | 성공. 242개 테스트 통과, 실패·건너뜀 0. Checkstyle·NullAway 통과 |
| 마지막 회원 ID 경로 회귀 보강 후 `test --tests com.oinkoink.domain.judgment.application.NoticeJudgmentRecordTest checkstyleTest` | 19개 통과. 실제 DB 회원 ID에서 프로필·다건 성공 판정까지 확인. 이후 OpenAPI 설명 수정도 최종 전체 build에 포함 |
| NoticeListApi 선언 정리 후 `test --tests com.oinkoink.global.config.OpenApiDocumentationTest --tests com.oinkoink.domain.notice.presentation.NoticeListControllerTest checkstyleMain` | 성공. 기존 8개 테스트 통과, 실패·건너뜀 0. 컴파일·NullAway·Checkstyle 통과 |
| 실제 SecurityFilterChain·JWT·DB를 쓰는 MockMvc 통합 검증 | FE 쿼리의 목록·건수 일치, 필수 응답 구조, 날짜만 있는 시각 null, 공급 호수, 분석 실패 구별, 세 경로 로그인 없이 401 통과. Python 네트워크·실제 FE 화면 관통 검증을 뜻하지 않음 |
| 같은 코드의 추가 AI 전체 검사(최신 -359 반영 전) | 781개 모두 통과(19.46초). DB 100건 단독 측정 2.12초·1.83초. 이전 3초 초과 원인은 미확정이며 상한·테스트를 완화하지 않음 |
| 최신 develop `93128e0` 반영 후 AI Ruff·형식·compileall·전체 pytest | 모두 통과. Python 154개 파일 형식 일치, DB를 포함한 801개 테스트 통과(13.88초), 실패·건너뜀 0. 기존 3초 상한 유지 |
| 최신 develop 반영 후 uv 0.13.5의 Ruff·형식·compileall 검사 | 성공. Python 153개 파일 형식 일치 |
| 최신 develop 반영 후 `uv run pytest -o faulthandler_timeout=40 --junitxml=../backend/build/notice353-ai-rebase-tests.xml` | 780개 통과, 1개 실패. DB 100건 판정 테스트가 기존 3초 상한을 넘어 HTTP 504 반환. DB 테스트도 실행했으며 전체 성공으로 기록하지 않음 |
| 실패 테스트 단독 재실행 및 `origin/develop` AI 원본 코드 비교 | 두 실행 모두 같은 3초 제한으로 실패. develop 원본 패키지는 무시되는 build 경로에 추출해 사용했고 추적 코드를 바꾸지 않음. 이번 변경의 회귀로 단정하지 않으며 성능 원인 확인은 남음 |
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
- 최신 반영 후 Windows의 DB 접속 실패 테스트가 정체되어 테스트 프로세스에만 `PGCONNECT_TIMEOUT=3`을 지정했다.
  해당 접속 실패 테스트는 통과했다. 위 DB 100건 판정의 3초 처리 상한은 변경하지 않았다.
- 첫 로컬 bootRun은 임시 JWT 값을 Base64로 넣지 않아 실패했고, 기존 설정 계약대로 인코딩한 뒤 실행했다.
- 계약 정렬 중 새 공급 호수 SUM의 PostgreSQL numeric을 Long으로 읽는 오류를 발견해 SQL에서 bigint로 명시했다.
  추가 전용 개정 행을 UPDATE하던 새 fixture는 INSERT로 고쳤고, 실패 원인은 허용 코드로 설정했다.
  미지원·프로필 없음과 분석 실패를 구별하도록 분석 실패 fixture의 판정 상품도 개방했다. 해당 회귀 검증은 최종 통과했다.

최신 기준 브랜치 반영 여부:

- 시작 기준은 `ecd91ce`였다. 사용자 커밋·push 요청 후 `git fetch origin`으로 확인한 `04beb0d`에 rebase했다.
- README 2개·notice 패키지 설명 2개·OpenAPI 테스트 1개의 충돌을 해결했다. 최신 상세 판정 API와
  공고 신청 구분 조회 계약을 보존하고, 이번 목록 API 설명·OpenAPI 검증을 함께 유지했다.
- 기존 5개 커밋을 재적용했고 위 backend 전체 빌드·AI 검사를 실행했다.
  최신 보안 설정의 공고 경로 인증 요구도 유지했다. 인증·목록 계약의 연동 차이는 아래에 남겼다.
- MR 요청 후 원격 develop이 `b584f62`로 갱신되어 다시 rebase했다. OpenAPI 테스트 한 파일의 충돌은
  최신 A3와 기존 목록 검증을 함께 유지하고 경로 수를 8개로 맞춰 해결했다. backend 전체 검사를 다시 실행했다.
  두 기준 사이 AI 변경은 없어 위 AI 검사 결과를 유지하며 중복 실행하지 않았다. FE 변경은 원격 내용을 그대로 반영했다.
- 계약 정렬 커밋 후 최신 develop `93128e0`(-359 AI 추출·PDF 보완)에 충돌 없이 rebase했다.
  range-diff로 기존 7개 커밋의 패치가 모두 동일함을 확인했고 AI 의존성·검사를 새 기준에서 다시 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: **01 FE 화면에서 실데이터 표시 확인**. 이번 수정은 backend 계약·AI 연결 범위이며
  실제 앱 화면의 서버 데이터는 검증하지 않았다. backend JWT·HTTP 계약 검증과 화면 확인은 구분한다.
- A11~A13 계약 차이·건수 API 누락·JWT 회원 연동은 위 수정과 회귀 검증으로 해소했다.
  실제 FE 화면의 실데이터 검증과 이번 수정 후 Java→Python 실제 네트워크 관통은 별도로 남아 있다.
  프로필은 상세 API와 동일한 임시 DevProfileStore를 사용하며 회원 프로필 저장소 교체는 이번 범위가 아니다.
- AI DB 100건 판정은 앞선 실패 이후 전체 781개가 통과했고 최신 develop 반영 후 801개도 모두 통과했다.
  시간 초과의 변동 원인을 해결했다고 단정하지 않는다. DB를 포함한 추가 진단 기록은 위 표에 구분했다.
- 전달 상태: 사용자 요청으로 첫 push를 마쳤고, MR 직전 최신 develop rebase와 위 검사를 다시 수행했다.
  MR !104가 생성되어 있다. 사용자 승인한 계약 정렬을 커밋·push하고 검사 결과에 맞춰 MR을 갱신한다.
  초기 리뷰어는 사용자 지정 홍석호(`hongseokhodev`)였고 최종 MR 조회에서는 `im020418`로 바뀌어 있어
  기존 MR 설정을 보존한다. 머지는 사람이 하며 Jira는 진행 중으로 유지한다.
- 후보 전체를 읽는 현재 목록 조회와 결과 필터의 판정 요청량은 대량 데이터 부하 검증을 하지 않았다.
- 주소·지역 범위를 확실히 읽지 못한 자료는 미확인으로 남는다. 포괄적인 물색형 문구를 전국으로 추정하지 않는다.
- 배포는 backend 마이그레이션 후 새 AI 적재 코드 순서다. DB 변경에 대한 담당자 머지 승인이 필요하다.
- 승인된 구현 2개·가독성 2개·IDE 경고 정리 1개 커밋은 아래 목적별 구분을 유지했다.
  최신 반영·검증 결과 갱신은 결과 문서 하나의 별도 커밋으로 기록한다. IDE 연결·보고서는 staging하지 않는다.
- 앞선 HTTP 검증용 backend·Python API는 종료했고 일회용 DB도 정리했다.
  최신 반영 검증용 `codex-notice353-rebase-test` 역시 ID·이름·라벨을 확인한 뒤 컨테이너와 익명 볼륨을 정리했다.
- 추가 성능 진단용 `codex-notice353-performance-test`와 최종 계약 검증용 `codex-notice353-contract-test`도
  동일한 식별 확인 후 컨테이너와 익명 볼륨을 정리했다. 측정·테스트 XML은 무시되는 build 경로에만 남겼다.
- 사용자 선택으로 SQL 데이터 소스·스키마 진단과 사용자 정의 HTTP 헤더의 IDE 등록은 남겨 두었다.
  운영 DB 연결이나 IDE 전체 검사 비활성화로 경고를 숨기지 않았다.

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

## 승인된 추가 커밋 구분 — HTTP 선언 가독성

`style: [S15P31A303-353] 목록 API 선언 배치와 가독성 기준 정리`

개별 add 경로:

- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`
- `docs/conventions/backend/readability.md`
- `docs/result/backend/S15P31A303-353-notice-region-search.md`

## 승인된 추가 커밋 구분 — 가독성 사례와 규칙

### 1. `refactor: [S15P31A303-353] 목록 조회 투영을 의미별로 묶음`

각각 개별 경로로 add할 파일:

- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeCandidate.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeListReader.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`

### 2. `docs: [S15P31A303-353] 실제 개선 사례로 Java 가독성 기준 문서화`

각각 개별 경로로 add할 파일:

- `docs/conventions/backend/readability.md`
- `backend/AGENTS.md`
- `docs/README.md`
- `docs/plan/backend/S15P31A303-353-notice-region-search.md`
- `docs/result/backend/S15P31A303-353-notice-region-search.md`

## 승인된 추가 커밋 구분 — IDE 코드 경고 정리

`refactor: [S15P31A303-353] IntelliJ 코드 경고와 조회 SQL 조립 정리`

각각 개별 경로로 add할 파일:

- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptStatus.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/RegionSelection.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeListReader.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`
- `docs/plan/backend/S15P31A303-353-notice-region-search.md`
- `docs/result/backend/S15P31A303-353-notice-region-search.md`

## 승인된 추가 커밋 구분 — 최신 반영·검증 기록

`docs: [S15P31A303-353] 최신 develop 반영과 검증 결과 갱신`

개별 경로로 add할 파일:

- `docs/result/backend/S15P31A303-353-notice-region-search.md`

## 승인된 추가 커밋 구분 — A11~A13 계약과 JWT 정렬

`fix: [S15P31A303-353] 목록 계약과 JWT 회원 연동 정렬`

사용자가 최신 계약으로 수정 후 검증·커밋·push를 승인했다. 개별 add 경로(삭제 파일 포함):

- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/NoticeJudgmentService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeFilterOptions.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeSearchQuery.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeCountResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeFilterChoices.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticePageAssembler.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticePageResponse.java`
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeRegionOption.java`
- `backend/src/main/java/com/oinkoink/domain/notice/domain/ReceiptPeriod.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeCandidate.java`
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/NoticeListReader.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListController.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListExamples.java`
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeSearchRequest.java`
- `backend/src/test/java/com/oinkoink/domain/judgment/application/NoticeJudgmentRecordTest.java`
- `backend/src/test/java/com/oinkoink/domain/judgment/application/NoticeJudgmentServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`
- `backend/src/test/java/com/oinkoink/domain/notice/presentation/NoticeListControllerTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `docs/api/notice-list-api.md`
- `docs/conventions/backend/readability.md`
- `docs/plan/backend/S15P31A303-353-notice-region-search.md`
- `docs/result/backend/S15P31A303-353-notice-region-search.md`
