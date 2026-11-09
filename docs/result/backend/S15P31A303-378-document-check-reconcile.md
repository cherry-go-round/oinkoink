# S15P31A303-378 — 단계·경로 변경과 정정 시 서류 체크 유지·해제

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-378>
- 브랜치: `feat/S15P31A303-378-document-check-reconcile`
- 계획서: [S15P31A303-378-document-check-reconcile.md](../../plan/backend/S15P31A303-378-document-check-reconcile.md)
- 한 줄 요약: 서류 체크(B16)는 지금 서류 단계만 저장한다. 같은 공고를 다시 분석해 요건 id가 밀려도 저장한 체크는 `natural_key`로 같은 서류에 남는다. 신청 경로 변경은 기존 동작이 이미 맞아 회귀 테스트만 더했다. 공고 정정은 사용자 결정으로 이번 범위에서 뺐다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/preparation/`:

| 파일 | 변경 |
| --- | --- |
| `application/DocumentStageFinder.java` | 새 파일. 기록이 연결한 공고의 현재 판본(`LinkedNotice`)과 지금 서류 단계. `DocumentListService`의 private 코드를 옮겼다 |
| `application/SavedDocumentChecks.java` | 새 파일. 저장한 체크를 공고 현재 차수의 요건에 붙이는 규칙 |
| `application/exception/DocumentStageNotCurrentException.java` | 새 파일 |
| `application/DocumentCheckService.java` | 요건 확인 뒤 지금 단계 검사 |
| `application/DocumentListService.java` | 단계 계산을 `DocumentStageFinder`에 맡기고, 체크 짝 맞추기를 `SavedDocumentChecks`로 바꿨다. `NoticeQueryRepository` 의존이 빠졌다 |
| `application/DocumentCheckQueryRepository.java`, `infrastructure/JdbcDocumentCheckQueryRepository.java` | `Check`에 `ruleRevision`·`naturalKey`. 현재 판본의 모든 차수 행을 `is_current`와 상관없이 읽는다 |
| `application/DocumentListQueryRepository.java`, `infrastructure/JdbcDocumentListQueryRepository.java` | `Requirement`에 `naturalKey` |
| `infrastructure/DocumentCheckRepository.java` | 저장 전 다른 차수의 같은 자리 행의 `is_current`를 내린다 |
| `presentation/DocumentCheckExceptionHandler.java`, `presentation/api/DocumentCheckApi.java` | `409 DOCUMENT_STAGE_NOT_CURRENT`와 문서 |

테스트:

- `DocumentCheckReconcileIntegrationTest.java`(새 파일): 8건. 단계 2, 경로 1, 재분석 5(같은 서류 유지, 새 저장 우선, 옮겨 간 id 저장, 겹치는 키, 반복 조회).
- `src/test/resources/preparation/document-reanalysis-fixture.sql`(새 파일): N-M08 같은 판본에 규칙 차수 2를 공개한다. 가족관계증명서와 순위확인서의 id를 맞바꾸고, 장애인증명서를 빼고, 새 서류 하나와 `natural_key`가 겹치는 서류 하나를 더한다.
- `DocumentCheckIntegrationTest.java`: 지난 단계 저장 거부 1건 추가. 픽스처 기록 990201은 「신청함」(신청 단계)이라 심사 서류를 저장하던 기존 테스트가 새 검사에 걸린다. `@BeforeEach`로 서류제출 대상으로 옮겼다. 공용 픽스처는 다른 테스트가 써서 고치지 않았다.
- `DocumentCheckControllerTest.java`: 새 409 코드 변환.

문서: `docs/api/notice-analysis-api.md`(변경 이력, B16 필드·오류·검사 순서·BE 구현, B20 「다시 분석한 공고의 체크」), `backend/src/main/java/com/oinkoink/domain/README.md`.

## 3. 코드

### 지금 단계만 저장

`DocumentCheckService.saveCheck`의 순서는 기록 소유·종료 → 대상자 → 요건 → **지금 단계** → 제출 → MyMy → 저장이다. 요건 검사 뒤에 둔 이유: 그 단계에 요건이 없는 요청은 지금처럼 `DOCUMENT_REQUIREMENT_NOT_FOUND`가 먼저 나와 기존 계약이 그대로다.

지금 단계는 B20과 같은 계산이어야 한다. 서로 다르면 목록이 「지금 단계」로 보여 준 서류를 저장할 때 거부될 수 있다. 그래서 `DocumentListService`의 `findLinkedNotice`·`findFlow`를 `DocumentStageFinder`로 옮겨 두 서비스가 같이 쓴다.

### 체크를 서류 키로 찾기

요건 id(`DR-{원문 해시}-{묶음}-{순서}`)의 순서 번호는 AI가 낸 순서다(`ai/.../extract/convert_docs.py`). 같은 공고를 다시 분석하면(-337처럼 같은 판본에 새 규칙 차수) 번호가 밀린다. 그러면 체크가 사라지거나 다른 서류에 붙는다. `SavedDocumentChecks`의 규칙:

- 요건의 `natural_key`가 그 차수에서 하나뿐이면, (`natural_key`, 단계, 대상자)가 같은 행 중 가장 최근 차수의 행을 쓴다. 지금 차수보다 뒤 차수의 행은 쓰지 않는다.
- 같은 키의 요건이 둘 이상이면 키를 `null`로 받는다. 그때는 지금 차수에 그 id로 저장한 행만 쓴다.
- 키가 겹치는지는 SQL이 차수 안의 같은 키 수를 세어 정한다. 체크 행 쪽도 그 행의 차수 기준으로 같은 방식으로 정한다.

`natural_key`를 고른 근거: AI 스키마가 「정정 뒤 같은 서류를 찾아 체크를 유지한다(3.2 P21)」는 용도로 둔 키다. 새 키를 만들지 않았다.

### 저장 경로의 덮어쓰기 문제(구현 중 발견, 계획서 반영)

부분 유일 인덱스 `ux_preparation_item_one_current_requirement`에는 규칙 차수가 없다. 그래서 기존 upsert는 판본·요건 id·단계·대상자가 같으면 차수가 달라도 같은 행을 고쳤다. 재분석으로 `DR-M08-02`가 가족관계증명서에서 순위확인서로 옮겨 가면, 순위확인서를 저장했을 때 가족관계증명서의 체크가 바뀐다. 테스트 `savingAnIdThatNowMeansAnotherDocumentLeavesTheEarlierDocumentAlone`이 이 경우다.

고친 방법은 이렇다. 저장 직전에 같은 자리(판본·id·단계·대상자)를 차지한 **다른 차수** 행의 `is_current`만 `false`로 내린다. 그다음 지금 차수 요건으로 새 행을 만든다. 이전 행의 상태·발급일은 그대로다. 제출 후 읽기 전용 트리거는 `is_current`를 막지 않고, 제출한 단계면 서비스가 먼저 거부한다. `findChecks`는 `is_current` 조건을 빼고 현재 판본 행을 모두 읽어, 내려놓은 행도 `natural_key`로 원래 서류에 붙인다. 지금 코드에서 `is_current`를 `false`로 만드는 곳은 이 저장 경로뿐이다.

### 신청 경로

B20은 기록의 `trackId`로 요건을 거른다. 공통 요건은 경로가 바뀌어도 같은 요건이라 체크가 그대로 보인다. 코드는 바꾸지 않았다.

### 가독성 검토

- `Check`가 8개 값이 되어 필드별 한 줄로 늘였다. `ruleRevision`·`naturalKey`를 묶음 record로 나누는 안(`CheckSource`)도 썼다가 되돌렸다. 짝 맞추기 한 곳에서만 두 값을 읽어 접근 단계만 늘었기 때문이다.
- `naturalKey`를 「겹치면 null」로 받아, 「키가 하나인지」라는 boolean을 따로 들고 다니지 않게 했다. 대신 null의 뜻을 두 record의 Javadoc에 적었다.
- `DocumentListService`는 단계 계산 코드가 빠져 약 30줄 줄었고, `saved.find(requirement, key)` 한 줄로 짝 맞추기 의도가 드러난다.
- 남은 한계: `DocumentProgressService`(-382)도 공고 일정·절차를 따로 읽는다. 마감 일정까지 같이 쓰는 구조라 `DocumentStageFinder`로 합치지 않았다. 같은 일정을 한 요청 안에서 두 번 읽는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava` (backend) | 성공(Error Prone·NullAway 포함) |
| `./gradlew test --tests 'com.oinkoink.domain.preparation.*'` | 첫 실행 2건 실패: 경로 테스트의 FK(기록의 신청 구분은 차수 0, 픽스처 경로는 차수 1), 덮어쓰기 문제. 테스트·저장 경로를 고친 뒤 성공 |
| `./gradlew build` (backend, rebase 전) | 성공. checkstyle·NullAway·ArchUnit·전체 테스트 1,283건, 실패 0 |
| `git rebase origin/develop` (`9411f7bc` 기준) | `DocumentListService` import 충돌 1곳. -614의 `NoticeFileService`는 남기고 이 티켓에서 `DocumentStageFinder`로 옮긴 공고 조회 import는 뺐다. `Requirement`의 `naturalKey`·`formRef`는 자동 병합 |
| `./gradlew build` (backend, rebase 뒤) | 성공. 전체 테스트 1,278건, 실패 0(develop 쪽 테스트 정리로 건수가 줄었다) |

- 생략·실행 불가 항목과 이유: `bootTestRun` + curl 실서버 확인은 하지 않았다. 계획서 검증 항목에 없고, 통합 테스트가 실제 PostgreSQL(Testcontainers)에서 트리거·유일 인덱스를 거친다.
- 최신 기준 브랜치 반영 여부: 커밋 승인 뒤 `origin/develop`(`9411f7bc`)로 rebase하고 위 빌드를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준(Jira 원문 기준):
  - 「동일 서류 요건 키+사람은 이전 단계에서 준비함으로 표시」: 사용자 결정으로 하지 않는다(단계마다 새로 준비).
  - 「정정으로 의미가 바뀐 서류 요건만 체크를 해제하고 안내」: 사용자 결정으로 하지 않는다(정정 기능이 들어올 때 처리).
  - 계획서의 완료 기준 수정안은 Jira에 아직 반영하지 않았다.
  - 리뷰·실제 머지는 남았다.
- 남은 작업·위험:
  - 공고 정정(새 판본)이 오면 체크는 지금처럼 보이지 않는다. 정정 기능 티켓에서 다뤄야 한다.
  - 다시 분석할 때 AI가 서류명 표기를 바꾸면 `natural_key`가 달라져 미체크로 보인다. 다른 서류에 잘못 붙는 것보다 안전한 실패로 봤다.
  - 기록의 신청 구분(`apply_track_id`)은 등록한 차수의 내부 id라, 재분석 뒤 `source_apply_track_id`가 바뀌면 경로 매칭이 깨질 수 있다. 이 티켓 범위 밖이고 따로 확인하지 않았다.
  - FE(-334)는 B16 `DOCUMENT_STAGE_NOT_CURRENT`를 처리해야 한다. 미리 보기 화면에서는 체크를 막아야 한다.
- 전달 상태: 커밋 4개(feat·test·docs·결과 문서 보완), `origin/develop` 기준 rebase 완료. 미push·MR 없음.
