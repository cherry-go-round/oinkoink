# S15P31A303-274 — 판정 API 호출 클라이언트·DTO 구현

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-274
- 브랜치: `feat/S15P31A303-274-judgment-api-client`
- 계획서: [S15P31A303-274-judgment-api-client.md](../../plan/backend/S15P31A303-274-judgment-api-client.md)
- 한 줄 요약: Java가 Python 판정 API를 부르는 DTO·클라이언트·결과 유형·요청 스냅샷 조립기를 만들고, -183 예시 4쌍 왕복과 가짜 서버로 실패 처리(-249)를 테스트했다.

## 2. 구조

`backend/src/main/java/com/oinkoink/` 아래.

| 위치 | 내용 |
| --- | --- |
| `domain/judgment/dto/` (31개) | contract.py와 1:1 record. 요청 `JudgmentDetailRequest`·`JudgmentBatchRequest`·`NoticeContext`·`Person`·`Member`·`History`, 응답 `JudgmentDetailResponse`·`JudgmentBatchResponse`·`BatchItem`·`Track`·`Condition`·`AskField`·`NoticeAskField` 등, `NoticeStatus` enum |
| `domain/judgment/client/JudgmentClient.java` | `judgeDetail`·`judgeBatch`. 재시도·실패 분류·100건 나눔 |
| `domain/judgment/client/JudgmentResult.java`, `RequestFailureReason.java` | sealed 결과 유형과 요청 실패 까닭 |
| `domain/judgment/client/JudgmentRequestFactory.java`, `ProfileSnapshot.java`, `NoticeAnswers.java` | 요청 스냅샷 조립(-270 D27) |
| `domain/judgment/client/JudgmentJsonMapper.java` | 판정 API 전용 JSON 변환기 |
| `domain/judgment/README.md` | 패키지·결과 유형·실패 처리·스냅샷 규칙 |
| `global/config/JudgmentClientProperties.java`, `JudgmentClientConfig.java` | `oinkoink.judgment.*` 설정, 클라이언트·조립기 빈 |
| `src/main/resources/application.yml` | base-url(`JUDGMENT_API_BASE_URL`, 기본 `http://localhost:8000`)·시간 상한 기본값 |
| `src/test/resources/application-test.yml` | 테스트용 base-url(진짜 판정 API를 부르지 않음) |
| `src/test/java/com/oinkoink/domain/judgment/` | `JudgmentDtoTest`, `JudgmentClientTest`, `JudgmentRequestFactoryTest` |
| `src/test/resources/judgment/` | -183 예시 8개(`api/`), 182 정답 2개(`cases/`), 출처 README |

## 3. 코드

- **DTO**: Java record로 contract.py의 칸을 그대로 옮겼다. 상속(`DetailRequest`←`NoticeContext`, `NoticeAskField`←`AskField`)은 record가 상속을 못 해 칸을 펼쳐 적었다. 코드 값은 `status`만 enum이고 나머지는 `String`이다. 계약이 초안이라 코드가 늘어도 역직렬화가 깨지지 않게 했다. 값 타입이 섞이는 칸(`ScopeUnit.value`, `Threshold.value`, `user_value`, `facts`)은 `Object`·`Map<String, Object>`다.
- **JSON**: 앱 전체 Jackson 설정을 건드리지 않으려고 판정 API 전용 `JsonMapper`를 쓴다. snake_case, null 칸 빼기(Python 목록 칸은 null을 받지 않고 빠지면 기본값), 모르는 칸 무시. Spring Boot 4라 Jackson 3(`tools.jackson`)이다.
- **클라이언트**: `RestClient` + JDK `HttpClient`. 응답 시간 상한이 상세·묶음으로 달라 `RestClient`를 둘 만들고 `HttpClient`(연결 0.3초)는 함께 쓴다. `exchange`로 상태 코드를 직접 보고 503 → OVERLOADED(재시도), 504 → TIMEOUT, 그 밖 → BAD_RESPONSE로 나눈다. 입출력 예외는 원인 사슬에서 `ConnectException`·`HttpConnectTimeoutException`이면 연결 실패(재시도), `HttpTimeoutException`이면 TIMEOUT으로 나눈다. 본문을 못 읽거나 `status`가 없으면 BAD_RESPONSE다.
- **묶음**: 100건씩 나눠 가상 스레드로 동시에 보내고 덩어리 순서대로 이어 붙인다. 응답 공고 수·id·순서가 보낸 것과 다르면 그 덩어리를 BAD_RESPONSE로 본다. request_id는 덩어리 모두 같은 값(로그를 묶어 보려고)이다.
- **조립기**: 프로필 사실값에서 null 값과 "모름" 키를 뺀 뒤 이 공고 답을 덮어쓴다. 공고에서 답하면 "모름"에서 빼고, 공고에서 "모름"이면 값을 뺀다. 묶음 요청은 사람 스냅샷이 하나라 공고 답을 넣지 않고 프로필만 쓴다. 판정일은 `Clock.system(Asia/Seoul)` 기준이고 테스트는 고정 시계로 자정 근처를 확인했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew checkstyleMain checkstyleTest test` | 성공. checkstyle 경고 0. 테스트 38개 통과: 판정 36개(DTO 14, 클라이언트 16, 조립기 6) + 기존 `OinkoinkApplicationTests`(새 `oinkoink.judgment.*` 설정으로 앱 컨텍스트가 뜸)·`DatabaseConnectionTest` |
| develop(-278 스키마 ver1.5) 반영 후 `./gradlew test --tests 'com.oinkoink.domain.judgment.*'` | 성공. 36개 통과. 복사본 U4-08·MT-02를 다시 복사한 뒤 돌렸다(바뀐 값: `schema_version` 1.2 → 1.5, MT-02 patch 한 줄. contract.py·-183 예시는 그대로) |
| `JudgmentDtoTest` | -183 예시 요청 4·응답 4, 182 정답(U4-08·MT-02) 요청·응답이 역직렬화 → 직렬화 후 원본과 같은 JSON 트리(원본 null 칸 제외). 주요 칸 값과 null 칸 빼기·snake_case 확인 |
| `JudgmentClientTest` (JDK 내장 HTTP 서버) | JUDGED → Success, NOT_SUPPORTED·NOT_READY·ERROR → 해당 유형, 503 후 성공 → 요청 2번, 503 두 번 → OVERLOADED, 504 → TIMEOUT 요청 1번, 2초 지연 → TIMEOUT 요청 1번, 닫힌 포트 → CONNECTION, 500·JSON 아님·status 없음 → BAD_RESPONSE, 230건 → 100·100·30 나눔·순서 유지·한 덩어리만 실패, 응답 공고 누락 → BAD_RESPONSE |
| `JudgmentRequestFactoryTest` | 공고 값 우선, 모름 해제·설정, null = 키 없음·0 유지, 서울 날짜, 묶음은 프로필만 |

- 생략·실행 불가 항목과 이유: 연결 실패 재시도 횟수는 세지 못했다. 닫힌 포트는 요청이 서버에 닿지 않아서다. 재시도 경로는 503 테스트로 확인했고, 연결 실패가 재시도 대상으로 분류되는 것은 코드로만 확인했다.
- 최신 기준 브랜치 반영 여부: 커밋 전 `git fetch origin` 후 `origin/develop`(dd89d2e, -278 머지)을 반영했다. 작업 브랜치에 커밋이 없어 rebase 대신 `git merge --ff-only`를 썼다. 전체 검사는 그 직전 develop(2ef1cfd) 위에서 돌렸고, -278은 백엔드 코드를 바꾸지 않아 영향받는 판정 테스트만 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge(사람이 한다). 앞의 두 기준은 위 테스트로 충족했다.
- 남은 작업·위험:
  - 계약 C3(가점 항목 단위, -275)가 들어오면 `PointItem`·`Points`를 고치고 `src/test/resources/judgment/` 예시를 다시 복사해야 한다. 복사본이라 원본이 바뀌어도 BE 테스트는 모른다.
  - 판정 API 서버 동시 계산 상한이 4라 230건 묶음처럼 덩어리 3개를 동시에 보내면 다른 요청과 겹쳐 503이 날 수 있다. 실제 부하는 -176 연결 때 본다.
  - 배포 compose에 AI 서비스·`JUDGMENT_API_BASE_URL`이 아직 없다.
- 전달 상태: 미커밋·미push·MR 없음.
