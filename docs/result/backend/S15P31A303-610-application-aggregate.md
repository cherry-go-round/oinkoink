# S15P31A303-610 — 신청 기록 애그리거트 루트(MR 2)

## 1. 머리말

- 티켓: [S15P31A303-610](https://ssafy.atlassian.net/browse/S15P31A303-610)
- 브랜치: `refactor/S15P31A303-610-application-aggregate`(`origin/develop` 447dcecb에서 분리)
- 계획서: [S15P31A303-610-application-aggregate.md](../../plan/backend/S15P31A303-610-application-aggregate.md). MR 1 결과는 [S15P31A303-610-module-rules.md](S15P31A303-610-module-rules.md)(!400, 머지됨).
- 한 줄 요약: 문서에만 있던 신청 기록 애그리거트 루트를 `HousingApplicationRecord`로 만들고, 세 서비스(신청 기록·상태·서류 체크)에 흩어진 규칙을 루트와 값 객체 `ManualNotice`로 옮겼다. 동작·공개 API·DB는 그대로다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `housingapplication/domain/HousingApplicationRecord` | 새 루트. 기록 종류·진행 상태·종료 여부·사유·제출한 단계를 갖고 상태 변경·종료·제출·서류 체크·삭제·수정 규칙을 판단한다 |
| `housingapplication/domain/ManualNotice` | 새 값 객체. 직접 입력 공고 정리·검증 |
| `housingapplication/domain/StatusChange` | 새 record. 상태 변경 판단 결과(저장할 값, 바뀜 여부, 선정·계약 진입) |
| `ApplicationClosedException`·`StatusNotInFlowException`·`ApplicationNotClosedException`·`DocumentStageSubmittedException` | `application/exception` → `domain`(이름·HTTP 응답 그대로) |
| `ApplicationRecordWriter`·`JdbcApplicationRecordWriter` | `findRecord`가 `StoredRecord(record, noticeVersionId, ruleRevision, applyTrackId, answers)`를 돌려준다. SQL에 진행 상태·종료 사유·제출 단계(`string_agg`) 추가. `updateManual`이 domain `ManualNotice`를 받음 |
| `HousingApplicationRecordService`·`HousingApplicationStatusService`·`DocumentCheckService` | 조회 → 루트 호출 → 저장으로 정리 |
| `DocumentStageFinder`·`DocumentListService` | 단계 결정이 기록 요약 대신 공고 id·진행 상태를 받음 |
| 핸들러 2개, `DocumentCheckRepository`, 기존 테스트 2개 | 옮긴 예외의 import만 |
| 새 테스트 | `HousingApplicationRecordTest`(16건), `ManualNoticeTest`(4건) |
| 문서 | ADR 0025와 목록, `애그리거트구조.mmd`, 도메인 README, 계획서(구현 중 변경 기록) |

## 3. 코드

### 루트가 맡은 규칙과 예전 위치

| 규칙 | 루트 메서드 | 예전 위치 |
| --- | --- | --- |
| 공고 절차에 없는 진행 상태 금지, 같은 값이면 저장 안 함, 선정·계약 사실 추가 여부 | `changeStatus(target, flow)` → `StatusChange` | `HousingApplicationStatusService.resolveTarget`·`changeStatus` |
| 종료는 사유 필수, 마지막 진행 상태 유지 | `close(reason)` | 같음 |
| 계약 완료 종료는 `CONTRACTED`에서만, 사유 없음 | `closeAsContracted()` | 같음 |
| 종료 기록은 제출 기록·서류 체크를 바꿀 수 없음 | `verifyOpen()` | `HousingApplicationStatusService.getActiveRecord`, `DocumentCheckService.getOpenRecord` |
| 제출한 단계의 서류 체크는 바꿀 수 없음 | `verifyStageNotSubmitted(stage)` | `DocumentCheckService.verifyNotSubmitted` |
| 진행 중 기록은 지울 수 없음 | `verifyDeletable()` | `HousingApplicationRecordService.deleteApplication` |
| 칸별 답 수정은 공고 연결 기록만 | `linkedNoticeId()` | `replaceAnswers` |
| 공고명 수정은 직접 입력 기록만, 같으면 저장 안 함 | `verifyManual()`, `hasManualNotice(notice)` | `replaceManualNotice` |
| 공고명·공급기관·링크 정리·검증 | `ManualNotice.of(...)` | `toManualNotice`·`blankToNull`·`isWebUrl` |

- 종료·계약 완료 종료·진행 상태 변경을 메서드 셋으로 나눴다. 네이밍 규칙이 "서로 다른 업무 동작을 boolean 옵션에 숨기지 않는다"고 정하고 있어서다.
- `linkedNoticeId()`는 검사와 함께 공고 id를 돌려준다. 공고 id가 직접 입력 기록에서 null이라, 검사만 하는 메서드로 두면 호출하는 쪽에서 null이 아님을 NullAway에 다시 알려야 한다.
- 예외의 생성 인자는 경로 값 대신 `Long.toString(id)`다. 메시지(로그용)만 달라질 수 있고(앞에 0이 붙은 경로 값), HTTP 응답은 핸들러가 정한 그대로다.

### 서비스에 남긴 것과 이유

- 진행 상태 요청에 종료 사유를 보냈는지: 요청 두 칸의 모양 검사라 요청을 루트 호출로 옮기는 서비스에 뒀다. "종료는 사유 필수"는 루트(`close`)에 있다.
- 저장한 칸별 답과 새 답의 비교(`LinkedAnswers.isSameAs`): 칸별 답 `ApplicationAnswers`는 DB JSON 모양이고 Jackson 애너테이션이 있는 application 타입이다. 공고 현재 버전으로 답을 다시 정하는 일(`resolveAnswers`, notice를 읽음, 티켓이 서비스에 두라고 정함)과 함께 둔다.
- 종료 기록이 바뀌면 회원 입력 버전을 올리는 일: 판정 입력과 연결된 일이라 서비스가 루트의 `completed()`를 보고 부른다.

### 예외 순서를 지킨 방법

- 상태 변경: 기록 없음 → (종료) 사유 없음·계약 완료가 아님 / (진행) 사유를 보냄 → 절차에 없음. 진행 상태일 때만 공고 절차를 읽는 것도 전과 같다(`changeProgress`에서 사유 검사 뒤에 읽음).
- 서류 체크: 기록 없음 → 종료 → 대상자 → 요건 → 지금 단계 → 제출한 단계 → MyMy. 제출 단계는 이제 처음 읽을 때 함께 오지만, 검사하는 자리는 그대로다.
- 공고명 수정: 기록 종류 검사(`verifyManual`)가 입력 검사(`ManualNotice.of`)보다 먼저다.
- 기존 테스트는 단언을 고치지 않고 통과했다. 바뀐 기존 테스트 파일 두 개는 옮긴 예외의 import만 바뀌었다.

### 가독성 검토

- 세 서비스 공개 메서드가 "기록 읽기 → 루트 검사·판단 → 저장" 몇 줄로 줄어 순서가 한눈에 보인다. 상태 변경의 분기(`resolveTarget` 30줄)는 `close`·`changeProgress` 두 private 메서드와 루트 메서드 셋으로 나뉘었다.
- 비용: `StoredRecord`가 루트와 칸별 답 비교용 값을 함께 담는 이중 구조가 됐다. 루트는 `record()`로 꺼내 쓴다. `MyApplicationDetailResponse.ManualNotice`(JSON)와 domain `ManualNotice`가 같은 이름이라 서비스에서는 응답 쪽을 `MyApplicationDetailResponse.ManualNotice`로 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 변경 전(`origin/develop` 447dcecb와 같은 코드) `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,420바이트 저장 |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` 1회차 | 컴파일 성공, 옮긴 예외 import 정렬 위반 8건 |
| import 정렬 후 같은 명령 | 성공, 경고 0건 |
| `./gradlew test --tests "com.oinkoink.domain.housingapplication.*" --tests "com.oinkoink.architecture.*" --tests "com.oinkoink.domain.notification.*"`(새 단위 테스트 작성 전) | `BUILD SUCCESSFUL in 2m 54s`. 기존 테스트 단언 수정 없음 |
| `./gradlew build`(Docker 29.9.2) | `BUILD SUCCESSFUL in 4m 24s`. 테스트 결과 파일 171개·1556건, failures·errors 0. `HousingApplicationRecordTest` 16건·`ManualNoticeTest` 4건 통과. Checkstyle 경고 0건 |
| 변경 후 `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,420바이트. 바이트는 다르고 JSON 키 정렬 후 비교 차이 0건 |
| `git diff -- backend/src/test`에서 import 외 변경 줄 | 0줄(바뀐 기존 테스트 파일 2개는 import만) |
| `git diff --stat -- backend/config/archunit` | 변경 없음 |

- 생략·실행 불가 항목: 없음.
- 최신 기준 브랜치 반영 여부: 447dcecb에서 작업했다. 그 뒤 develop이 c4fae66d로 바뀌었지만 `backend/`를 바꾸지 않았다. 커밋 뒤 rebase한다.

## 5. 남은 것·위험

- 610 완료 기준: 이 MR로 남은 기준(상태 전이·종료 기록 규칙의 domain 이동과 단위 테스트, 직접 입력 공고 검증의 domain 이동, 서비스 정리, `애그리거트구조.mmd`)을 채운다. 다만 "서비스에는 조회·도메인 호출·저장만"에는 위 "서비스에 남긴 것" 두 가지(요청 모양 검사, 칸별 답 비교)가 예외로 남는다.
- 위험: 상태 변경·서류 체크 저장이 기록을 `ApplicationRecordQueryRepository` 대신 `ApplicationRecordWriter.findRecord`로 읽는다. 두 조회의 조건(회원·기록 id, left join만)이 같음을 확인했다.
- 범위 밖: 다른 애그리거트(회원·판정 기록·notification)의 루트·규칙 위치 점검은 별도 작업으로 제안했다.
- 전달 상태: 미커밋·미push. 커밋·push·MR은 각각 승인을 받는다. 머지는 사람이 하고, Jira 610은 머지 확인 뒤 완료 처리한다.
