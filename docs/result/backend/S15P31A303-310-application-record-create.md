# S15P31A303-310 — [BE][APP] 공고 연결·직접 입력 신청 기록 등록 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-310
- 브랜치: `feat/S15P31A303-310-application-record-create`
- 계획서: [S15P31A303-310-application-record-create.md](../../plan/backend/S15P31A303-310-application-record-create.md)
- 한 줄 요약: B10(공고 연결)·B11(직접 입력) 등록 API를 만들었다. 칸별 답은 새 칼럼 `answers_json`에 등록 당시 값으로 저장하고, B2·B3가 그 값을 읽는다. 종료 표현은 -375에 맞춰 `status` + `terminationReason`이다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `db/migration/V202611061554__add_application_record_answers.sql` | `housing_application_record.answers_json jsonb`(NULL 허용, 객체 CHECK, COMMENT). 기존 행은 그대로 |
| `housingapplication/domain` | `RecordAnswer`(칸 하나의 답, 입력 상태와 값·출처 검사), `RecordAnswerState`·`AnswerBasis`·`TerminationReason`, `InvalidApplicationRecordException` |
| `housingapplication/application` | `HousingApplicationRecordService`(B10·B11), 요청 `LinkedApplicationRequest`·`ManualApplicationRequest`, 응답 `ApplicationCreatedResponse`, 저장 모양 `ApplicationAnswers`, 저장 계약 `ApplicationRecordWriter`, `ApplicationOptionNotAvailableException`. `HousingApplicationFormService.findChoices`(B9와 같은 선택지를 등록 검사에 씀). B2·B3: `ApplicationCardQuery.RecordedCard.answers`, `MyApplicationService`가 `answers`·`priorityCategory`를 채움 |
| `housingapplication/infrastructure` | `JdbcApplicationRecordWriter`(INSERT), `JdbcApplicationCardQuery`가 `answers_json`을 읽음 |
| `housingapplication/presentation` | `HousingApplicationRecordApi`·`Controller`·`Examples`. `HousingApplicationExceptionHandler`에 400 `VALIDATION_FAILED`·409 `OPTION_NOT_AVAILABLE` |
| 테스트 | `HousingApplicationRecordRulesTest`(규칙, 목 객체), `HousingApplicationRecordIntegrationTest`(실제 DB·보안 필터), `OpenApiDocumentationTest` 경로 수 48 → 49 |
| 문서 | API 명세 B2·B3·B10·B11과 변경 이력, 「B2~B13 구현 전 맞출 것」 종료 표현 행, `domain/README.md`, 계획서 결정 6·7 |

## 3. 코드

- **경로·응답**: `POST /api/me/housing-applications`(B10), `POST /api/me/housing-applications/manual`(B11), 201. 두 응답은 같은 record이고 해당 없는 칸은 `null`이다. 응답에 `completed`·`terminationReason`을 더했다.
- **종료 표현**: `status`는 진행 상태 7개 enum이라 `CLOSED`는 400(`MALFORMED_REQUEST`)이다. `terminationReason`이 있으면 `is_completed = true`로 저장한다. DB CHECK(`termination_reason`은 완료 기록에만)와 같은 규칙이다.
- **칸별 답 검사**: 요청 DTO는 값을 그대로 받고, `RecordAnswer.of`가 입력 상태와 값·출처가 맞는지 본다. 칸을 빼면 `NOT_PROVIDED`다. 역직렬화 단계에서 막으면 `MALFORMED_REQUEST`가 되므로 검사를 도메인 팩터리로 옮겨 `VALIDATION_FAILED`로 답한다.
- **선택지 검사**: 공고 현재 버전의 B9 데이터(`findChoices`)를 다시 읽어 확인한다. 화면이 받은 B9와 등록 사이에 정정공고가 나면 409다.
- **신청 구분 정하기(결정 6)**: 명세 초안은 「두 칸이 모두 ANSWERED일 때만」이었다. 그러면 신청 구분이 하나인 공고(제주 샘플)는 B9가 두 칸을 숨겨 FE가 `NOT_PROVIDED`로 보내므로 `trackId`가 늘 비게 된다. 그래서 숨긴 칸(공고에 값이 하나뿐)은 그 값으로 보고, 두 칸으로 못 정하면 고른 선정순위의 신청 구분을 쓴다. `UNKNOWN`은 정하지 않는다. 같은 짝이 여럿이면 정하지 않는다.
- **저장 모양**: `answers_json`과 B3 `answers`, B10 응답 `answers`가 같은 `ApplicationAnswers`다. 선정순위는 `{rank, conditionId, optionId}`로 풀어 둔다. `optionId`는 B3 명세대로 수정 화면(B12)이 고른 값을 채울 때 쓴다. 빈 칸은 `@JsonInclude(NON_NULL)`로 뺀다.
- **고정 기록**: 등록 당시 값을 저장하고 프로필을 다시 읽지 않는다. 입력 버전을 올리지 않고 판정을 돌리지 않는다. A6 내 신청 구분도 바꾸지 않는다. 같은 공고를 여러 번 등록할 수 있다.
- **B11**: 공고명·공급기관·링크의 앞뒤 공백을 지우고, 빈 공급기관·링크는 `null`이다. 링크는 `URI`로 읽어 스킴이 http·https이고 호스트가 있어야 한다(`javascript:`·`ftp:`·스킴 없는 주소 400). 길이는 공고명 200·공급기관 100·링크 2048자로 막았다.
- **B2·B3(결정 7)**: `priorityCategory`(`answerState`·`rank`)도 저장한 답에서 채운다. 직접 입력 기록과 -310 전 기록은 `null` 그대로다.
- **가독성**: 등록 규칙은 서비스의 private 메서드(`findTrack` → `findPriority` → `findApplyTrackId`) 순서로 읽히게 나눴다. 칸 하나의 규칙은 `RecordAnswer`에만 둔다. INSERT는 SQL 하나를 두 메서드가 같은 파라미터 이름으로 채운다. 한계: 서비스가 B9 서비스의 package-private 메서드에 기대므로, B9 선택지 규칙이 바뀌면 등록도 함께 바뀐다(의도한 공유).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*HousingApplicationRecord*' --tests '*OpenApiDocumentationTest' --tests '*MyApplication*' --tests '*HousingApplicationForm*' --tests '*FlywayMigrationTest*'` | 52개 중 1개 실패(통합 테스트의 B2 필드 이름 `title` → `noticeTitle` 오타). 고친 뒤 `*HousingApplicationRecord*` 통과 |
| `./gradlew build`(1회차, `optionId` 추가 뒤) | `:test` 실패. 출력을 실패 줄만 걸러 받아 어느 테스트인지 남지 않았다 |
| `./gradlew test`(코드 그대로 다시) | 통과 |
| `./gradlew build`(코드 그대로 다시) | 통과. 테스트 107개 클래스 1079개, 실패 0·건너뜀 0. checkstyle·NullAway(compileJava) 통과 |

- 1회차 실패: 코드를 바꾸지 않고 다시 돌려 두 번 통과했다. 같은 시각에 로컬 `bootTestRun`(포트 28080)이 Docker DB를 쓰고 있어 컨테이너 자원 경합으로 보이지만 원인은 확인하지 못했다. MR 파이프라인 `be-check`에서 다시 확인한다.

통합 테스트가 본 경우: 공고 연결 등록 → DB 행(`apply_track_id`·`answers_json`) → B2 목록·B3 상세 반영, `UNKNOWN`과 `NOT_PROVIDED`가 따로 저장됨, 입력 버전 그대로, 종료 사유 등록 → 종료 목록(`scope=CLOSED`), 같은 공고 재등록, 없는 공고 404, 없는 선택지 409, 상태·값 불일치 400, 상태 없음 400, `status: CLOSED` 400, 직접 입력 등록 → B3·B2, 빈 공고명·`javascript:` 링크 400, 토큰 없음 401. 규칙 테스트는 신청 구분이 여럿인 공고에서 두 칸으로 정하기, 모름이면 안 정하기, 숨긴 칸, 선정순위로 정하기, 다른 신청 구분의 선정순위 400, 정정으로 사라진 값 409, 링크 형식을 본다.

- 생략·실행 불가 항목과 이유: `bootTestRun` + Postman 수동 확인은 아직 하지 않았다. 같은 흐름을 MockMvc 통합 테스트가 실제 DB·보안 필터로 본다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `9a295fc`에서 분리한 뒤 push 전에 `f9c838e`로 rebase했다(충돌 없음). rebase한 코드로 `./gradlew build` 통과(테스트 1079개, 실패 0).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(Postman 수동 확인은 선택).
- 남은 작업·위험
  - **DB 변경**: 새 칼럼 1개. 머지 전 DB 담당 승인이 필요하다(계획서 결정 2).
  - **FE(-207)**: 요청을 `{noticeId, answers, status, terminationReason}`·`{name, agency, url, status, terminationReason}`로 바꿔야 한다. FE의 `statusChoice: {kind: 'TERMINATED', reason}`은 `status: UNKNOWN` + `terminationReason`이다. 응답 `RecordCreatedResponse`는 `applicationId`만 쓰므로 그대로 동작한다.
  - **판정 연계(-242)**: 판정이 신청 기록을 읽게 되면 입력 버전 처리를 그때 정한다.
- 전달 상태: 커밋·push 후 develop 대상 MR. 머지 전 DB 담당 승인과 CI(`be-check`) 통과가 필요하다. 머지는 사람이 한다.
