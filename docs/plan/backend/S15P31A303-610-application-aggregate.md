# S15P31A303-610 — 신청 기록 애그리거트 모델링

## 티켓·완료 기준

- 티켓: [S15P31A303-610](https://ssafy.atlassian.net/browse/S15P31A303-610). 상위 에픽 S15P31A303-424. 선행 [S15P31A303-635](https://ssafy.atlassian.net/browse/S15P31A303-635)(직접 추가 할 일 삭제, 635 blocks 610)는 2026-11-10 머지·완료됐다.
- 작업 크기: 큼. 모듈 두 개(`housingapplication`, `preparation`), 공통 규칙 문서, ADR이 걸린다.
- 이 계획서 하나가 MR 두 개를 덮는다. MR마다 브랜치와 결과 문서를 따로 둔다(아래 "MR 나누기").
- 완료 기준(2026-11-10 결정에 맞춰 Jira 본문도 고친다):
  - [ ] 애그리거트 경계를 정한다. `confirmation_preference`를 자식으로 둘지 정하고, 기록을 지울 때 자식 테이블이 지워지는 방식을 확인한다 → 이 계획서 "결정 2"
  - [ ] 상태 전이 판단(`resolveTarget`)과 "종료된 기록은 제출 기록을 바꿀 수 없다"가 domain 객체에 있고 단위 테스트가 있다 → MR 2
  - [ ] 직접 입력 공고의 정리·검증(공고명 공백, http·https 링크)이 domain에 있다 → MR 2
  - [ ] 서비스에는 조회, 도메인 호출, 저장의 순서만 남는다. 예외 종류와 던지는 순서는 그대로다 → MR 2
  - [ ] 전체 테스트 통과, OpenAPI·JSON 변화 없음 → MR 1·2
  - [ ] `backend/AGENTS.md`에 업무 모듈을 만드는 기준과 결정 절차를 둔다 → MR 1
  - [ ] preparation의 위치를 정하고 ADR로 남긴다 → MR 1(ADR 0024와 이동)
  - [ ] 도메인 README의 "기능명으로 독립 모듈을 만들지 않는다"와 `애그리거트구조.mmd`를 실제 결정과 맞춘다 → MR 1(README)·MR 2(mmd)
  - 뺀 기준(2026-11-10 사용자 결정): `MODULE_ORDER`의 모듈마다 근거 ADR이 있는지 테스트로 검사하고 기존 모듈 ADR을 쓰는 것. 모듈 설명은 도메인 README에 있고, 문서의 존재를 테스트가 검사하는 방식은 쓰지 않는다. 새 모듈을 만들거나 없앨 때만 절차대로 ADR을 쓴다.

## 왜 필요한가

- 신청 기록의 규칙이 서비스 세 곳에 흩어져 있다. `HousingApplicationRecordService`(353줄)에 직접 입력 공고 정리·검증·기록 종류 검사·삭제 조건이, `HousingApplicationStatusService`(168줄)에 상태 전이 판단·종료 기록 제출 금지가, preparation의 `DocumentCheckService`에 같은 "종료 기록 금지"와 "제출한 단계 금지"가 따로 있다.
- 서류 체크(`preparation_item` DOCUMENT)는 DB로 보면 신청 기록의 자식인데 저장 SQL은 preparation에 있다. 애그리거트 하나가 두 모듈로 나뉜 상태다.
- 원인은 모듈 추가에 기준과 절차가 없었던 것이다. preparation은 379에서 근거 기록 없이 생겼고, 426이 `MODULE_ORDER`에 한 줄을 더해 검사를 통과했다.

## 현황 — 코드에서 센 사실

기준: `origin/develop` 7c1498b0(635 머지 이후).

### 1. housingapplication 서비스 안의 불변식

| 위치 | 규칙 | 던지는 예외 | domain으로 |
| --- | --- | --- | --- |
| `HousingApplicationRecordService.toManualNotice`·`blankToNull`·`isWebUrl` | 공고명 strip 후 빈 값 금지, 공급기관·링크 공백은 null, 링크는 http·https이고 host가 있어야 함 | `InvalidApplicationRecordException`(domain) | 옮김 |
| `replaceAnswers` | 직접 입력 기록이면 칸별 답으로 고칠 수 없음 | 같음 | 옮김 |
| `replaceManualNotice` | 공고 연결 기록이면 공고명으로 고칠 수 없음, 같은 값이면 저장 안 함 | 같음 | 옮김 |
| `replaceAnswers`의 `unchanged` | 답·버전·차수·신청 구분이 같으면 저장 안 함 | 없음 | 옮김 |
| `deleteApplication` | 진행 중 기록은 지울 수 없음 | `ApplicationNotClosedException`(application) | 옮김 |
| `increaseInputVersionIfClosed` | 종료 기록이 바뀌면 회원 입력 버전을 올림 | 없음 | 판단(`closed`)만 루트, 호출은 서비스 |
| `resolveAnswers`·`findTrack`·`findPriority` | 공고 현재 버전의 선택지로 검사 | `ApplicationOptionNotAvailableException` 등 | 옮기지 않음(notice를 읽어야 함) |
| `HousingApplicationStatusService.resolveTarget` | CLOSED는 사유 필수, 계약 완료 종료는 CONTRACTED에서만, 진행 상태에 사유 금지, 절차에 없는 상태 금지 | `InvalidApplicationRecordException`, `StatusNotInFlowException`(application) | 옮김. 절차(`ApplicationFlow`)는 서비스가 공고를 읽어 넘김 |
| `changeStatus`의 `changed`·선정/계약 사실 | 바뀐 값이 없으면 저장 안 함, 선정·예비·입주대상·계약 완료로 들어갈 때 사실을 더함 | 없음 | 옮김 |
| `getActiveRecord` | 종료 기록은 제출 기록·취소 불가 | `ApplicationClosedException`(application) | 옮김 |
| 세 서비스의 `getRecord` | 숫자가 아닌 id·남의 기록은 없는 기록 | `ApplicationNotFoundException` | 옮기지 않음(조회 실패) |

### 2. 신청 기록에 딸린 테이블과 삭제 연쇄

| 테이블 | 신청 FK | 삭제 | 한 기록 안의 유일성 | 쓰는 코드 |
| --- | --- | --- | --- | --- |
| `document_submission_fact` | NOT NULL | `ON DELETE CASCADE` | `(기록, stage)` | housingapplication `JdbcApplicationStatusWriter` |
| `confirmation_preference` | NOT NULL | `ON DELETE CASCADE` | `(기록, confirmation_key)` | housingapplication `ConfirmationPreferenceRepository` |
| `preparation_item` DOCUMENT | NOT NULL | `ON DELETE CASCADE` | 현재 행 `(기록, stage, target_key, 판본, requirement_source_key)` | preparation `DocumentCheckRepository` |
| `preparation_item` PROCEDURE | NOT NULL | `ON DELETE CASCADE` | 현재 행 `(기록, 판본, guidance_source_key)` | 없음 |

- 기록 삭제(B7)는 `JdbcApplicationRecordWriter.delete`의 DELETE 한 줄이고, 자식은 모두 DB CASCADE로 지워진다.
- 트리거 `guard_prepared_state`: DOCUMENT의 준비 상태·발급일·재확인은 같은 기록·같은 단계의 `document_submission_fact`가 있으면 바꿀 수 없다.
- `confirmation_preference`의 숨김 저장은 기록의 상태와 관계가 없다. 종료 기록도 숨길 수 있다.
- CUSTOM은 635에서 지웠다.

### 3. preparation의 구성

- main 63개(package-info 포함), test 19개. 저장은 서류 체크 하나(`DocumentCheckService` → `DocumentCheckRepository`), 나머지는 조회(`DocumentListService`, `DocumentProgressService`, `NextTaskService`, `PreparationScheduleService`).
- 서류 체크 저장의 검사 순서: 기록 소유·종료(`ApplicationClosedException`, preparation 쪽 클래스) → 세대원 대상자 → 요건 존재 → 지금 단계 → 제출한 단계(`DocumentStageSubmittedException`) → MyMy 대체 가능 → 저장.
- 저장 SQL의 불변식: 현재 항목 하나(부분 유일 인덱스와 upsert), 재분석 재연결(`is_current`를 내리고 `natural_key`로 다시 붙임), 재확인 표시는 미준비일 때만, 트리거 오류를 `DocumentStageSubmittedException`으로 바꿈.
- 다른 모듈에서 preparation을 참조하는 main 코드는 계획 당시 0건이었다. 이후 S15P31A303-601이 `notification`의 `DeadlineCandidateService`에서 서류 기한 규칙을 참조하게 되어, 합칠 때 그 import도 바꾼다(순서상 `notification`이 뒤라 허용).
- housingapplication과 이름이 겹치는 클래스: `ApplicationClosedException` 하나(오류 코드 `APPLICATION_CLOSED`는 같고 문구가 다름).

## 결정 — 2026-11-10 사용자 확인

외부 자료: Evans *Domain-Driven Design Reference*("Modules", "Aggregates")는 모듈을 응집된 개념 묶음으로, 애그리거트를 루트가 불변식을 지키는 일관성 단위로 설명한다. Vernon *Effective Aggregate Design*은 진짜 불변식만 경계에 넣고 다른 애그리거트는 식별자로 참조하라고 한다.

### 결정 1. 모듈 기준(AGENTS "업무 모듈 추가")

- 모듈은 자기 애그리거트를 하나 이상 가진다. 조회·화면·기능만으로는 모듈을 만들지 않는다.
- 애그리거트 하나는 한 모듈에만 둔다. 자식의 저장은 루트가 있는 모듈이 맡고, 다른 모듈은 조회 계약으로 읽기만 한다.
- 같은 업무 개념의 애그리거트는 한 모듈에 모은다. 애그리거트가 따로 있다는 것만으로 모듈을 나누지 않는다.
- 절차: 계획서 열린 질문 → 사용자 확인 → ADR → `MODULE_ORDER` 등록. 없애거나 합칠 때도 같다.
- 애그리거트 = 모듈(일대일)은 쓰지 않는다. 지금도 `housingapplication`(신청 기록·공고별 찜), `notification`(푸시 기기·알림 설정)이 애그리거트를 둘씩 가진다.
- 모듈마다 ADR이 있는지 테스트로 검사하지 않는다.

### 결정 2. 애그리거트 경계

루트: 신청 기록(`housing_application_record`), 새 domain 클래스 `HousingApplicationRecord`.

| 대상 | 결정 | 근거 |
| --- | --- | --- |
| `document_submission_fact` | 자식. 루트가 "종료 기록은 제출을 바꿀 수 없다"를 지킨다 | FK 필수·CASCADE·기록당 단계 1건, 종료 여부와 함께 검사 |
| `preparation_item` DOCUMENT | 자식. 루트가 "종료 기록 금지"·"제출한 단계 금지"를 지킨다. 현재 항목 하나·재연결은 Writer SQL과 DB 인덱스에 둔다 | FK 필수·CASCADE, 트리거가 제출 사실과 엮음, 두 규칙 모두 루트의 값으로 판단 |
| `preparation_item` PROCEDURE | 자식(문서로만). 쓰는 코드가 없어 클래스를 만들지 않는다 | FK 필수·CASCADE, 쓰기 코드 0건 |
| `confirmation_preference` | 자식으로 두지 않는다. 기록에 수명이 묶인 설정, 삭제는 DB CASCADE | 기록 상태와 엮인 규칙이 없음 |

- 로딩: 루트는 기록 행과 제출 단계(최대 4건)를 읽는다. 서류 체크 행은 읽어 오지 않고, 루트가 저장 허용 여부만 판단한 뒤 Writer가 한 행을 쓴다(부분 로딩).
- 예외: 루트가 던지는 `ApplicationClosedException`·`StatusNotInFlowException`·`ApplicationNotClosedException`·`DocumentStageSubmittedException`을 `housingapplication/domain`으로 옮긴다(이름·HTTP 응답 유지). `InvalidApplicationRecordException`이 이미 domain에 있는 것과 같다.

### 결정 3. preparation의 위치

preparation을 housingapplication에 모두 합치고 모듈을 없앤다([ADR 0024](../../../backend/docs/adr/0024-merge-preparation-into-housingapplication.md)). 635 이후 preparation에는 자기 애그리거트가 없다(서류 체크는 신청 기록의 자식, 나머지는 조회). 남기는 안(조회만 맡기기, 저장 전 검사만 루트를 거치기)은 ADR 0024의 대안에 적었다.

## MR 나누기

| MR | 브랜치 | 내용 | 검증 |
| --- | --- | --- | --- |
| 1 | `refactor/S15P31A303-610-module-rules` | AGENTS 모듈 기준·절차, ADR 0024와 목록, preparation → housingapplication 패키지 이동, `MODULE_ORDER`와 AGENTS 순서 목록에서 preparation 제거, `ApplicationClosedException` 합침(핸들러별 문구 유지), 도메인 README, 이 계획서 | 빌드, 기존 테스트 단언 무수정, `/v3/api-docs` 전후 차이 0 |
| 2 | `refactor/S15P31A303-610-application-aggregate` | 루트 `HousingApplicationRecord`·VO `ManualNotice`·결과 `StatusChange`, 예외 domain 이동, 세 서비스(기록·상태·서류 체크) 정리, 경계 ADR, `애그리거트구조.mmd`, 단위 테스트 | 빌드, 기존 테스트 단언 무수정, `/v3/api-docs` 전후 차이 0, 새 domain 단위 테스트 |

처음에는 규칙 문서(MR 1)와 이동(MR 2)을 나눴지만, 문서만 담은 MR보다 규칙을 바로 적용하는 편이 낫다는 사용자 판단(2026-11-10)으로 하나로 합쳤다. SP는 8을 유지한다.

## 할 일 — 파일 단위

### MR 1

- `backend/AGENTS.md`: "의존과 계약" 끝에 "업무 모듈 추가" 절(결정 1). 모듈 순서 문장이 그 절을 가리킨다.
- `backend/docs/adr/0024-merge-preparation-into-housingapplication.md`, `backend/docs/adr/README.md` 목록.
- `backend/src/main/java/com/oinkoink/domain/README.md`: "기능명으로 독립 모듈을 만들지 않는다"를 AGENTS 링크로.
- 이 계획서, `docs/result/backend/S15P31A303-610-module-rules.md`.
- `backend/src/main/java/com/oinkoink/domain/preparation/**` → `.../housingapplication/**`의 같은 계층·하위 패키지로 이동(`git mv`). 패키지 선언·import만 바꾼다.
- `preparation/application/exception/ApplicationClosedException` 삭제, 사용처를 housingapplication의 같은 이름 예외로 바꾼다. `DocumentCheckExceptionHandler`는 컨트롤러 범위라 문구("종료한 신청 기록의 서류 체크는 바꿀 수 없습니다.")를 그대로 낸다.
- `backend/src/test/java/com/oinkoink/domain/preparation/**`와 테스트 리소스(`src/test/resources/preparation/` 등) 이동, 경로 문자열 수정.
- `DependencyRulesTest.MODULE_ORDER`와 AGENTS 순서 목록에서 `preparation` 제거.
- 도메인 README의 트리·preparation 문단을 housingapplication으로 합친다. `backend/docs/notification-design.md`의 "preparation 다음 순서" 문장을 맞춘다.

### MR 2

- 새 `housingapplication/domain/HousingApplicationRecord.java`, `ManualNotice.java`, `StatusChange.java`.
- 예외 네 개(`ApplicationClosedException`·`StatusNotInFlowException`·`ApplicationNotClosedException`·`DocumentStageSubmittedException`)를 `domain`으로 이동, 핸들러·서비스 import 수정. (구현 중 변경: 제출한 단계 검사도 루트가 하므로 `DocumentStageSubmittedException`을 더했다.)
- `HousingApplicationRecordService`, `HousingApplicationStatusService`, `DocumentCheckService`: 조회 → 루트 호출 → 저장. 예외 순서 유지.
- `ApplicationRecordWriter`·`JdbcApplicationRecordWriter`: `findRecord`가 루트(제출 단계 포함)와 칸별 답 비교용 값을 돌려준다(`StoredRecord(record, …)`). 상태 변경·서류 체크 저장도 이것으로 읽는다.
- `DocumentStageFinder`: 기록 요약 대신 공고 id·진행 상태를 받는다(서류 체크가 루트로 읽게 되어). `DocumentListService` 호출부 수정.
- 구현 중 변경: 칸별 답(`ApplicationAnswers`)은 DB JSON 모양의 application 타입이라 domain으로 옮기지 않고, 저장한 답과의 비교는 `resolveAnswers`와 함께 서비스에 둔다. 진행 상태 요청에 사유를 보냈는지(요청 모양 검사)도 서비스에 둔다.
- 새 ADR(애그리거트 경계, 결정 2), `backend/docs/애그리거트구조.mmd`, 도메인 README.
- 테스트: 새 `HousingApplicationRecordTest`, `ManualNoticeTest`.

## 검증 — 단계 → 확인 방법

결과 문서에는 실제 실행한 것만 적는다.

- MR 1·2:
  - 작업 전 `origin/develop`에서 `./gradlew bootTestRun`(8080)으로 `/v3/api-docs`를 받아 키 정렬 저장(Docker 필요).
  - `./gradlew build` 성공, Checkstyle 0건, ArchUnit 통과(`backend/config/archunit` 동결 추가 없음).
  - 기존 테스트: `git diff`에서 기존 테스트 파일 변경이 이동·패키지 선언·import뿐인지 확인.
  - 작업 후 `/v3/api-docs`를 같은 방법으로 받아 diff 0건.
  - 새·바뀐 문서의 상대 링크 대상 존재.
- MR 2: `HousingApplicationRecordTest`(상태 전이 표, 종료 기록 제출 금지, 제출한 단계 체크 금지, 삭제 조건, 기록 종류 검사, 값이 같을 때 바뀜 없음), `ManualNoticeTest`(공백 공고명, 공백 공급기관·링크 → null, http·https·대문자 스킴·host 없음·잘못된 URI).

## 하지 않을 것

- JPA 도입, Writer·JdbcClient 저장 방식 변경, DB 스키마·트리거 변경.
- 공개 API의 URL·상태 코드·JSON 필드·오류 코드·문구 변경.
- 공고 선택지 검증(`resolveAnswers`)의 domain 이동, 중복신청 안내 모델링.
- `SubmissionStage`·`DocumentStage` 통합, 두 Writer 통합, PROCEDURE 저장 기능.
- 모듈별 ADR 존재 검사 테스트, 기존 모듈의 소급 ADR.
- 머지, Jira 상태 변경.

## 열린 질문

없음. 결정 1~3과 MR 나누기(규칙과 합치기 → 루트 모델)는 2026-11-10 사용자가 확인했다.
