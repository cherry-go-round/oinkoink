# S15P31A303-274 — 판정 API 호출 클라이언트·DTO 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-274
- 브랜치: `feat/S15P31A303-274-judgment-api-client`
- 완료 기준:
  - [ ] -183 예시 요청·응답 4쌍이 Java DTO로 직렬화·역직렬화된다
  - [ ] 가짜 서버로 성공·상태 4종·연결 실패·503·timeout 동작 테스트 통과
  - [ ] 리뷰와 develop Merge (사람이 한다)

## 왜 필요한가

Java가 Python 판정 API(-273, `POST /internal/judgments`·`/batch`)를 불러야 공고 판정 결과 조회(-176)와 재판정(-236)을 만들 수 있다. 계약(`ai/src/oinkoink_ai/judgment/contract.py`)과 실패 처리(-249)를 Java 쪽에 한 번 구현해 두 티켓이 같은 클라이언트를 쓰게 한다. DB가 필요 없어 -55와 별개로 진행한다.

## 정한 것

| 항목 | 결정 | 까닭 |
| --- | --- | --- |
| HTTP | Spring `RestClient` + JDK `HttpClient`(`JdkClientHttpRequestFactory`). 연결 0.3초, 읽기 상세 1.5초·묶음 3초라 요청 팩토리를 둘 둔다 | 새 의존성 없음(webmvc에 포함) |
| JSON 이름 | DTO는 Java record + camelCase, 칸 이름은 snake_case 전략으로 contract.py와 맞춘다. 요청은 null 칸을 빼고, 목록은 null 대신 빈 목록 | Python 모델이 `extra="forbid"`이고 목록 칸에 null을 받지 않는다 |
| 코드 값 | `status`(JUDGED·NOT_SUPPORTED·NOT_READY·ERROR)만 enum, 나머지 코드(result·reason·tag 등)는 `String` | 계약이 아직 초안(-275 C3 등)이라 코드가 늘 때 역직렬화가 깨지지 않게 한다. Java가 분기하는 값은 status뿐 |
| 결과 유형 | sealed `JudgmentResult<T>`: `Success(T)`·`NotSupported`·`NotReady`·`JudgmentError`·`RequestFailure(reason)`. reason = `CONNECTION`·`OVERLOADED`(503)·`TIMEOUT`(읽기 시간 초과·504)·`BAD_RESPONSE`(그 밖 상태·본문 해석 실패) | 호출한 쪽이 switch로 구분(-249). `Error`는 `java.lang.Error`와 겹쳐 피한다 |
| 재시도 | 연결 거부·연결 시간 초과·503만 즉시 1번. 읽기 시간 초과·504·ERROR·그 밖은 재시도 없음 | -249 |
| 묶음 100건 초과 | 100건씩 나눠 가상 스레드로 동시에 보내고, 결과를 입력 순서로 공고마다 돌려준다. 한 덩어리가 실패하면 그 덩어리의 공고만 `RequestFailure`, 나머지는 결과 유지. request_id는 덩어리 모두 같은 값 | 공고마다 상태를 주는 묶음 응답과 같은 단위 |
| 요청 스냅샷(-270 D27) | DB 없이 순수 조립기만 만든다: 프로필 값(사실·모름·세대원·이력·프로필 버전) + 이 공고 답(사실·모름·`selected`·`points_selected`·`self_check_answers`) → 요청. 같은 키면 공고 값이 앞선다(공고에서 답하면 프로필 "모름"에서 빼고, 공고에서 "모름"이면 프로필 값을 뺀다). 미입력은 키 없음. 신청자 유형 칸은 입력 모양에 두지 않는다. `judge_date`는 `Clock`(Asia/Seoul) 기준 오늘 | 프로필·답 저장소는 아직 없다. -176·-236이 저장소에서 읽어 이 조립기에 넘긴다 |
| 설정 | `oinkoink.judgment.base-url`(환경변수 `JUDGMENT_API_BASE_URL`, 기본 `http://localhost:8000`)·시간 상한을 `@ConfigurationProperties`로 | 배포 compose에 AI 서비스가 아직 없다 |
| 테스트 예시 | -183 예시 4쌍(`ai/tests/fixtures/judgment_api/`)과 전체 응답 모양 확인용 182 정답 2건(U4-08 = 예시 01, MT-02 = 공고 단위 물을 칸)을 `backend/src/test/resources/judgment/`로 복사 | BE CI는 `backend/**` 변경에만 돌아 ai 폴더를 읽으면 변경을 놓친다. 출처를 README에 적는다 |
| 가짜 서버 | JDK `com.sun.net.httpserver.HttpServer` | 연결 실패(닫힌 포트)·지연(시간 초과)을 실제 소켓으로 재현. 새 의존성 없음 |

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/` 아래.

- `domain/judgment/dto/`: contract.py와 1:1 record. 요청 `JudgmentDetailRequest`·`JudgmentBatchRequest`·`NoticeContext`·`Person`·`Member`·`History`, 응답 `JudgmentDetailResponse`·`JudgmentBatchResponse`·`BatchItem`·`Judged`·`NoticeResult`·`Track`·`Condition`·`AskField`·`NoticeAskField`·`Rank`·`Points`·`Documents` 등과 `NoticeStatus` enum. 같은 파일에 넣을 작은 record(Threshold 등)는 구현 때 판단
- `domain/judgment/client/JudgmentClient.java`: `judgeDetail(request)` → `JudgmentResult<JudgmentDetailResponse>`, `judgeBatch(request)` → 공고마다 `JudgmentResult<BatchItem>` 목록(100건 나눔 포함). 재시도·실패 분류
- `domain/judgment/client/JudgmentResult.java`, `RequestFailureReason.java`: 결과 유형
- `domain/judgment/client/JudgmentRequestFactory.java` + 입력 record(`ProfileSnapshot`·`NoticeAnswers`): 요청 스냅샷 조립
- `global/config/JudgmentClientProperties.java`, `JudgmentClientConfig.java`: 설정·`RestClient` 2개·`Clock` 빈
- `src/main/resources/application.yml`: `oinkoink.judgment.*` 기본값
- `src/test/resources/application-test.yml`: 테스트 base-url(가짜 서버가 덮어씀)
- 테스트 `src/test/java/com/oinkoink/domain/judgment/`: DTO 직렬화(`JudgmentDtoTest`), 클라이언트(`JudgmentClientTest`), 조립기(`JudgmentRequestFactoryTest`)
- `src/test/resources/judgment/`: 복사한 예시 + 출처 README
- `domain/judgment/README.md`(짧게): 패키지·결과 유형·재시도 규칙
- 결과 문서 `docs/result/backend/S15P31A303-274-judgment-api-client.md`

## 검증 — 단계 → 확인 방법

- DTO: 예시 요청 4건을 역직렬화 → 다시 직렬화 → 원본 JSON과 같은 트리(JsonNode 비교). 예시 기대 응답 4건·182 정답 응답 2건 역직렬화 후 핵심 칸(status·notice·tracks·fields_to_ask) 확인
- 클라이언트(가짜 서버): JUDGED·NOT_SUPPORTED·NOT_READY·ERROR → 해당 결과 유형 / 503 한 번 후 성공 → Success, 요청 2번 / 503 두 번 → OVERLOADED / 닫힌 포트 → CONNECTION, 재시도 1번 / 응답 지연 → TIMEOUT, 요청 1번 / 504 → TIMEOUT, 재시도 없음 / 묶음 230건 → 3덩어리, 입력 순서 유지, 한 덩어리 503 두 번이면 그 공고만 실패
- 조립기: 키 겹침·모름 우선순위·미입력 키 없음·KST 날짜(고정 Clock)
- `cd backend && ./gradlew checkstyleMain checkstyleTest test` 한 번 (test는 기존 Testcontainers 테스트 때문에 Docker 필요. 못 돌리면 사유를 결과 문서에 적는다)

## 하지 않을 것

- 프로필·답 저장소, 판정 결과 저장·재사용(-176·-236·-55)
- 계약 C3(가점 항목 단위, -275) 선반영. contract.py가 바뀌면 그 티켓 또는 후속에서 DTO를 고친다
- 배포 compose에 AI 서비스·환경변수 연결
- Python 쪽 변경, 서킷 브레이커·지표 수집

## 열린 질문

- 묶음 덩어리 하나만 실패했을 때 그 공고만 실패로 돌려주는 방식(위 표)으로 가도 되는지
- 요청 스냅샷 조립기를 DB 없는 순수 조립기로 이 티켓에 넣는 범위가 맞는지
