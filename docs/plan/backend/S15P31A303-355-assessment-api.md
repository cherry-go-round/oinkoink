# S15P31A303-355 — 공고 판정 조회·실행 API (A1·A2)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-355
- 브랜치: `feat/S15P31A303-355-assessment-api`
- 완료 기준:
  - [ ] A1·A2 API가 명세 4장 응답 모양으로 동작
  - [ ] 신청 구분별 `assessmentId`가 나오고 A3·A4·A7에서 읽을 수 있는 형식임
  - [ ] 테스트 작성·통과, FE -325가 실 API로 판정 결과 표시

티켓 본문은 11/02 이름 변경 전이다. FE 판정 화면 코드는 11/02 이름으로 바뀌어 develop에 머지됐다(FE 공유 11/02). 이 계획은 지금 명세(`docs/api/notice-analysis-api.md`, 노션 최신본·-352 결정 반영)의 이름을 따른다: `/assessment`, `assessmentId`, `assessmentState`(`JUDGED`·`UPDATING`·`FAILED`·`NOT_SUPPORTED`·`NOT_EVALUATED`), `ASSESSMENT_NOT_FOUND`, `linkAction`.

## 왜 필요한가

FE는 -325에서 A1→A2 흐름으로 이미 연동했고(지금은 목 응답) 실 API가 없다. 지금 BE에는 공고 버전 id로 부르는 판정 API 하나(`GET /api/notices/{noticeVersionId}/judgment`, 화면 문장 포함)만 있다. 명세 4장 모양(코드·비교 재료만, 화면 문장은 FE)으로 A1·A2를 만든다.

## 설계

### 경로·인증

- `GET  /api/me/notices/{noticeId}/assessment` (A1), `POST` 같은 경로 (A2, Body 없음)
- 인증: JWT(-166). `/api/me/**`는 `SecurityConfig`의 공개 경로가 아니라 이미 인증이 필요하다. 회원은 토큰의 `memberId`로 찾는다. 토큰이 없으면 401(공통 진입점)
- `noticeId` = `notice.service_notice_id`(추출 계약의 공고 id). 판정에 쓰는 버전은 `notice.current_notice_version_id`. 없는 공고면 `404 NOTICE_NOT_FOUND`
- `trackId` = 판정 계약의 `apply_track_id`(`housing_application_category.source_apply_track_id`)

### A1 GET — 판정 API를 부르지 않음 (-352)

1. 프로필(`DevProfileStore`, 회원의 `kakao_subject`로 찾음) 또는 회원이 없으면 → 200 `NOT_EVALUATED`
2. 판정을 열지 않은 상품(`judgment_enabled` false) → 200 `NOT_SUPPORTED`
3. 판정 요청을 만들어 재사용 키(-236)로 기록을 찾음. 있으면 → 200 `JUDGED`·`CURRENT`
4. 없으면 → `404 ASSESSMENT_NOT_FOUND`

### A2 POST — 동기 판정 (-352)

1·2는 A1과 같다. 재사용할 기록이 있으면 판정 API를 부르지 않고 그 기록을 준다(같은 기준 POST 반복·동시 POST에서 중복 판정을 줄임). 없으면 판정 API를 부른다.

| 판정 API 결과 | 응답 |
| --- | --- |
| JUDGED | 기록 저장 → `JUDGED`·`CURRENT` |
| NOT_READY + 현재 버전의 최신 `notice_revision.processing_status` = `FAILED` | `FAILED` + `failureReason: ANALYSIS_FAILED`. 판정 API는 분석 실패도 NOT_READY로 답해서 BE가 가른다(노션 명세 A11 추가 확인, A1도 같은 구분) |
| 그 밖의 NOT_READY | `UPDATING`, `retryAfterSeconds` 30. 같은 공고의 이전 기록이 있으면 그 결과를 `PREVIOUS`로 |
| NOT_SUPPORTED | `NOT_SUPPORTED`, `tracks` 비움 |
| ERROR·요청 실패 | `FAILED` + `failureReason: REQUEST_FAILED`. 이전 기록이 있으면 `PREVIOUS`로 함께. HTTP는 200(지금 -249 동작 유지, 아래 열린 질문 3) |

최상위에 `failureReason`(`ANALYSIS_FAILED`·`REQUEST_FAILED`, `FAILED`일 때만, 그 밖에는 `null`)을 더한다. A11 목록 카드 `assessment.failureReason`과 같은 이름·값이다. 명세 4장 최상위 필드 표에 없어서 함께 고친다.

재사용·저장·이전 결과 찾기는 지금 `NoticeJudgmentService`의 -236 로직을 그대로 쓴다. 동시 POST로 기록이 두 건 생기는 건 허용한다(-352).

### 응답 조립

| 필드 | 출처 |
| --- | --- |
| `tracks[].trackId`·`applicantType`·`supplyClass`·`trackResult.applyUnit` | `housing_application_category`(판정 기록의 공고 버전·규칙 차수) |
| `idStatus` | 판정 응답 `identification.id_status` |
| `result`·`rank{state,value}` | 판정 응답 `tracks[].result`·`rank` |
| `eligibleUnitCount`·`totalUnitCount` | 판정 응답 `units[]`(모집단위별 결과)의 ELIGIBLE 수·전체 수. `units`가 비면 1개로 본다(결과가 ELIGIBLE이면 1/1, 아니면 0/1. 지금 -280의 `unitCountLabel`과 같은 규칙) |
| `allocation` | `supply_allocation`. 열린 질문 1 |
| `isMyTrack`·`defaultTrack` | 내 신청 구분 = `notice_specific_response.apply_track_id`(A6 -358이 쓸 자리, 지금은 비어 있을 수 있음). `MY_TRACK` → 없으면 `ELIGIBLE` 첫 신청 구분 `FIRST_MATCH` → 없으면 `ALL`(`trackId` = 첫 신청 구분). 판정 전·기록 없음이면 `defaultTrack: null` |
| `assessmentId` | `"{assessment_record_id}:{trackId}"`. 기록이 없으면 `null` |
| `trackResult.autoTransferTrackId` | 항상 `null`(-352. 추출이 ID를 채우면 후속) |
| `trackResult.blockingConditions[]` | `idStatus`가 `NO_MATCH`일 때만, 판정 응답 `identification.display`(-284)로 한 줄. `conditionId` = `"TYPE:{trackId}"`, `itemCode` = 신청자 유형이 명세 5장 목록에 있으면 그 값(예: `STUDENT`), 없으면 `OTHER_{신청자 유형}`, `subjectLabel`·`sourceLabel`·`target`·`comparison`은 display에서 |
| `trackResult.linkAction` | `NEED_USER_INFO`면 `{type: "INPUT", questionIds: []}`(질문 ID는 -309), 그 밖에는 `null` |

공통 비교 재료(`comparison`·`parts[]`, 명세 3장)는 판정 응답 display → 명세 모양 변환을 한 클래스(`ComparisonMapper`)에 둔다. -251(A3)·-356(A4)이 같이 쓴다. `threshold.ref.axes`의 축 이름은 camelCase로 바꾼다(`household_size` → `householdSize`). `baseDate`는 `{kind, date}`이며, `kind`는 판정 응답 `judged.base_dates`에서 그 날짜의 kind를 찾고, 못 찾으면 `NOTICE_DATE`다.

### Java 판정 계약 DTO (-284 반영)

`infrastructure/client/dto`에 -284 칸을 더한다: `Threshold.ref`(새 record `ThresholdRef`), `Display.field`·`agg`, `Identification.display`, `Condition.topicCode`. 판정 기록 JSON은 이 DTO로 직렬화해 저장하므로, 더하지 않으면 저장할 때 칸이 빠진다.

### notice 모듈 최소 조회 계약

신청 구분·공급 배정·공고 id 조회는 ai 스키마 조회라 `notice` 모듈 책임이다(`domain/README.md`: 판정 모듈의 임시 `JudgmentTargetReader`를 공용 조회 계층으로 키우지 않는다). -299(조회 계층 전체)는 순서상 뒤라, 이번에는 A1·A2에 필요한 조회만 `notice/application` 계약(`NoticeTrackQuery`)과 `notice/infrastructure` 구현(JdbcClient, 읽기 전용)으로 만든다. -299에서 이 계약을 키운다.

## 할 일 — 파일 단위

- `notice/application/NoticeTrackQuery.java`(인터페이스·결과 record), `notice/infrastructure/JdbcNoticeTrackQuery.java`: 공고 id → 현재 버전, 버전·규칙 차수의 신청 구분 목록, 신청 구분별 공급 배정 합계
- `judgment/infrastructure/client/dto/`: `ThresholdRef` 추가, `Threshold`·`Display`·`Identification`·`Condition`에 칸 추가
- `judgment/infrastructure/persistence/JudgmentTargetReader.java`: `findMemberById`(토큰 memberId → member_id·input_version·kakao_subject), 내 신청 구분 조회(`notice_specific_response`)
- `judgment/application/NoticeAssessmentService.java`: A1 `findAssessment`, A2 `assess`. 기존 서비스의 요청 만들기·재사용·저장·이전 결과 흐름을 공유하도록 필요한 부분만 꺼냄
- `judgment/application/AssessmentAssembler.java`·`ComparisonMapper.java`: 명세 4장 응답 조립, 공통 비교 재료 변환
- `judgment/application/AssessmentNotFoundException.java`, `NoticeNotFoundException`(404 코드 `ASSESSMENT_NOT_FOUND`·`NOTICE_NOT_FOUND`). 코드 문자열은 `JudgmentExceptionHandler`에 둔다(업무 전용 코드는 해당 업무 presentation에 둔다는 `ErrorCode` 규칙)
- `judgment/application/dto/response/`: `AssessmentResponse`, `AssessmentTrack`, `TrackResult`, `BlockingCondition`, `Comparison`, `DefaultTrack`, `LinkAction` 등 record
- `judgment/presentation/NoticeAssessmentApi.java`·`NoticeAssessmentController.java`·`NoticeAssessmentExamples.java`: Swagger 문서·JSpecify·-53 공통 응답
- `judgment/README.md`: A1·A2 단락
- `docs/api/notice-analysis-api.md` 4장·15장: 최상위 `failureReason` 추가, 엔진 오류는 200 `FAILED`(열린 질문 3 결정에 따름). 노션 원본에는 사용자가 반영한다(저장소에서 노션을 고칠 수 없음)
- 테스트(`src/test/...`):
  - `ComparisonMapperTest`: 단일 비교·`in`·`between`·`parts[]`·`ref` 축 이름·`baseDate` kind
  - `AssessmentAssemblerTest`: `defaultTrack` 3종, `blockingConditions`(NO_MATCH만, `itemCode` 규칙), `assessmentId`, 단위 수, `linkAction`
  - `NoticeAssessmentServiceTest`: A1 hit/miss(404)·`NOT_EVALUATED`·`NOT_SUPPORTED`, A2 저장 후 A1 재사용, NOT_READY → `UPDATING`+30, NOT_READY + 분석 실패 → `FAILED`+`ANALYSIS_FAILED`, 엔진 실패 → `FAILED`+`REQUEST_FAILED`+이전 기록
  - DB 테스트(Testcontainers, 기존 `record-fixture.sql` 확장): 공고 id·신청 구분·공급 배정 조회, POST→GET 재사용
  - `NoticeAssessmentControllerTest`: 401, 404 두 종, 200 JSON 모양

## 검증 — 단계 → 확인 방법

- 단위·DB·컨트롤러 테스트 → `./gradlew test`(실제 wrapper·태스크는 구현 전에 `backend/` 설정에서 확인)
- 빌드·정적 검사 → CI의 backend 잡과 같은 명령(`.gitlab-ci.yml`에서 확인)
- FE -325 실 API 표시 → 로컬 서버 + FE `EXPO_PUBLIC_USE_MOCK=false`로 확인할 수 있으면 하고, 개발 DB에 공고·회원·토큰이 없어 못 하면 결과 문서에 이유를 적는다

## 하지 않을 것

- 기존 판정 서비스 메서드(`getNoticeJudgment`)·화면 문장 조립·다건 조회 메서드 삭제: 기록 재사용 DB 테스트가 그 메서드로 돌아서 남긴다. 테스트를 A1·A2로 옮긴 뒤 지운다(후속)
- A3·A4·A6·A7(-251·-356·-358·-301), 추가 질문 ID(-309), 전환 대상 ID 연결
- 프로필 DB(지금처럼 `DevProfileStore` 임시 파일), -299 조회 계층 전체
- FE 코드 이름 변경(이미 FE가 함)
- 노션 명세의 A11~A19(목록·상세·임대조건·보증금 전환·전세임대)를 저장소 명세로 옮기기: 해당 티켓(-353·-299·-314)에서 한다
- -280 다건 조회의 분석 실패 구분: 목록(-353) 범위

## 열린 질문

11/02 사용자 확인: 1·3은 제안대로 진행한다. 2는 바꿨다: 기존 HTTP 엔드포인트는 부르는 곳이 없어(FE가 A1·A2로 옮김) 이번에 지운다. Api·Controller·Examples·컨트롤러 테스트를 지우고, 그 엔드포인트 때문에 열어 두었던 `SecurityConfig`의 공개 경로 `/api/notices/**`도 닫는다(명세상 공고 API도 로그인 필요). 서비스 메서드는 위 「하지 않을 것」대로 남긴다.

1. **`allocation` 값** — 명세는 `{targetKind, targetCount, units}`(예: `HOUSE`, 38, 412)인데 각 칸의 뜻이 적혀 있지 않고, FE 화면 코드도 아직 이 값을 쓰지 않아요(목 데이터에만 있음). 제안: `targetKind` = 신청 단위(`apply_unit`), `targetCount` = 이 신청 구분의 공급 배정 행 수(주택·모집단위 수), `units` = 공급 호수 합계, 배정이 없으면 `null`. 이대로 할까요, 아니면 FE에 뜻을 확인할 때까지 `null`로 둘까요?
2. **기존 판정 API** — 그대로 두는 걸로 할게요. 지금 FE는 새 경로만 불러요. 지워야 하면 말씀해 주세요.
3. **판정 엔진 오류의 HTTP 상태** — 명세 15장 오류 표에는 `502/504`(판정 엔진 오류·시간 초과)가 있지만, `assessmentState`에도 `FAILED`가 있고 FE에는 `FAILED` 화면(다시 시도 + 이전 결과)이 있어요. 지금 BE(-249)처럼 200 `FAILED`로 주고 명세 15장의 `502/504` 줄을 "A2는 200 `FAILED`로 준다"로 고치는 걸 제안해요.
