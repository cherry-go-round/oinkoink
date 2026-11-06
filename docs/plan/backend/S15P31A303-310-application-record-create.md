# S15P31A303-310 — [BE][APP] 공고 연결·직접 입력 신청 기록 등록 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-310
- 브랜치: `feat/S15P31A303-310-application-record-create` (origin/develop `9a295fc`에서 분리)
- 기준 명세: `docs/api/notice-analysis-api.md` B10·B11, 「B2~B13 구현 전 맞출 것」
- 완료 기준(티켓):
  - [ ] B10 공고 연결 등록 API(칸별 `answerState` 저장, `trackId` 결정, 선정순위·신청 구분 불일치 400)
  - [ ] B11 직접 입력 등록 API(`manualNotice` 저장, URL 형식 검증)
  - [ ] 종료 상태 등록 지원(-375 계약으로), 같은 공고 재등록 허용
  - [ ] 저장 후 B2 내 신청 목록·B3 상세에 반영(`source`로 연결·직접 입력 구분)
  - [ ] 테스트: 공고 연결 / 직접 입력 / `UNKNOWN`·`NOT_PROVIDED` 구분 / 선택지 불일치 400 / 없는 공고 404 / 상태 `UNKNOWN`·종료 / 미인증 401

## 왜 필요한가

FE 등록 화면(-205)은 만들어졌지만 저장 API가 없다. FE `features/applicationRecord/api.ts`에는 「-310에서 확정한 B10·B11 요청 모양으로 바꾼다(-207)」는 TODO가 있다. 명세 B10·B11은 -375(ADR 0008)가 `CLOSED` 상태를 없애기 전 계약이라, 종료 표현을 맞춰 확정해야 한다. B3의 `answers`는 「저장 칸이 생기기 전(-310)까지 null」로 비어 있다.

## 지금 코드·DB (develop `9a295fc`)

- `housing_application_record`
  - 이미 있음: `registration_kind`(LINKED·MANUAL), `notice_id`·`notice_version_id`·`rule_revision`(LINKED 필수), `apply_track_id`, `manual_notice_name`, `manual_metadata_json`(agency·url), `current_status`(7개, `CLOSED` 없음), `is_completed`, `termination_reason`(완료일 때만)
  - 칸별 답(신청자 유형·공급구분·선정순위의 값·입력 상태·출처)을 저장할 칼럼이 없다. `actual_target_json`은 「실제 신청 대상(모집단위·주택형)」 칸이라 v0.3에서 뺀 정보와 의미가 다르다
- B9(`HousingApplicationFormService`, -241)
  - 공고의 신청 구분 목록 `tracks[]{trackId, applicantType, supplyClass}`와 선정순위 선택지 `priorityCategoryOptions[]{optionId = "{trackId}:{conditionId}", trackId, rank…}`를 이미 만든다
  - B10은 같은 데이터로 검사한다
- 조회 B2·B3(-252)은 `completed`·`terminationReason`·`source`로 읽는다
- 판정은 신청 기록을 아직 읽지 않는다(`MemberProfileSnapshotReader` 「records는 -242 전이라 비어 있다」). B10 명세도 「신청 기록은 판정 입력 정보가 아니다」라 입력 버전을 올리지 않는다

## 계약 (명세 B10·B11을 이렇게 고친다)

### 종료 표현 (-375에 맞춤, 열린 질문 1)

요청에서 `status: CLOSED`를 없앤다. 아래처럼 받는다.

| 필드 | 설명 |
| --- | --- |
| `status` | 필수. `SUBMITTED`·`DOCUMENT_TARGET`·`SELECTED`·`RESERVE`·`HOUSING_SELECTED`·`CONTRACTED`·`UNKNOWN`. 종료한 기록은 마지막 진행 상태, 모르면 `UNKNOWN` |
| `terminationReason` | 선택. `NOT_SELECTED`·`WITHDRAWN`·`OTHER`. 보내면 종료 목록 기록(`is_completed = true`)으로 저장한다 |

- FE의 `{kind: 'TERMINATED', reason}`은 `status: UNKNOWN` + `terminationReason: reason`으로 보낸다(-207)
- 「계약 완료로 종료」는 등록에서 받지 않는다. `CONTRACTED`로 등록한 뒤 B4(-186)의 「종료 목록으로 옮기기」로 한다
- 응답에 `completed`·`terminationReason`을 더한다(B2·B3과 같은 이름)

### 칸별 답 저장 칸 (열린 질문 2)

`housing_application_record`에 `answers_json jsonb`(객체, NULL이면 직접 입력)를 더한다. 새 마이그레이션 1개로 칼럼, CHECK(객체), COMMENT를 넣는다. 모양은 아래와 같고 B3 `answers`가 이 칸을 그대로 읽는다.

```json
{
  "applicantType":    { "answerState": "ANSWERED", "value": "YOUTH",   "basis": "ASSESSMENT" },
  "supplyClass":      { "answerState": "UNKNOWN" },
  "priorityCategory": { "answerState": "NOT_PROVIDED" }
}
```

선정순위는 `optionId` 대신 `{rank, conditionId}`로 풀어 저장한다(응답과 같은 모양). `optionId`의 `trackId` 부분은 `apply_track_id`로 남는다.

### B10 규칙

- `noticeId` → 현재 공고 버전·규칙 차수. 없으면 404 `NOTICE_NOT_FOUND`
- 칸을 안 보내면 `NOT_PROVIDED`. `UNKNOWN`·`NOT_PROVIDED`는 값을 채우지 않는다. `answerState`와 값이 안 맞으면 400 `VALIDATION_FAILED`
- 신청자 유형·공급구분이 모두 `ANSWERED`면 B9의 `tracks`에서 `trackId`를 찾아 `apply_track_id`(내부 BIGINT)로 저장하고, 아니면 `null`. 짝이 되는 신청 구분이 없으면 409 `OPTION_NOT_AVAILABLE`
- 선정순위 `optionId`가 B9 선택지에 없으면 409 `OPTION_NOT_AVAILABLE`(정정공고로 사라짐)
- 선정순위의 `trackId`가 위에서 찾은 `trackId`와 다르면 400 `VALIDATION_FAILED`
- 같은 공고 재등록은 막지 않는다. A6 내 신청 구분은 바꾸지 않는다

### B11 규칙

- `name` trim 후 빈 문자열이면 400. `agency`는 자유 문자열(빈 문자열은 `null`). `url`은 `http`·`https`만 받고 아니면 400
- `manual_notice_name`·`manual_metadata_json{agency, url}`에 저장한다

### 공통

- 201 응답, 판정 실행 없음, 입력 버전 올리지 않음
- `profileMismatch`(티켓에는 있고 명세 v0.3 응답에는 없음)는 넣지 않는다(열린 질문 3)

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V<시각>__add_application_record_answers.sql`: `answers_json` 칼럼·CHECK·COMMENT
- `domain/housingapplication/domain/…`(새 패키지 또는 기존 위치): 칸별 답 값 객체와 검사(`answerState`·값 일치, 선정순위 풀기)
- `domain/housingapplication/application/HousingApplicationRecordService.java`(새): B10·B11 저장. B9 데이터(신청 구분·선정순위 선택지)를 쓰려고 `HousingApplicationFormService`의 공고 데이터 읽기 부분을 함께 쓰는 메서드로 뽑는다(중복 최소화)
- `domain/housingapplication/infrastructure/JdbcHousingApplicationRecordWriter.java`(새): INSERT
- `domain/housingapplication/application/dto/request·response`(또는 기존 위치 규칙): 요청·응답 record
- `domain/housingapplication/presentation`: `HousingApplicationRecordApi`·`Controller`, 예외 처리(`NOTICE_NOT_FOUND`·`OPTION_NOT_AVAILABLE`)
- B3 읽기(`MyApplicationService`·카드 조회): `answers_json`을 `answers`로 내린다
- `DbRolePermissionTest`: 칼럼만 더하므로 변경 없음(표 추가 아님)
- 테스트: 통합(MockMvc + Testcontainers, 공고 픽스처). 완료 기준의 경우 전부와 B2·B3 반영, `OpenApiDocumentationTest` 경로 수·요약
- 문서: 명세 B10·B11 고침(종료 표현, `answers` 저장, 응답 `completed`), 「B2~B13 구현 전 맞출 것」의 -310 행, 변경 이력, `domain/README.md`, 결과 문서
- FE 요청 바꾸기는 -207 몫이라 하지 않고, MR에서 FE 담당에게 계약을 알린다

## 검증 — 단계 → 확인 방법

- `./gradlew build`(checkstyle·NullAway·전체 테스트, `FlywayMigrationTest`·`DependencyRulesTest` 포함)
- `bootTestRun` + Postman: B9로 선택지를 받아 B10 등록 → B2·B3에서 `answers`·`completed`·`source` 확인, B11 등록 → B2에서 직접 입력 카드 확인

## 하지 않을 것

- 신청 대상(모집단위·주택형), 07-4 전체 이력, 직접 입력 공고 파일, 중간 저장, 저장 전 중복신청 검토(v0.3에서 빠짐)
- 상태 변경·종료 목록 옮기기(B4, -186), 기록 수정·삭제(B7·B12·B13, -242)
- FE 연동(-207), 판정 입력에 신청 기록 반영(-242)

## 결정 (11/06 사용자: 「알맞게 해 줘」)

1. 종료 표현: 코드(-375)에 맞춰 `status` + `terminationReason`(있으면 `is_completed = true`). `status: CLOSED`는 받지 않는다
2. 칸별 답: `answers_json` JSON 칸 하나. 칸 세 개는 모든 공고에 같고, 고를 수 있는 값은 공고 버전마다 달라 서버가 B9 선택지로 검사한다. 공고 버전·규칙 차수·신청 구분은 기존 칸에 같이 남는다
3. `profileMismatch`: FE 타입에 없어 넣지 않는다
4. 입력 버전: 올리지 않는다. 신청 기록은 등록 당시 값으로 고정되고 프로필이 바뀌어도 바꾸지 않는다
5. 선정순위 값: FE와 같은 `answers.priorityCategory.value`(B9 `optionId`)로 받는다(명세의 `optionId` 칸 이름을 `value`로 고친다)
6. 신청 구분 정하기(구현 중 보완): 공고에 값이 하나뿐이라 B9가 숨긴 칸은 미입력이어도 그 값으로 본다(모름은 아님). 두 칸으로 못 정하면 고른 선정순위 선택지의 신청 구분을 쓴다. 같은 짝이 여럿이면 정하지 않는다. 신청 구분이 하나인 공고(제주)에서 칸이 모두 숨겨져도 `trackId`가 남게 하려는 것이다
7. B2·B3 `priorityCategory`(`answerState`·`rank`)도 저장한 칸별 답으로 채운다

## 결정 (2026-11-06 확인)

1. **종료 표현**: 계획대로 확정. `status`(진행 상태, 모르면 `UNKNOWN`) + `terminationReason`(있으면 종료 목록 기록), `status: CLOSED` 없앰
2. **칸별 답 저장**: `answers_json` 칼럼 추가 확정(머지 전 DB 담당 승인)
3. **`profileMismatch`**: 별도 선호 없음 → 넣지 않음(명세 v0.3·FE 타입 기준)
4. **입력 버전**: 등록 때 올리지 않음. -242에서 판정이 기록을 읽게 되면 그때 올린다
