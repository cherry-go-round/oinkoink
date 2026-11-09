# S15P31A303-378 — 단계·경로 변경과 정정 시 서류 체크 유지·해제

## 티켓·완료 기준

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-378>
- 브랜치: `feat/S15P31A303-378-document-check-reconcile`
- 크기: 보통. B16에 오류 코드 하나를 더하고, B20의 체크 짝 맞추기를 바꾸고, 나머지는 회귀 테스트다.
- 완료 기준(2026-11-09 결정 반영 수정안. Jira 반영은 확인 후):
  - [ ] 서류 체크는 지금 단계만 저장한다. 지난 단계는 읽기 전용으로 보관하고, 다음 단계는 체크하지 않는다.
  - [ ] 신청 경로 변경 시 공통 요건 체크를 유지하고 새 항목은 미체크로 둔다.
  - [ ] 같은 공고를 다시 분석해도(규칙 차수 변경) 기존 체크는 같은 서류에 유지된다.
  - [ ] 사용자 상태·제출 기록을 임의 변경하지 않는다. 이전 차수 재조회·반복 처리·단계/경로 변경 회귀 테스트 통과.
  - [ ] 진행률 재조회에도 변경이 반영되고 문서·리뷰·실제 머지 완료.
  - 제외: 공고 정정 시 체크 처리(정정 기능이 들어올 때 별도 티켓), 「이전 단계에서 준비함」 표시.

## 왜 필요한가

B16(-253)은 어느 단계든 저장을 받는다. 253 계획은 「현재 서류 단계가 아닌 단계의 저장 차단」을 378로 넘겼다. 단계·경로가 바뀔 때 체크가 의도대로 남는지 확인하는 테스트도 없다.

## 핵심 결정

### 1. 지금 단계만 저장한다

- B16 요청의 `stage`가 지금 단계가 아니면 `409 DOCUMENT_STAGE_NOT_CURRENT`로 거부한다. 지난 단계와 다음 단계 모두 같다.
- 지금 단계는 B20과 같은 `DocumentStageRule.findCurrentStage(status, flow)`로 정한다. 같은 기록이면 B20 `currentStage`와 B16 판단이 항상 같아야 한다.
- 검사 순서: 기록 소유 → 종료 → 대상자 → 요건 → **지금 단계** → 제출 → MyMy → 저장. 요건이 없는 단계면 지금처럼 404가 먼저다.
- 지난 단계 체크 행은 지우거나 바꾸지 않는다. B20에 `stage`를 주면 지금처럼 읽을 수 있다.
- 단계마다 새로 준비한다. 「이전 단계에서 준비함」 표시는 하지 않는다.

### 2. 신청 경로 변경

B20은 기록의 `trackId`로 요건을 거른다. 공통 요건은 경로가 바뀌어도 같은 요건이라 체크가 그대로 보이고, 새 경로 전용 요건은 미체크다. 코드는 바꾸지 않고 회귀 테스트만 더한다.

### 3. 지금 단계 계산을 함께 쓴다

`DocumentListService`의 private `findLinkedNotice`·`findFlow`를 `preparation/application` 안의 작은 클래스로 옮긴다. 그래야 B16이 B20과 같은 계산을 쓸 수 있다. B20·B22 동작은 바꾸지 않는다. 이 클래스는 공고 판본·절차를 읽어 지금 단계를 구한다.

### 4. 체크를 바뀌지 않는 서류 키로 찾는다

지금 B20은 저장한 체크를 서류 요건 id(`source_doc_requirement_id`, `DR-{원문 해시}-{묶음}-{순서}`)로 서류에 붙인다. 순서 번호는 AI가 낸 순서로 매긴다. 그래서 같은 공고를 다시 분석하면(판본은 같고 규칙 차수만 오름, 예: -337) 번호가 밀린다. 그 결과 체크가 사라지거나 다른 서류에 붙을 수 있다.

- 체크 행이 가리키는 요건의 `natural_key`(`서류명|대상자|단계`, AI가 「정정 뒤 같은 서류를 찾아 체크를 유지」하려고 둔 키)로 찾는다. 짝을 맞추는 단위는 (`natural_key`, 단계, 대상자 키)다.
- 같은 공고 **현재 판본** 안의 행만 본다. 다른 판본(정정)의 행은 지금처럼 보지 않는다.
- 같은 키의 행이 여러 차수에 있으면 가장 최근 차수의 행을 쓴다. 다시 분석한 뒤 사용자가 새로 저장한 값이 이긴다.
- 현재 차수 안에서 `natural_key`가 겹치는 요건이 둘 이상이면 그 요건들은 지금처럼 id로만 찾는다. 다른 서류에 잘못 붙는 것을 막기 위해서다.
- 저장(B16)은 현재 차수 요건으로 새 행을 만든다. 마이그레이션은 없다.
- (구현 중 변경) 기존 upsert는 판본·요건 id·단계·대상자가 같으면 차수가 달라도 같은 행을 고쳤다(부분 유일 인덱스 `ux_preparation_item_one_current_requirement`에 차수가 없다). 다시 분석해 id가 다른 서류로 옮겨 가면 다른 서류의 체크를 덮어쓴다. 그래서 저장 전에 다른 차수의 같은 자리 행을 `is_current = false`로 내리고 새 행을 만든다. 이전 행의 상태·발급일은 그대로 두고, `findChecks`는 현재 판본 행을 `is_current`와 상관없이 읽어 `natural_key`로 원래 서류에 붙인다.
- B22는 B20 결과를 세므로 같이 맞춰진다.

### API 변경

| API | 변경 |
| --- | --- |
| B16 `PUT …/document-checks` | `409 DOCUMENT_STAGE_NOT_CURRENT` 추가 |
| B20·B22 | 응답 모양은 같다. 다시 분석한 뒤에도 체크 값이 같은 서류에 붙는다 |

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래:

- `application/DocumentStageFinder.java`(새 파일): 기록 요약 → 연결 공고 현재 판본 → 절차 → 지금 단계.
- `application/DocumentListService.java`: 위 클래스를 쓰도록 바꾼다. 동작은 같다.
- `application/DocumentCheckService.java`: 지금 단계 검사 추가.
- `application/exception/DocumentStageNotCurrentException.java`, `presentation/DocumentCheckExceptionHandler.java`: 409 변환.
- `presentation/api/DocumentCheckApi.java`: 오류 문서.
- `application/DocumentCheckQueryRepository.java`, `infrastructure/JdbcDocumentCheckQueryRepository.java`: `findChecks`가 현재 판본의 모든 차수 행을 행이 가리키는 요건의 `natural_key`·차수와 함께 돌려준다.
- `application/DocumentListQueryRepository.java`, `infrastructure/JdbcDocumentListQueryRepository.java`: 현재 요건에 `natural_key`를 더한다.
- `application/DocumentListService.java`, `application/SavedDocumentChecks.java`(새 파일): 체크 짝 맞추기를 4의 규칙으로 바꾼다. 조회 결과 타입(`Check`)을 다뤄 `domain/`이 아니라 `application`에 둔다.
- `infrastructure/DocumentCheckRepository.java`: 저장 전 다른 차수의 같은 자리 행의 `is_current`를 내린다.

문서:

- `docs/api/notice-analysis-api.md`: 변경 이력, B16 오류 표.
- `backend/src/main/java/com/oinkoink/domain/README.md`: 필요하면 `preparation` 설명 갱신.

테스트(`backend/src/test/java/com/oinkoink/domain/preparation/`):

- `DocumentCheckIntegrationTest.java`: 지난 단계 저장 409(행 생기지 않음). 기존 테스트는 픽스처 기록을 서류제출 대상으로 옮겨 심사 단계 저장을 유지한다.
- `DocumentCheckControllerTest.java`: 409 코드 변환.
- `DocumentCheckReconcileIntegrationTest.java`(새 파일). 단계·경로·재분석을 한 곳에서 본다. 재분석은 `document-reanalysis-fixture.sql`로 같은 판본에 새 규칙 차수를 넣고 공개한다.
  - 다음 단계 저장 409, 지금 단계 저장 성공.
  - 상태를 바꿔 단계가 바뀐 뒤: 지난 단계 체크가 그대로 남고 B20 `stage` 지정 조회로 보인다. 지난 단계 저장은 409다. 신청 상태·제출 기록이 바뀌지 않는다.
  - 경로 변경 → 공통 요건 체크 유지, 새 경로 요건 미체크, B22도 같은 값. 경로를 되돌리면 이전 경로 체크가 다시 보인다.
  - 순서 번호가 밀려도 체크가 같은 서류(`natural_key`)에 붙고 다른 서류에는 붙지 않는다.
  - 새 차수에 없는 서류의 체크는 보이지 않고, 새로 생긴 서류는 미체크다.
  - 다시 분석한 뒤 새로 저장하면 그 값이 이기고, 이전 차수 행은 그대로다. 다른 서류로 옮겨 간 id로 저장해도 원래 서류의 체크를 덮어쓰지 않는다.
  - `natural_key`가 겹치는 요건은 id로만 찾는다.
  - 반복 조회해도 결과와 DB 행 수가 같다. B22 진행률도 같은 값으로 센다.

## 검증 — 단계 → 확인 방법

- 단계 검사·경로 유지 → 위 통합 테스트 통과.
- B20·B22 동작 유지 → 기존 `DocumentListIntegrationTest`·`DocumentProgressIntegrationTest` 통과.
- 전체 검사 → `backend`에서 `./gradlew build`(checkstyle·NullAway·ArchUnit·테스트).

## 하지 않을 것

- 공고 정정 시 체크 유지·해제. 정정 기능이 들어올 때 별도 티켓으로 다룬다.
- 「이전 단계에서 준비함」 표시와 진행률 반영.
- DB 마이그레이션·트리거 변경, 이전 경로 전용 요건 행 삭제, FE 연동(-334).
- `DocumentProgressService`가 공고 일정·절차를 따로 읽는 코드(-382)를 `DocumentStageFinder`로 합치기. 마감 일정까지 함께 쓰는 구조라 이번 범위에서 빼고 결과 문서에 남긴다.

## 위험

- 다시 분석할 때 AI가 서류명 표기를 바꾸면(띄어쓰기 외) `natural_key`가 달라져 미체크로 보인다. 다른 서류에 잘못 붙는 것보다 안전한 실패로 본다.
- B16 저장마다 공고 일정을 한 번 더 읽는다. 기록 하나 단위라 작다.

## 열린 질문

없음. 2026-11-09 사용자 결정:

1. 공고 정정은 지금 없다고 보고, 정정 기능이 들어올 때 처리한다.
2. 다음 단계 서류는 체크할 수 없다. 지난 단계도 읽기 전용이다.
3. 「이전 단계에서 준비함」 표시는 하지 않는다. 단계마다 새로 준비한다.
4. 체크는 AI 분석 번호가 아니라 바뀌지 않는 서류 키(`natural_key`)로 찾는다. 같은 공고를 다시 분석해도 기존 체크 상태에 영향이 없게 한다.
