# S15P31A303-243 — 다음 할 일·전체 일정 API

## 티켓·완료 기준

- 티켓: [S15P31A303-243](https://ssafy.atlassian.net/browse/S15P31A303-243), 11/06 `진행 중`으로 바꿈.
- 브랜치: `feat/S15P31A303-243-next-tasks-schedule` (11/06 `origin/develop`에서 분리, 11/08 f3a9056으로 rebase).
- 크기: 큼. 새 공개 API, notice·housingapplication·preparation 세 모듈에 걸친 조회, 명세 추가.
- 완료 기준(Jira 11/06 본문):
  - [ ] 07-6 다음 할 일 API (상태별·당첨 먼저 「서류 제출」 할 일·출처 라벨·추출 실패 처리·미선택 안내)
  - [ ] 07-6 전체 일정 API (날짜 상태 문구·정정 반영)
  - [ ] 새 API를 FE-BE API 명세에 더하고 저장소 명세 갱신
  - [ ] 테스트 작성·통과, 07-6 할 일·일정이 실 API로 동작

## 명세 재점검 (11/06)

- Drive 사본 「FE-BE API 명세서(11/02)」(Notion 11/05 16:28 수정)에도 S2-C API는 없다. 「신청 관리 호출 구성」이 「다음 행동·일정 계산(S2-C)은 이 범위가 아니다」라고 적고 있다.
- **번호**: 저장소 명세에서 B14·B15는 중복신청 안내(-377·-376), B16은 서류 체크 저장(-253, 11/08 머지)이 쓴다. 새 API는 **B17**이다. Jira 본문의 「B14부터」는 「B17부터」로 고친다(확인 후).
- 그대로 맞춰 쓸 기존 계약: B3 상세(`status`·`statusFlow`·`track`·`submissions`), A16 공고 일정(-299), B4 상태 변경·B5 제출 기록·B6 제출 취소(-186), -379 `CustomTaskService.findTasks`, B2 `nextSchedule`의 `NextScheduleRule`(-252), -254 달력의 출처 값 `NOTICE`·`CUSTOM`, -253의 서류 단계 `DocumentStage`.

### 최신화 재점검 (11/08, `origin/develop` f3a9056으로 rebase)

11/06 13e0ec2 뒤로 150여 커밋이 들어왔다. 충돌은 없었다. 이 작업에 걸리는 것만 적는다.

| 들어온 것 | 이 작업에 미치는 영향 | 계획서 반영 |
| --- | --- | --- |
| -253 서류 체크 저장(B16) | B16 번호를 썼다. `preparation/domain/DocumentStage`(APPLY·REVIEW·CONTRACT·AFTER_HOUSING)가 생겼다 | 새 API를 **B17**로. 응답 `documentStage`는 이 enum 값을 쓴다 |
| -186 B4·B5·B6 구현 | 상태·제출 기록을 API로 바꿀 수 있다. 종료는 `CLOSED`로 저장하지 않고 `is_completed`+종료 사유로 둔다(ADR 0008). 명세 B5에 「당첨 먼저 공고의 할 일 체크(결정 67)는 S2-C에서 같은 기록을 쓴다」가 들어왔다 | 종료 판단은 `RecordedCard.completed()`. 통합 테스트는 DB 직접 수정 대신 B4·B5로 상태·제출 기록을 만든다. 「서류 제출」 완료 = B5 `REVIEW` 기록은 그대로 |
| -436 `notice` 이전 완료 | `NoticeQuery` → `NoticeQueryRepository`, `notice`가 배치 검사 적용 모듈에 들었다. 조회 결과 타입은 계약 안 중첩 record나 옆 파일에 둔다(backend/AGENTS.md) | 새 `NoticeActionQueryRepository`가 같은 규칙이라 그대로. 결과 record는 계약 안에 중첩 |
| -310·-242 등록·수정·삭제 | `RecordedCard`에 `answers` 칸이 늘었다. 읽기만 하는 이 작업과 겹치지 않는다 | 없음 |
| -367·-368 정정 묶기 | `NoticeVersion.corrected()`가 AI 정정 표시도 본다. 현재 버전만 읽는 방식은 그대로다 | 없음 |
| 마이그레이션 3개(등록 답·SH 공급 유형·단지 위치) | `procedure_guidance`·`document_submission_fact`는 안 바뀌었다 | 없음 |

- 패키지 배치 규칙(ADR 0014~0016)은 11/06 반영 그대로다. 응답 DTO는 `application/dto/response`, 업무 예외는 `application/exception`, HTTP 계약·OpenAPI 예시는 `presentation/api`, DB 읽기 전용 조회는 `application` 루트의 `*QueryRepository` interface + `infrastructure`의 `Jdbc*QueryRepository`다. OpenAPI 애너테이션은 `presentation/api`·`presentation/dto`에만 둔다.
- 화면 이름 금지(네이밍 7절): `application`·`domain`·`infrastructure`의 타입 이름에 07-6 같은 화면 이름을 쓰지 않는다. `NextTask*`는 하는 일 이름이라 그대로 쓴다.
- **-187과의 경계**: -253 명세가 「단계 매핑과 선별 결과는 -187에 있다」고 적었다. 상태 → 현재 서류 단계 매핑은 -187(이가은, `진행 중`)이 만든다. B17은 그 매핑을 만들지 않고, `DOC_SUBMIT` 할 일에만 `REVIEW`를 붙인다(PRE-06 매핑표: 서류제출 대상은 언제나 심사 단계). -187이 먼저 머지되면 그 규칙을 가져다 쓴다.
- **-313과의 경계**: 명세 B4에 「S2-C가 붙으면 07-5 상태 확인 안내도 여기서 해소한다」가 있다. 확인 건 해소는 -313(내 티켓, 다음 작업)의 일이다. B17은 읽기 전용이라 손대지 않는다.
- 관련 티켓 상태(11/08): -186·-242·-310·-253 `완료`, -187 `진행 중`, -382·-378·-313·-324 `해야 할 일`, -436 `진행 중`(담당자 없음, `housingapplication`·`judgment` 이전 남음).

## 왜 필요한가

07-6 신청 상세에서 「현재 상태 → 바로 다음 할 일 → 기한 → 전체 일정」 순서로 준비할 일을 보여 줘야 한다(통합 요구사항 5.3, PRE-01·04·06). 지금은 공고 행동(`housing.procedure_guidance`)을 읽는 백엔드 코드가 없고, 상태별 안내와 직접 추가 할 일을 합쳐 주는 API도 없다.

## 설계 선택 — 추천안으로 진행하려면 확인만 해 주세요

| # | 정할 것 | 선택지 | 추천 | 이유 |
| --- | --- | --- | --- | --- |
| 1 | 전체 일정 API | ① A16 `GET /notices/{noticeId}/schedule?trackId=`을 07-6에서 그대로 쓴다(새 API 없음) ② 신청 기록용 일정 API를 따로 만든다 | ① | A16이 이미 현재 공고 버전만·기재 순서·`dateStatus`·원문에 없는 날짜 금지를 지킨다. 정정되면 현재 버전만 읽으니 옛 일정은 자연히 빠진다. 같은 조회를 또 짜지 않는다(Jira 경계). 명세에 「07-6은 B3의 `noticeId`·`track.trackId`로 A16을 부르고, FIXED 일정의 D-n은 FE가 `asOf`로 만든다」만 더한다 |
| 2 | 코드 위치 | ① 전부 `preparation` 모듈(254 달력과 같은 자리) ② 규칙·조회는 `housingapplication`, 직접 할 일 합치기만 `preparation` | ① | 직접 할 일(`CustomTaskService`)이 `preparation`에 있다. 모듈 순서상 `preparation`만 신청 기록·공고·직접 할 일을 모두 읽을 수 있다. 254와 같은 방식이라 읽기 쉽다. 공고 행동 읽기만 규칙대로 `notice` 모듈의 새 조회 계약 `NoticeActionQueryRepository`로 둔다(ADR 0015) |
| 3 | 공고 행동을 어느 상태에 붙일지 | ① 행동 종류(`action_kind`) × 신청 흐름(`statusFlow`) 고정 표 ② 추출의 `apply_status` 원문(「서류제출 대상자」 같은 자유 문구) 키워드 매칭 ③ AI에 상태 코드 추출 요청 | ① | `apply_status`는 코드가 아니라 원문이라 매칭이 흔들린다. ③은 추출 변경이라 범위 밖이다. 표는 아래 「상태별 할 일」 |
| 4 | `OTHER` 공고 행동 | ① 「펼쳐 보기」 목록에만 두고 「바로 다음 할 일」 후보로 쓰지 않는다 ② 버린다 | ① | 공고에 있는 절차라 버리면 안내가 빠진다. 어느 상태의 일인지 모르니 맨 앞에 두지 않는다 |
| 5 | 직접 추가 할 일 범위 | ① 이 신청 기록에 연결한 CUSTOM만 ② 회원의 모든 CUSTOM | ① | 07-6은 신청 하나의 상세다. 연결하지 않은 할 일은 07-2 달력(-254)에서 보인다 |
| 6 | 물색·권리분석 같은 공고 할 일의 완료 표시 | ① `completed: null`(체크 저장 기능 없음) ② 늘 `false` | ① | 저장 API가 아직 없다(Jira 「이 티켓에서 뺀 것」). `false`면 「안 했다」로 읽힌다. `DOC_SUBMIT`은 제출 기록, CUSTOM은 자기 완료 값으로 채운다 |
| 7 | 화면 문장 | ① BE는 상태 안내 코드·값만, 문장은 FE ② BE가 문장까지 | ① | 중복신청 안내와 같은 원칙(ADR 0013, 명세 「화면 문장은 FE가 생성한다」) |
| 8 | 미선택 안내 | ① 신청 구분(`trackId`)이 없고, 그 공고에 신청 구분별 일정·행동이 있을 때만 `trackNeeded: true`. 입력은 B12 수정으로 연결. 모집단위로 갈리는 일정은 A16이 모집 구분과 함께 모두 보인다 ② 모집단위까지 묻는다 | ① | B9가 1차에서 모집단위·주택형을 받지 않는다. ②는 B9·B10 변경이 필요하다 |

## 상태별 할 일 — 선택 3의 표

`guide`는 상태 안내 코드, `due`는 `NextScheduleRule`로 고른 기한이다(B2 `nextSchedule`과 같은 규칙).

| 신청 상태·제출 기록 | 흐름 | `guide` | 「바로 다음」에 붙는 공고 행동 |
| --- | --- | --- | --- |
| 신청 완료(`SUBMITTED`) | `STANDARD` | `WAIT_DOC_TARGET_ANNOUNCE` | 없음 |
| 신청 완료 | `STANDARD_NO_DOC_TARGET`·`HOUSING_SEARCH`·`null`(직접 입력·공급 틀 미상, 구현 중 추가) | `WAIT_RESULT_ANNOUNCE` | 없음 |
| 서류제출 대상(`DOCUMENT_TARGET`)·제출 전 | `STANDARD` | `SUBMIT_DOCUMENTS` | `DOC_SUBMIT` (+ 서류 카드 자리 `documentStage: REVIEW`) |
| 서류제출 대상·제출했어요 | `STANDARD` | `WAIT_RESULT_ANNOUNCE` | 없음(`DOC_SUBMIT`은 완료로 표시) |
| 당첨(`SELECTED`)·제출 전, 당첨 먼저 공고에 `DOC_SUBMIT` 일정이 당첨 발표 뒤에 있음 | `STANDARD_NO_DOC_TARGET` | `SUBMIT_DOCUMENTS` | `DOC_SUBMIT` 「서류 제출」. 체크 = B5 `REVIEW`, 해제 = B6(결정 67, -186 구현됨) |
| 당첨(그 밖) | 단지형·호별형 | `SELECT_HOUSE_AND_CONTRACT` | `HOUSE_SELECT`·`CONTRACT_NOTICE` |
| 예비입주자(`RESERVE`) | 단지형·호별형 | `WAIT_RESERVE_TURN` | `HOUSE_SELECT`·`CONTRACT_NOTICE`(「순번 도래 시」) |
| 입주대상자 선정(`HOUSING_SELECTED`) | `HOUSING_SEARCH` | `SEARCH_HOUSE` | `HOUSE_SEARCH`·`RIGHTS_ANALYSIS_REQUEST`·`CONTRACT_NOTICE` |
| 계약 완료(`CONTRACTED`) | 모두 | `CONTRACTED` | 없음(계약 관련 할 일 종료) |
| 현재 상태 모름(`UNKNOWN`) | 모두 | `REGISTER_STATUS` | 없음 |
| 종료 기록(`is_completed`, 계약 완료 종료 포함) | — | `CLOSED` | 없음. 직접 할 일만 |
| 직접 입력(공고 미연결) | `null` | 상태 코드대로, `noticeLinked: false` | 없음. 공고 일정·행동 없이 직접 할 일만 |

- 순번 도래·물색·권리분석 체크로 상태를 바꾸지 않는다. 읽기 전용 API라 상태를 쓰지 않는다.
- `MOVE_IN_WAIT_NOTICE`(입주 대기)는 이번에 쓰지 않는다(명세: 대기자 모집 미지원).
- 제출했어요(`REVIEW`)가 있으면 `due`에서 `DOC_SUBMIT`을 건너뛰고 다음 발표일을 고른다. B2 `nextSchedule`은 제출 기록을 보지 않아서 이 경우 둘이 다를 수 있다 → 「열린 질문 2」.

## API 초안 — B17

```text
GET /me/housing-applications/{applicationId}/next-tasks
```

```json
{
  "asOf": "2026-11-06T10:00:00+09:00",
  "applicationId": "1024",
  "noticeLinked": true,
  "status": "DOCUMENT_TARGET",
  "statusFlow": "STANDARD",
  "guide": "SUBMIT_DOCUMENTS",
  "due": { "event": "DOC_SUBMIT", "point": "END", "sourceLabel": "서류제출", "dateStatus": "FIXED", "date": "2026-11-12", "time": "17:00" },
  "trackNeeded": false,
  "tasks": [
    {
      "taskKey": "NOTICE:NA-3",
      "source": "NOTICE",
      "actionKind": "DOC_SUBMIT",
      "title": "서류제출대상자 서류 제출",
      "methodText": "청약플러스 온라인 서류 제출",
      "due": { "dateStatus": "FIXED", "point": "END", "date": "2026-11-12", "time": "17:00" },
      "verified": true,
      "documentStage": "REVIEW",
      "current": true,
      "completed": false,
      "taskId": null,
      "memo": null
    },
    {
      "taskKey": "CUSTOM:12",
      "source": "CUSTOM",
      "actionKind": null,
      "title": "주민센터 들르기",
      "methodText": null,
      "due": { "dateStatus": "FIXED", "point": null, "date": "2026-11-08", "time": null },
      "verified": true,
      "documentStage": null,
      "current": false,
      "completed": false,
      "taskId": "12",
      "memo": "등본 2부"
    }
  ]
}
```

- 정렬: 지금 상태의 공고 행동(`current: true`, 기재 순서) → 미완료 직접 할 일(기한 순, 기한 없음은 뒤) → 그 밖 공고 행동(기재 순서) → 완료한 직접 할 일. FE는 첫 항목을 「바로 다음 할 일」로, 나머지를 「펼쳐 보기」로 쓴다.
- `verified: false`: 추출 검증 실패지만 근거는 있는 행동(결정 59). `due`·`methodText`는 `null`로 내리고, FE는 「공고 원문에서 확인」과 기존 「공고 원문 보기」(A14·A9)를 붙인다. 근거 없음(`NO_EVIDENCE`)은 목록에서 뺀다.
- 서류 카드 값(n/m·서류 단계 근거·마감)은 -382가 내린다. 이 API는 `documentStage`(-253의 `DocumentStage` 값)로 자리만 알린다. 상태별 현재 단계 매핑은 -187 몫이다.
- 신청 구분별 행동은 기록한 `trackId`와 같거나 공통(`null`)일 때만 넣는다. `trackId`가 없으면 공통 행동만 넣고 `trackNeeded`를 판단한다.
- 정정: 현재 공고 버전·공개 규칙 차수의 행동·일정만 읽는다. 공고가 `CANCELLED`면 공고 행동·기한을 빼고 직접 할 일만 남긴다(-254와 같은 기준).
- 오류: 없는 기록·남의 기록·숫자가 아닌 id는 `404 APPLICATION_NOT_FOUND`(B3과 같음), 미인증 `401`.
- 필드 이름은 구현 중 바뀔 수 있다. 바뀌면 이 계획서와 명세를 같이 고친다.

## 할 일 — 파일 단위

`notice` 모듈 — 공고 행동 읽기(새 코드라 ADR 0015 이름·위치):

- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeActionQueryRepository.java`(새 interface): `findActions(noticeVersionId, ruleRevision)`와 계약 안 중첩 결과 record `NoticeAction`. 기재 순서대로, 행동 종류·신청 구분 외부 id·기한 일정 외부 id·방법 원문·원문 이름·검증 상태·실패 사유를 담는다.
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/JdbcNoticeActionQueryRepository.java`(새): `housing.procedure_guidance`를 `housing_application_category`(신청 구분)·`notice_schedule`(기한 일정)의 외부 id와 함께 `JdbcClient`로 읽는다. 검증 상태·사유는 `payload_json`에서 읽고, 실제 적재 행의 키를 구현 첫 단계에서 확인한다. 기존 `NoticeQueryRepository`·`JdbcNoticeQueryRepository`는 건드리지 않는다.

`housingapplication` 모듈 — 기한 규칙:

- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/NextScheduleRule.java`: 제출한 단계를 받아 `DOC_SUBMIT`을 건너뛰는 오버로드만 더한다. B2가 쓰는 기존 메서드의 동작은 바꾸지 않는다. 기간이면 끝 날짜를 보이는 표시 규칙을 다른 모듈이 쓸 수 있게 필요한 만큼만 공개한다.

`preparation` 모듈(-436 적용 모듈) — B17:

- `backend/src/main/java/com/oinkoink/domain/preparation/domain/NextTaskGuide.java`(새, 구현 중 추가): 안내 코드 enum.
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/NextTaskRule.java`(새): 위 「상태별 할 일」 표를 순수 함수로 둔다. 입력은 상태·종료 여부·흐름·제출 단계·일정·공고 행동·기록한 신청 구분·오늘, 출력은 `guide`·`due`·공고 할 일 목록·`trackNeeded`.
- `backend/src/main/java/com/oinkoink/domain/preparation/application/NextTaskService.java`(새): `ApplicationCardQuery.findCard`, `NoticeQueryRepository.findCurrentVersion/findSchedule`, `NoticeActionQueryRepository.findActions`, `ApplicationFlowRule.decide`, `DocumentSubmissionQuery.findSubmissions`, `CustomTaskService.findTasks`를 조합하고 정렬한다. 시각은 주입한 `Clock`. 조회와 변경을 나누지 않으므로 `*QueryService`가 아니라 `*Service`다.
- `backend/src/main/java/com/oinkoink/domain/preparation/application/dto/response/NextTaskResponse.java`(새): B17 응답(ADR 0016). OpenAPI 애너테이션 없이 Jackson 애너테이션만.
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/api/NextTaskApi.java`·`NextTaskExamples.java`(새): `GET /api/me/housing-applications/{applicationId}/next-tasks` HTTP 계약과 OpenAPI 문서·예시.
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/NextTaskController.java`(새): `NextTaskApi` 구현. 인증 회원 id와 경로의 `applicationId`만 꺼내 서비스에 넘긴다(요청 DTO 없음, ADR 0014).
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/NextTaskExceptionHandler.java`(새): 이 Controller 한정으로 `ApplicationNotFoundException`을 `404 APPLICATION_NOT_FOUND`로. `CustomTaskExceptionHandler`와 같은 방식이고 `@ResponseStatus` 대신 `ResponseEntity`를 쓴다.

테스트:

- `backend/src/test/java/com/oinkoink/domain/preparation/`: `NextTaskRuleTest`(표의 모든 행), `NextTaskControllerTest`(인증·404·응답 모양), `NextTaskIntegrationTest`(Testcontainers DB로 행동 읽기·정정·직접 할 일 유지·제출 기록).
- `backend/src/test/java/com/oinkoink/domain/notice/`: `JdbcNoticeActionQueryRepository` 통합 테스트(기재 순서, 신청 구분·기한 일정 id, 검증 상태·사유, 다른 버전·차수 제외). 통합 테스트 하나에 합칠 수 있으면 합친다.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/domain/NextScheduleRuleTest.java`: 새 오버로드와 기존 동작 회귀.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: 늘어난 경로 수·경로 존재.
- `PackagePlacementRulesTest`·`DependencyRulesTest`는 고치지 않고 통과만 확인한다.
- `backend/src/test/resources/preparation/next-task-fixture.sql`(새, 구현 중 추가): N-M08에 규칙 차수 1을 만들어 공고 행동 행을 넣는다. 공개한 차수에는 추출 행을 더할 수 없다(`guard_extracted_row`).
- `backend/src/main/java/com/oinkoink/domain/README.md`: `preparation` 행에 다음 할 일(B17)을 더한다. `notice/README.md`에 새 조회 계약을 적는다(구현 중 추가).
- `docs/api/notice-analysis-api.md`: 전체 엔드포인트 표·「신청 관리 호출 구성」에 B17과 07-6의 A16 사용법, B17 절(B16 서류 체크 저장 뒤), A16 절에 07-6 D-n 규칙, 변경 이력.
- `docs/result/backend/S15P31A303-243-next-tasks-schedule.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 규칙 단위 테스트 → 표의 상태·흐름별 `guide`·`due`·`current` 행동, 당첨 먼저 「서류 제출」의 완료 = `REVIEW` 제출 기록, 제출 후 `due`가 발표일로 넘어감, `OTHER` 비현재, `NO_EVIDENCE` 제외·`UNRESOLVED`는 날짜 없이, `MOVE_IN_WAIT_NOTICE` 제외, 신청 구분 걸러내기와 `trackNeeded`, TBD·개별 안내에 날짜를 만들지 않음.
- HTTP 테스트 → 미인증 401, 남의 기록·없는 기록·숫자 아닌 id 404, 응답 모양.
- DB 통합 테스트 → 정정 공고에서 옛 버전 행동·일정 제외, 직접 할 일은 정정 뒤에도 그대로, 다른 신청에 연결한 할 일 제외, 제출 기록 반영, `CANCELLED` 공고, 직접 입력 기록, B4로 상태를 바꾸거나 B5로 제출 기록을 남긴 뒤 다시 조회하면 새 기준, B4 종료 뒤 `CLOSED`.
- 전체 검사 → `backend`에서 `.\gradlew.bat build` 1회. Docker Desktop이 켜져 있어야 한다. 실패·실행 불가는 그대로 기록한다.
- 07-6 「실 API로 동작」 → FE 연동은 -324(조은진)라서 이 티켓에서는 로컬 서버 curl로 B17·A16 응답까지 확인하고, 화면 연동 확인은 결과 문서에 남은 것으로 적는다.
- 문서 → 명세 예시·경로·링크, `git diff --check`, 가독성 검토(`docs/conventions/backend/readability.md`, `function-naming.md` 7절 포함).
- 커밋·MR 직전 → `git fetch origin`, `git rebase origin/develop`. `notice`는 11/08에 옮겨졌다. -436이 `housingapplication`을 옮기는 MR이 먼저 머지되면 `ApplicationCardQuery`·`DocumentSubmissionQuery`의 이름·경로가 바뀔 수 있다. -187이 먼저 머지되면 단계 매핑 규칙을 가져다 쓸지 다시 본다. 그때 import·이름을 따라 고치고 영향받는 검사를 다시 한다.

## 하지 않을 것

- 공고 할 일 완료 체크 저장 API(물색·권리분석 체크), 07-5 확인 건과 B4 뒤 해소(-313), 서류 카드 값(-382), 서류 목록·상태별 단계 매핑(-187), B4~B6 변경(-186 완료), FE 화면·연동(-324).
- B2 `nextSchedule` 동작 변경, 입주 대기(대기자 모집), 모집단위·주택형 입력 추가.
- DB 스키마 변경, 추출 변경, 무관한 리팩터링·의존성 추가.
- -436의 모듈 이전(`ApplicationCardQuery` 등 `housingapplication` 이름·위치 변경, `PackagePlacementRulesTest` 적용 모듈 추가).
- Notion 명세 직접 수정(저장소 명세만 고친다. Notion 반영은 사용자 몫).
- 기존 미추적 파일 3개(`backend/docs/profile-storage-b1.md`, `docs/plan/ai/S15P31A303-182-u4-judgment-cases.md`, `docs/plan/backend/draft-a9-download-filename.md`) 변경·stage.
- 승인 없는 커밋·push·MR, AI 머지, 실제 머지 전 Jira 완료 처리.

## 열린 질문

1. 위 「설계 선택」 8개를 추천안대로 갈지.
2. 제출했어요 뒤 기한: B17은 제출 기록을 보고 `DOC_SUBMIT`을 건너뛰지만 B2 `nextSchedule`(-252, 이가은)은 보지 않는다. 이번엔 B17만 반영하고 차이를 명세에 적은 뒤 이가은 님과 맞출지, B2도 같이 고칠지.
3. Jira -243 본문의 「B14부터」를 「B17부터」로 고쳐도 될지.
