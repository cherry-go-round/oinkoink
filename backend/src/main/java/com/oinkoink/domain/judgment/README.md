# judgment

Python 판정 API(결정 82)를 부르는 코드. 판정 계산은 Python이 하고, Java는 사용자 스냅샷을 보내고 결과를 받는다.

## 패키지

| 패키지 | 내용 |
| --- | --- |
| `dto/` | 판정 API 요청·응답 record. 칸은 `ai/src/oinkoink_ai/judgment/contract.py`와 1:1, JSON은 snake_case |
| `client/` | `JudgmentClient`(호출·재시도·묶음 나눔), `JudgmentResult`(결과 유형), `JudgmentRequestFactory`(요청 스냅샷 조립), `JudgmentJsonMapper`(판정 API 전용 JSON 변환기) |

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
