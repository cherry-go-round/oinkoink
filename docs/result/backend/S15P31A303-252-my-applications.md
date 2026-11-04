# S15P31A303-252 — 내 신청 목록·상세 조회 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-252
- 브랜치: `feat/S15P31A303-252-my-applications` (`origin/develop` `0c6527b` 기준)
- 계획서: [S15P31A303-252-my-applications.md](../../plan/backend/S15P31A303-252-my-applications.md)
- 한 줄 요약: 내 신청 목록(B2)·신청 상세(B3)를 구현했다. 홈 카드(B1)와 카드 조립을 공유하고, 신청 흐름에 `STANDARD_NO_DOC_TARGET`을 더했다. 명세 B2·B3는 -375 상태 모델(ADR 0008)에 맞춰 고쳤다.

## 2. 구조

경로의 `…/`는 `backend/src/main/java/com/oinkoink/domain/housingapplication/`다.

| 계층 | 추가·변경 | 역할 |
| --- | --- | --- |
| domain | `ApplicationFlow`(변경) | `STANDARD_NO_DOC_TARGET` 흐름과 허용 상태 추가 |
| domain | `ApplicationFlowRule`(신규) | 공급 틀·일정으로 흐름을 정하는 규칙 6단계 |
| domain | `NextScheduleRule`(신규), `ScheduleEntry`(신규) | 상태별 다음 일정 고르기, 규칙이 읽는 일정 값 |
| application | `ApplicationCardQuery`(변경) | `findCards`(범위·공고 필터)·`findCard`(본인 단건)와 `RecordedCard` 추가. `findActiveCards`는 그대로 |
| application | `ApplicationCardParts`(신규, 패키지 전용) | 공고 현재 버전·일정·흐름·판정 요약 조립. `HomeApplicationsService`에서 옮김 |
| application | `HomeApplicationsService`(변경) | 공용 조립을 쓰도록 바꿈. 응답 칸은 같다 |
| application | `MyApplicationService`, `MyApplicationListResponse`, `MyApplicationDetailResponse`, `ApplicationScope`, `ApplicationNotFoundException`, `DocumentSubmissionQuery`(신규) | B2·B3 흐름과 응답 |
| infrastructure | `JdbcApplicationCardQuery`(변경), `JdbcDocumentSubmissionQuery`(신규) | 카드 SQL 공유·필터 조회, 제출 기록 읽기 |
| presentation | `MyApplicationController`, `MyApplicationExceptionHandler`(신규) | `GET /api/me/housing-applications`, `GET /api/me/housing-applications/{applicationId}`, `404 APPLICATION_NOT_FOUND` |
| 그 밖 | 네 계층의 `.gitkeep` 삭제, `domain/README.md` 구현 상태, `docs/api/notice-analysis-api.md` B1~B3·코드표·변경 이력 | |

## 3. 코드

- **종료 표현**: DB(ADR 0008)를 따른다. `scope=CLOSED`는 `is_completed`이고, 응답에 `completed`를 더했다. `status`는 종료 기록도 마지막 진행 상태를 그대로 준다. 계약 완료로 종료한 기록은 `completed: true` + `CONTRACTED` + 사유 `null`이다. 명세의 `status: CLOSED`·`CONTRACT_COMPLETED`는 읽기(B2·B3)에서 지웠다. 쓰기(B4·B10·B11)의 같은 표현은 -186·-310 몫으로 「맞출 것」 표에 남겼다.
- **신청 흐름**: 명세 규칙 6단계를 `ApplicationFlowRule`에 두고, B1·B2·B3이 `ApplicationCardParts`를 거쳐 같은 규칙을 쓴다. 규칙 5의 「앞」은 명세에 없어서 정했다: 두 일정이 모두 확정 날짜면 시작 날짜로, 아니면 공고 기재 순서로 비교한다. 일정은 현재 버전·현재 규칙 차수 전체를 본다. 공개한 차수가 없으면 일정이 없는 것으로 보고 `STANDARD`가 된다.
- **B1 영향**: 당첨 먼저 공고의 홈 카드 `statusFlow`가 `STANDARD`에서 `STANDARD_NO_DOC_TARGET`으로 바뀐다. 다른 칸은 그대로다. 홈 카드가 일정을 한 번 더 읽는다(카드마다 `findSchedule` 1회).
- **다음 일정**: `NextScheduleRule`이 상태별 후보 event를 앞에서부터 보고, 신청 구분 일정·공통 일정 중 아직 지나지 않은 첫 일정을 고른다. 오늘(KST)은 지나지 않은 것으로 본다. 기간 일정은 `point: END`와 끝 값을 준다. 종료 기록·`CONTRACTED`·직접 입력은 `null`이다. 명세 B2에 「`nextSchedule` 규칙」 절을 더했다.
- **저장 칸이 없는 값**: `statusRecordedAt`은 `updated_at`을 낸다. `priorityCategory`·`answers`는 `null`이다. 둘 다 새 DB 칸을 만들지 않았다(11/04 결정).
- **공고 상세 기록 버튼**: 별도 API 없이 B2 `noticeId`로 처리한다. 진행 중·종료를 모두 세고, 없는 공고는 `items: []`다.
- **B3**: 본인 기록이 아니거나, 없거나, 숫자가 아닌 id는 모두 `404 APPLICATION_NOT_FOUND`다. 남의 기록이 있다는 사실을 드러내지 않는다. 제출 기록은 서류 단계 순서로 준다.

### 가독성 검토

검사 결과와 별도로 선언·생성·사용부를 함께 읽고 정리한 것이다.

- `Card`(8칸)를 넓히지 않고 `RecordedCard(card, completed, terminationReason, statusRecordedAt, manualUrl)`로 감쌌다. 홈 카드와 목록이 같은 원자료를 공유하는 것이 선언에서 보이고, -375의 `Card` 생성부·테스트는 바뀌지 않는다.
- 흐름·판정 조립을 `ApplicationCardParts.CardNotice`(버전 + 일정)로 모았다. `corrected()`·`flow()`가 같은 공고 정보에서 나오는 것이 한곳에 보인다. 홈과 목록은 `parts.findNotice(card)` 한 번으로 둘 다 읽는다.
- 규칙 클래스는 순수 함수이고, `ScheduleEntry`의 `fixed()`·`period()`·`passed()`로 판단 조건에 이름을 붙였다.
- 남은 한계: `MyApplicationListResponse.Item`은 위치 인자 15개다. 명세 JSON이 평탄한 구조라 묶지 않았다. 생성부는 `MyApplicationService.toItem` 한 곳뿐이다. `MyApplicationDetailResponse`도 13개로 같은 이유다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` (NullAway 포함) | 성공 |
| `.\gradlew.bat test --tests "com.oinkoink.domain.housingapplication.*" --tests "com.oinkoink.global.config.OpenApiDocumentationTest"` (Docker 29.7.2) | 성공. 첫 실행은 픽스처가 공개 차수 일정을 지우려다 DB 트리거(`guard_extracted_row`)에 막혀 실패했다. 규칙 차수 1을 새로 공개하는 방식으로 고친 뒤 통과 |
| `.\gradlew.bat build` (Checkstyle·NullAway·전체 테스트) | 성공. 테스트 434건, 실패 0, 건너뜀 0. 빌드 뒤에는 문서만 고쳤다 |
| `origin/develop`(`ff4871c`) 머지 뒤 `.\gradlew.bat build` | 성공. 테스트 448건, 실패 0. -406 B8과 함께 OpenAPI 경로 31개 |

테스트 구성:

- `MyApplicationServiceTest`(Testcontainers, 샘플 공고 3건 + `housingapplication/application-fixture.sql`, 오늘 2026-11-04 고정): 범위 필터·정렬, `noticeId` 필터(2건·1건·없는 공고), 연결 카드(지난 일정 건너뛰기·신청 구분), 당첨 먼저 공고 흐름, 상태 모름의 개별 안내 일정, 직접 입력·종료 카드, 상세(제출 기록 순서)·직접 입력 상세, 남의 기록·없는 id·숫자 아닌 id 404, -374 진행 중 공고 계약 대조
- `ApplicationFlowRuleTest`·`NextScheduleRuleTest`(단위): 규칙 1~6, 날짜·기재 순서 비교, 기간·미정 일정, 신청 구분 필터, 계약 완료
- `HomeApplicationsServiceTest`: 기존 2건 유지, 당첨 먼저 공고 `STANDARD_NO_DOC_TARGET` 추가
- `MyApplicationControllerTest`(WebMvc): 파라미터 바인딩·null 칸, `scope` 없음, 모르는 `scope` 400, 404 코드
- `OpenApiDocumentationTest`: 경로 28 → 30, B2·B3 요약

- 생략·실행 불가 항목과 이유:
  - 계획서의 "MockMvc 실제 JWT 호출"은 하지 않았다. 컨트롤러 테스트는 기존 컨트롤러 테스트와 같이 필터를 끄고 인증 객체를 직접 넣었다.
  - 앱 화면 확인: 등록 API(-310)가 없어서 실제 데이터로 07·07-6을 볼 수 없다.
  - 개발 DB 공고로 흐름 규칙 확인: 당첨 먼저 공고 샘플이 없어서 픽스처로만 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`0c6527b`)에서 브랜치를 만들었다. 첫 push 뒤 -406·-396이 develop에 들어와 `ff4871c`를 머지했다. `domain/README.md` 구현 상태 행과 `OpenApiDocumentationTest` 경로 수가 충돌했고, 양쪽 내용을 합쳤다(경로 29·30 → 31). B8 경로 `/api/me/housing-applications/notice-search`는 B3 `{applicationId}`보다 고정 경로가 우선이라 겹치지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준: "07·07-6이 실 API로 동작"은 등록 API(-310)가 없어 픽스처로만 확인했다. Jira 완료는 -310 뒤로 미룬다(11/04 결정).
- 남은 작업·위험:
  - B1 `statusFlow` 변경과 `HomeApplicationsService` 구조 변경을 홍석호(-375)에게 알려야 한다.
  - `statusRecordedAt`은 상태가 아닌 칸을 고쳐도 바뀐다. 상태 변경(-186)에서 `status_changed_at` 같은 칸이 필요한지 다시 본다.
  - `priorityCategory`·`answers`는 -310이 저장을 만들면서 채운다.
  - 명세 B4~B13의 `CLOSED` 표현은 -186·-310 구현 때 맞춘다.
- 전달 상태: 커밋·push 완료, [MR !168](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/168)(→ `develop`) 생성. 머지 전.
