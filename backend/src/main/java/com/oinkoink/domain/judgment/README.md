# judgment

Python 판정 API(결정 82)를 부르는 코드. 판정 계산은 Python이 하고, Java는 사용자 스냅샷을 보내고 결과를 받는다.

## 패키지

| 패키지 | 내용 |
| --- | --- |
| `presentation/` | `NoticeJudgmentApi`: HTTP 계약·입력 검증·Swagger 문서. `NoticeJudgmentExamples`: 문서 JSON 예시. `NoticeJudgmentController`: application 호출·성공 응답 래핑. `JudgmentExceptionHandler`: 공고 버전 부재의 공통 404 응답·최종 로그 |
| `application/` | `NoticeJudgmentService`: 판정·조회·재사용 흐름. `NoticeVersionNotFoundException`: 기존 404 계약. `TrackJudgmentAssembler`·`AskFieldLabeler`·`JudgmentPhrases`: 화면용 결과 조립 |
| `application/dto/response/` | `NoticeJudgmentResponse`, `NoticeJudgmentSummary`, `TrackJudgment`, `TrackView`, `ConditionLine`, `JudgmentStatus`, `JudgmentFailureReason`: application 결과와 상태 |
| `domain/entity/` | `AssessmentRecord`: 판정 기록(`housing.assessment_record`), 기존 JPA 매핑·불변성 유지 |
| `infrastructure/client/` | `JudgmentClient`(호출·재시도·묶음 나눔), `JudgmentResult`, `RequestFailureReason`, `JudgmentRequestFactory`, `JudgmentJsonMapper`, `ProfileSnapshot`, `NoticeAnswers` |
| `infrastructure/client/dto/` | Python 판정 API 요청·응답 record. `ai/src/oinkoink_ai/judgment/contract.py`와 1:1, JSON은 snake_case. 이름과 필드 보존 |
| `infrastructure/persistence/` | `AssessmentRecordRepository`, `JudgmentTargetReader`: 저장·조회. `AssessmentRecordMapper`: 기록 JSON 변환. `ReuseKeyCalculator`: 요청의 정규화·재사용 키 계산 |
| `infrastructure/profile/` | `DevProfileStore`: 개발용 임시 파일 조회 |
| `infrastructure/config/` | `JudgmentClientProperties`, `JudgmentClientConfig`: 판정 전용 설정과 Bean 등록 |

설정은 이 모듈의 `infrastructure/config`에 있다. `oinkoink.judgment.*` prefix, Bean 이름과 서울 기준 시계는 유지한다. 공통 패키지로 옮길 필요가 없는 판정 전용 설정이다.

## 기존 계약의 호환성

- 현재 Python 판정 연동의 의존 방식은 [ADR 0001](../../../../../../../docs/adr/0001-python-judgment-client.md)을 따른다.
- 기존 판정 조회는 application 결과 DTO를 API 응답의 data로 사용하며 그 안의 외부 판정 계약 타입도 유지한다.
- 기존 404 예외인 `NoticeVersionNotFoundException`의 `@ResponseStatus`는 호환성을 위해 application에 남긴다. 새 HTTP 전용 표현을 application에 추가하는 근거로 삼지 않는다.

## 결과 유형

`JudgmentResult`를 switch로 나눈다. 상세는 결과 하나, 묶음은 공고마다 하나씩 요청 순서대로 돌려준다.

| 유형 | 뜻 |
| --- | --- |
| `Success` | JUDGED. 응답을 담는다 |
| `NotSupported`, `NotReady` | 판정 미지원 공고 / 공개된 규칙 없음 |
| `JudgmentError` | 엔진이 이 공고 계산에 실패. 재사용하지 않는다 |
| `RequestFailure(reason)` | 응답을 받지 못함. `CONNECTION`·`OVERLOADED`(503)·`TIMEOUT`(시간 초과·504)·`BAD_RESPONSE` |

## 실패 처리 (-249)

- 시간 상한: 연결 0.3초, 응답 상세 1.5초·묶음 3초. 판정 API 쪽 설정과 같은 값이어야 한다
- 연결 실패(거부·연결 시간 초과)와 503만 즉시 1번 재시도한다. 응답 시간 초과·504·ERROR는 재시도하지 않는다
- 묶음은 100건씩 나눠 동시에 보낸다. 덩어리 하나가 실패하면 그 덩어리의 공고만 `RequestFailure`다

## 요청 스냅샷 (-270 D27)

`JudgmentRequestFactory`는 저장소를 읽지 않는다. 호출하는 쪽이 프로필(`ProfileSnapshot`)과 이 공고에서 답한 값(`NoticeAnswers`)을 넘긴다.

- facts = 프로필 값 + 이 공고 답. 같은 키면 공고 값이 앞선다
- 값 있음 / 모름(`unknown_fields`) / 미입력(키 없음)을 섞지 않는다. 0은 값이다
- 세대원은 사람별 `members`. 신청자 유형 값은 보내지 않는다
- 묶음은 사람 스냅샷이 하나라 공고마다 답한 사실값을 넣지 않는다
- `judge_date`는 서울 날짜

## 판정 결과 조회 API (-176)

`GET /api/notices/{noticeVersionId}/judgment`, 헤더 `X-User-Id`. 02 상단 경로 칩·내 자격 카드가 부른다. 판정 기록을 먼저 보고, 재사용할 수 없을 때만 판정 API에 묻는다(-236).

- HTTP 성공 응답은 `{ "success": true, "data": <기존 NoticeJudgmentResponse> }`다(-53). 아래 설명의 필드는 `data` 안에 있다. application 결과 DTO·Python 계약에는 래퍼를 적용하지 않는다.
- 입력 오류·공고 버전 부재·서버 예외는 `{ "success": false, "error": { "code": ..., "message": ... } }`다. 공고 버전 부재는 `NOTICE_VERSION_NOT_FOUND`·404이며, `@ResponseStatus`는 기존 호환성을 위해 유지한다. 기술 오류와 로깅 정책은 [백엔드 README](../../../../../../../README.md#공통-api-응답예외-처리)를 참고한다.

- 판정 상태와 상관없이 200이다. 화면은 `judgmentStatus`로 분기한다
- DB에 없는 공고 버전 id는 404다
- 결과 칸(`notice`·`tracks`·`fieldsToAsk`)은 `JUDGED`일 때, 또는 `UPDATING`·`FAILED`인데 이전 기록이 있을 때(`previousResult: true`)만 채운다. 실패·미지원에 "지원 불가"가 나오지 않게 한다
- `judgedAt`(결과를 계산한 시각)·`usesApplyDate`(신청일 기준 = "오늘 신청 기준")는 결과 칸이 있을 때만 채운다
- `unitCountLabel`: "지원 가능 n / 전체 m". 모집단위가 하나면 null(-280)
- `previousBasisLabel`: 이전 기준 결과의 "MM.DD 공고 기준"(그 기록 공고 버전의 `notice_date`). 공고일을 모르면 null(-280)

| `judgmentStatus` | 언제 |
| --- | --- |
| `JUDGED` | 판정 API JUDGED, 또는 재사용한 기록 |
| `NOT_EVALUATED` | 프로필 또는 회원(`member.kakao_subject` = `X-User-Id`) 없음. 판정 API를 부르지 않는다 |
| `UPDATING` | NOT_READY(공개된 규칙 없음) |
| `NOT_SUPPORTED` | `judgment_enabled` false(판정 API를 부르지 않음) 또는 판정 API NOT_SUPPORTED |
| `FAILED` | ERROR(`failureReason` = `JUDGMENT_ERROR`) 또는 요청 실패(`CONNECTION`·`OVERLOADED`·`TIMEOUT`·`BAD_RESPONSE`) |

사용자·프로필 테이블이 없어 `DevProfileStore`(임시)가 `src/main/resources/dev/profiles/<userId>.json`에서 판정 요청 모양의 `person`과 공고 버전 id별 답(`notices`)을 읽는다. 민수(-183 예시 01과 같은 값)가 `minsu`다.

회원의 프로필 버전은 `member.input_version`으로 덮어 보낸다.

### 경로 화면 값 (-280)

`tracks[].view`는 02 경로 결과 변형 하나에 필요한 값이다. `TrackJudgmentAssembler`가 판정 응답에서 만들고, 문장은 `JudgmentPhrases`의 정해진 틀로만 만든다(LLM 없음, -270 D18).

| `result` | 채우는 칸 | 예 |
| --- | --- | --- |
| `ELIGIBLE` | `rankCardOpen: true`, `otherRankHint` | "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인" |
| `NEEDS_INPUT` | `metConditions`(종합 반영 충족 조건), `askCount` | "추가 확인이 필요해요 (3)" |
| `NEEDS_REVIEW` | `reviewReason`(사유 코드 → U4 3절 문구) | "공고문에서 이 기준을 찾지 못했어요" |
| `INELIGIBLE` | `unmetCondition`(결과를 낸 NOT_MET 조건 하나) | "충족하지 못한 조건: …" |

- `headline` = `summary` + " · " + `otherRankHint`(있을 때)
- 다른 순위 안내: 예상 순위보다 높은 순위 묶음이 NEEDS_INPUT이면 그중 가장 높은 순위의 물을 칸으로 만든다. NEEDS_REVIEW 묶음은 안내하지 않는다
- 칸 이름(`AskFieldLabeler`): ai 임시 칸 목록(`extract/columns.py`)을 줄인 이름. 세대원 칸은 요청 `members[].relation`으로 대상을 붙인다(PARENT → "부모 소득"). 없으면 질문 문구 → 칸 키

### 다건 조회 (-280)

`NoticeJudgmentService.findNoticeJudgmentSummaries(userId, noticeVersionIds)`. 01 목록(-170)·Home(-247)이 부를 내부 메서드이고 API는 아직 없다.

- 받은 순서대로 `NoticeJudgmentSummary`(상태·대표 결과·`unitCountLabel`·경로 요약)를 돌려준다. DB에 없는 공고 버전은 뺀다
- 판정을 연 공고만 묶음 요청 한 번으로 보낸다. 실패한 공고만 결과 칸 없이 `FAILED`다
- 기록 재사용·저장·이전 결과는 하지 않는다(-249: 목록·Home은 이전 결과를 보이지 않음)

## 판정 기록·재사용 (-236)

판정 계산은 Python, 기록·재사용 판단은 Java다. 판정 API가 JUDGED로 답한 실행만 `housing.assessment_record`에 한 행으로 남긴다(UPDATE 금지 트리거). ERROR·요청 실패는 남기지 않는다.

- **판정 개방**: 공고의 `supply_type_mapping.judgment_enabled`가 false(매핑 없음 포함)면 판정 API를 부르지 않고 기록도 쓰지 않는다. 과거 기록은 지우지 않으며, true로 바뀌면 다음 조회에서 새로 판정한다. 개발·테스트에서는 이 칼럼을 SQL로 바꾼다
- **재사용 키**(`ReuseKeyCalculator`): 회원·입력 버전, 공고 버전 id·`rule_revision`·`schema_version`, 엔진 버전, 판정 요청 본문(`request_id`·`judge_date` 제외)의 SHA-256. 조회 전에는 DB 값과 설정 `oinkoink.judgment.engine-version`으로, 저장할 때는 응답 `judged` 값으로 만든다
- **시간 범위**: 기록의 `judged.uses_apply_date`가 true면 `assessed_on_kst`가 오늘(서울)인 기록만 재사용한다. 그 밖은 제한이 없다
- **이전 기준 결과**: NOT_READY(`UPDATING`)·실패(`FAILED`)면 같은 회원·같은 공고(버전 무관)의 가장 최근 기록을 `previousResult: true`로 함께 내린다
- **기록 칸**(`AssessmentRecordMapper`): context = judged·공고 대표 결과·공고 단위 물을 칸·applies, input = 보낸 요청 그대로(-270 D32), condition 결과 = 경로별 결과 전체, rank/score = 경로별 순위/가점. 재사용 응답은 이 칸에서 다시 만든다

`JudgmentTargetReader`는 -168(회원·입력 버전)·-233(ai 스키마 조회 계층)이 생기기 전까지 쓰는 임시 조회기다.
