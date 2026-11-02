# S15P31A303-355 — 공고 판정 조회·실행 API (A1·A2)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-355
- 브랜치: `feat/S15P31A303-355-assessment-api` (develop `1cda0e6`에서 분리)
- 계획서: [S15P31A303-355-assessment-api.md](../../plan/backend/S15P31A303-355-assessment-api.md)
- 한 줄 요약: 공고 상세 「내 분석」 A1 `GET`·A2 `POST /api/me/notices/{noticeId}/assessment`를 명세 4장 모양(코드·비교 재료만, 화면 문장 없음)으로 만들었다. JWT 회원, 공고 id(`service_notice_id`)의 현재 버전, -236 기록 재사용, 신청 구분별 `assessmentId`, NO_MATCH의 걸린 조건, 분석 실패 구분(`ANALYSIS_FAILED`)까지 들어 있다. 부르는 곳이 없던 기존 `GET /api/notices/{noticeVersionId}/judgment`(인증 없이 공개)를 지우고 `/api/notices/**` 공개 경로를 닫았다. 백엔드 빌드(lint·NullAway·테스트 168건)가 통과했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `notice/application/NoticeTrackQuery.java` | 공고 조회 공개 계약(새 패키지, `@NullMarked`). 공고 현재 버전, 신청 구분 목록(공급 배정 합계 포함), 분석 실패 여부 |
| `notice/infrastructure/JdbcNoticeTrackQuery.java` | 위 계약의 읽기 전용 SQL 구현(새 패키지, `@NullMarked`) |
| `judgment/presentation/NoticeAssessmentApi`·`NoticeAssessmentController`·`NoticeAssessmentExamples` | A1·A2 HTTP 계약·Swagger 문서·예시 |
| `judgment/presentation/JudgmentExceptionHandler` | `NOTICE_NOT_FOUND`·`ASSESSMENT_NOT_FOUND` 404 추가(새 컨트롤러에도 적용) |
| `judgment/application/NoticeAssessmentService` | A1 `getAssessment`(판정 API 없음), A2 `createAssessment`(동기 판정) |
| `judgment/application/AssessmentRecordReuse` | 기록 재사용·저장·이전 기록 찾기. 기존 `NoticeJudgmentService`에서 꺼내 두 서비스가 같이 쓴다(동작 그대로) |
| `judgment/application/AssessmentAssembler`·`ComparisonMapper` | 명세 4장 `tracks[]`·`defaultTrack` 조립, 3장 비교 재료 변환(A3·A4도 쓸 곳) |
| `judgment/application/NoticeNotFoundException`·`AssessmentNotFoundException` | 404 업무 예외 |
| `judgment/application/dto/response/` | `AssessmentResponse`·`AssessmentTrack`·`TrackResult`·`BlockingCondition`·`Comparison`·`DefaultTrack`·`LinkAction`·`Freshness`·`AssessmentFailureReason` |
| `judgment/infrastructure/client/dto/` | -284 칸 반영: `ThresholdRef`(새), `Threshold.ref`, `Display.field`·`agg`, `Identification.display`, `Condition.topicCode` |
| `judgment/infrastructure/persistence/JudgmentTargetReader` | `findMemberById`(토큰 회원 → 회원·`kakao_subject`), `findMyTrackId`(`notice_specific_response`) |
| `judgment/README.md`, `domain/README.md` | A1·A2 단락, notice 모듈 상태 |
| `docs/api/notice-analysis-api.md` | 4장 최상위 `failureReason` 추가, `defaultTrack` null 설명, 15장 `502/504` → 200 `FAILED` |
| 지움: `judgment/presentation/NoticeJudgmentApi`·`NoticeJudgmentController`·`NoticeJudgmentExamples`, 테스트 `NoticeJudgmentControllerTest` | 기존 공고 버전 판정 HTTP 경로(-176). `JudgmentExceptionHandler`의 `NOTICE_VERSION_NOT_FOUND` 처리도 뺐다 |
| `global/config/SecurityConfig` | 공개 경로에서 `/api/notices/**`를 뺐다(공용 코드) |
| `global/config/OpenApiConfig`, `backend/README.md` | 문서 설명의 `X-User-Id` 안내를 토큰 안내로 바꿨다 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `AssessmentAssemblerTest`(8) | NO_MATCH 걸린 조건·`itemCode` 규칙, `linkAction`, 단위 수, `assessmentId`·`isMyTrack`·배정, `defaultTrack` 3종, 비교 재료(`ref` 축 camelCase·`baseDate` kind·`parts[]`) |
| `NoticeAssessmentServiceTest`(10, DB) | A1 기록 없음 404, POST 저장 후 GET·POST 재사용(판정 API 1번), 신청 구분·배정·`assessmentId`, 내 신청 구분이 요청과 `MY_TRACK`으로, 없는 공고 404, 프로필 없음, 판정 미개방, NOT_READY → `UPDATING`+30, 분석 실패 → `ANALYSIS_FAILED`, 요청 실패 → `REQUEST_FAILED`+`PREVIOUS`, notice 조회 계약 |
| `NoticeAssessmentControllerTest`(5) | JSON 모양(`isMyTrack`·`assessmentId`·`ref.axes.householdSize` 등), FAILED 200, 404 코드 두 종, 잘못된 공고 id 400 |
| `SecurityConfigTest`(+1) | 토큰 없이 A1 → 401 |
| `OpenApiDocumentationTest`(수정) | 경로 수 5(기존 판정 경로 없음), A1·A2 요약·응답 스키마·404·401, 회원 id가 문서 파라미터에 안 보임. 실제 서버에서 토큰 없는 A1·예전 경로가 401 |
| `TrackJudgmentAssemblerTest`(수정) | DTO 생성자 칸 추가 반영 |
| `src/test/resources/judgment/assessment-fixture.sql` | 공고 N-A355(현재 버전·신청 구분 2·공급 배정 2), 회원 minsu·nobody |

## 3. 코드

- **경로·인증**: `/api/me/**`는 공개 경로가 아니라 SecurityConfig 변경 없이 JWT가 필요하다. 회원 id는 `@AuthenticationPrincipal Long`이다. 프로필 DB가 없어 지금처럼 `DevProfileStore`를 쓰고, 파일 이름은 회원의 `kakao_subject`다(경로 문자를 막는 모양 검사 후).
- **A1은 판정 API를 부르지 않는다**(-352). 프로필 없음·판정 미개방은 200으로 바로 답하고, 재사용 기록이 없으면 `ASSESSMENT_NOT_FOUND`다. A2는 재사용 기록이 있으면 그것을 준다(같은 기준 POST 반복에 판정을 다시 부르지 않음).
- **기록 재사용 규칙을 한 곳으로 꺼냈다**(`AssessmentRecordReuse`). 기존 서비스는 생성자를 바꾸지 않고 안에서 이 객체를 만든다. 기존 테스트(`NoticeJudgmentServiceTest`·`NoticeJudgmentRecordTest`)가 그대로 통과한다. 저장 결과가 비어 오는 대역 저장소에 대비해 `Optional.ofNullable`로 받는다.
- **분석 실패 구분**: 판정 API가 NOT_READY이고 현재 버전의 가장 최근 `notice_revision.processing_status`가 FAILED면 `FAILED` + `ANALYSIS_FAILED`다(노션 명세 A11 추가 확인). 엔진 오류·요청 실패는 `REQUEST_FAILED`, HTTP는 200이다(계획서 열린 질문 3).
- **신청 구분 정보는 응답을 낸 버전에서 읽는다**: 재사용·이전 기록은 기록의 `notice_version_id`·`rule_revision`, 새 판정은 응답 `judged.rule_revision`. DB에서 못 찾은 신청 구분은 `OTHER`·`NONE`으로 채우고 경고 로그를 남긴다.
- **`assessmentId`** = `"{assessment_record_id}:{trackId}"`(-352). 기록 저장에 실패하면 `null`이다.
- **`blockingConditions`**: NO_MATCH일 때만 `identification.display`(-284)로 한 줄. `conditionId`는 `TYPE:{trackId}`, `itemCode`는 신청자 유형이 명세 5장 목록에 있으면(`STUDENT`·`JOB_SEEKER`) 그 값, 아니면 `OTHER_{유형}`(FE가 "기타" + `subjectLabel`로 표시).
- **`allocation`**(계획서 열린 질문 1 제안대로): `targetKind` = 신청 단위, `targetCount` = 공급 배정 행 수, `units` = 공급 호수 합계, 배정이 없으면 `null`.
- **`linkAction`**: `NEED_USER_INFO`면 `{type: INPUT, questionIds: []}`. 질문 id는 -309에서 채운다.
- **notice 모듈 계약**: 판정 모듈의 임시 `JudgmentTargetReader`를 키우지 않는다는 규칙(`domain/README.md`)에 따라 공고·신청 구분 조회는 `notice` 모듈에 두었다. -299에서 이 계약을 키운다.
- **기존 판정 HTTP 경로 삭제**(계획서 열린 질문 2를 사용자 확인으로 바꿈): FE가 A1·A2로 옮겨 부르는 곳이 없었고, 이 경로 때문에 `/api/notices/**` 전체가 인증 없이 열려 있었다. 명세상 공고 API(A5·A8·A10·A11 등)도 로그인이 필요해서 공개 경로를 닫았다. 서비스 메서드 `getNoticeJudgment`와 화면 문장 조립(`TrackJudgmentAssembler`·`JudgmentPhrases`·`AskFieldLabeler`·`NoticeJudgmentResponse`·`TrackView` 등)은 기록 재사용 규칙 DB 테스트(`NoticeJudgmentRecordTest`)가 그 메서드로 돌아서 남겼다. 다건 조회(`findNoticeJudgmentSummaries`)는 -353이 쓴다.
- **오류 코드 위치**: 계획서는 `global/error/ErrorCode`에 더한다고 적었지만, `ErrorCode`는 기술 오류용이고 "업무 전용 코드는 해당 업무의 presentation에서 정의한다"는 규칙이 있어 `JudgmentExceptionHandler`에 문자열로 두었다(기존 `NOTICE_VERSION_NOT_FOUND`와 같은 방식).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (`backend/`, Docker Desktop 켬) | 성공. checkstyle·NullAway 컴파일·테스트 168건(실패 0, 건너뜀 0). 기존 엔드포인트 삭제 전에는 174건으로 통과했고, 지운 컨트롤러 테스트 6건만큼 줄었다 |
| 처음 `./gradlew build` | 실패 2건을 고쳤다: 분석 실패 픽스처에 `processing_failure_detail`이 없어 DB 제약 위반, OpenAPI 문서 경로 수 기대값(5 → 6) |
| FE -325 실 API 표시 | 하지 않았다. 로컬 서버에 JWT로 로그인할 회원·판정을 연 공고 데이터가 없다(운영 DB도 판정을 연 상품이 없음, 노션 명세 A11 추가 확인) |

- 최신 기준 브랜치 반영: 아직 아니다. 분리한 뒤 develop에 14커밋(-316 명세·FE 이름 변경, -198·-343·-344 FE 탭)이 들어왔다. 커밋 뒤 rebase하고 빌드를 다시 돌린다. `docs/api/notice-analysis-api.md`가 양쪽에서 바뀌어 충돌 여부를 그때 확인한다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] FE -325가 실 API로 판정 결과 표시: 확인하지 못했다(위 검증 결과).

그 밖:

- FE `AnalysisResponse` 타입에는 `failureReason`이 없다. 새 칸이라 FE가 무시해도 깨지지 않지만, 분석 실패를 「분석 실패」로 보이려면 FE가 이 칸을 읽어야 한다.
- FE는 `retryAfterSeconds`를 쓰지 않아 `UPDATING`이면 다시 조회하지 않는다(-352 때 공유한 내용).
- 노션 명세 4장 최상위 필드 표·15장 `502/504` 줄은 저장소 명세와 같게 사용자가 고쳐야 한다.
  - 4장 표에 추가: "`failureReason` | `BE` | `FAILED`일 때만. `ANALYSIS_FAILED`(공고 분석 실패) / `REQUEST_FAILED`(판정 요청 실패·오류). 그 밖에는 `null`. A11 목록 카드와 같다"
  - 15장 `502/504` 줄: "쓰지 않는다. A2의 판정 엔진 오류·시간 초과는 200 `FAILED` + `failureReason: REQUEST_FAILED`다"
- `SecurityConfig`는 공용 코드라 Git 컨벤션의 머지 규칙대로 담당자 승인이 필요하다.
- 남긴 기존 판정 서비스 메서드·화면 문장 조립은 지금 HTTP로 부르는 곳이 없다. `NoticeJudgmentRecordTest`의 기록 재사용 케이스(신청일 기준 날짜, 판정 재개방 시각, 정정 버전 등)를 A1·A2 서비스로 옮긴 뒤 지우는 후속이 필요하다.
- `Condition.topicCode`는 Java DTO에 받기만 했다. `itemCode`로 쓰는 건 A3(-251)이다.

전달 상태: 미커밋, 미push, MR 없음.
