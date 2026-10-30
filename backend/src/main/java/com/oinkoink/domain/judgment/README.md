# judgment

Python 판정 API(결정 82)를 부르는 코드. 판정 계산은 Python이 하고, Java는 사용자 스냅샷을 보내고 결과를 받는다.

## 패키지

| 패키지 | 내용 |
| --- | --- |
| `dto/` | 판정 API 요청·응답 record. 칸은 `ai/src/oinkoink_ai/judgment/contract.py`와 1:1, JSON은 snake_case |
| `client/` | `JudgmentClient`(호출·재시도·묶음 나눔), `JudgmentResult`(결과 유형), `JudgmentRequestFactory`(요청 스냅샷 조립), `JudgmentJsonMapper`(판정 API 전용 JSON 변환기) |
| `controller/`, `service/`, `dto/response/` | 화면용 판정 결과 조회 API(-176). 아래 「판정 결과 조회 API」 |
| `entity/`, `repository/` | 판정 기록(`housing.assessment_record`)과 재사용 판단에 쓰는 회원·공고 버전 조회(-236). 아래 「판정 기록·재사용」 |

설정은 `global/config/JudgmentClientProperties`(`oinkoink.judgment.*`)와 `JudgmentClientConfig`에 있다.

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

- 판정 상태와 상관없이 200이다. 화면은 `judgmentStatus`로 분기한다
- DB에 없는 공고 버전 id는 404다
- 결과 칸(`notice`·`tracks`·`fieldsToAsk`)은 `JUDGED`일 때, 또는 `UPDATING`·`FAILED`인데 이전 기록이 있을 때(`previousResult: true`)만 채운다. 실패·미지원에 "지원 불가"가 나오지 않게 한다
- `judgedAt`(결과를 계산한 시각)·`usesApplyDate`(신청일 기준 = "오늘 신청 기준")는 결과 칸이 있을 때만 채운다

| `judgmentStatus` | 언제 |
| --- | --- |
| `JUDGED` | 판정 API JUDGED, 또는 재사용한 기록 |
| `NOT_EVALUATED` | 프로필 또는 회원(`member.kakao_subject` = `X-User-Id`) 없음. 판정 API를 부르지 않는다 |
| `UPDATING` | NOT_READY(공개된 규칙 없음) |
| `NOT_SUPPORTED` | `judgment_enabled` false(판정 API를 부르지 않음) 또는 판정 API NOT_SUPPORTED |
| `FAILED` | ERROR(`failureReason` = `JUDGMENT_ERROR`) 또는 요청 실패(`CONNECTION`·`OVERLOADED`·`TIMEOUT`·`BAD_RESPONSE`) |

사용자·프로필 테이블이 없어 `DevProfileStore`(임시)가 `src/main/resources/dev/profiles/<userId>.json`에서 판정 요청 모양의 `person`과 공고 버전 id별 답(`notices`)을 읽는다. 민수(-183 예시 01과 같은 값)가 `minsu`다.

회원의 프로필 버전은 `member.input_version`으로 덮어 보낸다.

## 판정 기록·재사용 (-236)

판정 계산은 Python, 기록·재사용 판단은 Java다. 판정 API가 JUDGED로 답한 실행만 `housing.assessment_record`에 한 행으로 남긴다(UPDATE 금지 트리거). ERROR·요청 실패는 남기지 않는다.

- **판정 개방**: 공고의 `supply_type_mapping.judgment_enabled`가 false(매핑 없음 포함)면 판정 API를 부르지 않고 기록도 쓰지 않는다. 과거 기록은 지우지 않으며, true로 바뀌면 다음 조회에서 새로 판정한다. 개발·테스트에서는 이 칼럼을 SQL로 바꾼다
- **재사용 키**(`ReuseKeyCalculator`): 회원·입력 버전, 공고 버전 id·`rule_revision`·`schema_version`, 엔진 버전, 판정 요청 본문(`request_id`·`judge_date` 제외)의 SHA-256. 조회 전에는 DB 값과 설정 `oinkoink.judgment.engine-version`으로, 저장할 때는 응답 `judged` 값으로 만든다
- **시간 범위**: 기록의 `judged.uses_apply_date`가 true면 `assessed_on_kst`가 오늘(서울)인 기록만 재사용한다. 그 밖은 제한이 없다
- **이전 기준 결과**: NOT_READY(`UPDATING`)·실패(`FAILED`)면 같은 회원·같은 공고(버전 무관)의 가장 최근 기록을 `previousResult: true`로 함께 내린다
- **기록 칸**(`AssessmentRecordMapper`): context = judged·공고 대표 결과·공고 단위 물을 칸·applies, input = 보낸 요청 그대로(-270 D32), condition 결과 = 경로별 결과 전체, rank/score = 경로별 순위/가점. 재사용 응답은 이 칸에서 다시 만든다

`JudgmentTargetReader`는 -168(회원·입력 버전)·-233(ai 스키마 조회 계층)이 생기기 전까지 쓰는 임시 조회기다.
