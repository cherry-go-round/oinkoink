# S15P31A303-252 — 내 신청 목록·상세 조회 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-252
- 브랜치: `feat/S15P31A303-252-my-applications` (최신 `origin/develop`에서 만든다)
- 완료 기준:
  - [ ] B2 목록 API(`scope`·`noticeId` 필터, 최근 등록순, 카드 항목, 다음 일정)
  - [ ] B3 상세 API, 공고 상세 기록 버튼은 B2 `noticeId` 조회로 정한다
  - [ ] 테스트 작성·통과, 07·07-6이 실 API로 동작

티켓 본문은 10/26 작성이다. 이후 정해진 것은 아래 기준을 따른다.

- **명세**: `docs/api/notice-analysis-api.md`의 B2·B3(-317, 11/04 develop 머지). 경로는 `/me/housing-applications…`다. 계획서 초안의 A23~A25는 버린다. 공고 상세 기록 버튼(초안 A25)은 B2를 `noticeId`로 부르는 방식으로 바뀌었다.
- **상태 모델**: -375의 ADR 0008(`backend/docs/adr/0008-application-status-and-completion.md`). 진행 상태에서 `CLOSED`·`AWAITING_OCCUPANCY`를 뺐다(`ApplicationStatus` 7개). 종료 목록에 속하는지는 `is_completed`로 따로 저장한다. 명세 B2·B3는 아직 `status: CLOSED`로 적혀 있다. 명세 「B2~B13 구현 전 맞출 것」대로, 구현하면서 명세를 코드에 맞춰 고친다.
- **카드 공유**: -375가 `ApplicationCardQuery`(진행 중 카드 원자료)와 `HomeApplicationsService`(판정 요약·`statusFlow` 조립)를 develop에 두었다. 252는 이것을 재사용·확장하고, 카드 조립을 따로 만들지 않는다.
- **카드 모양**: A22였던 B1과 같다(11/03 사용자 결정). 다음 일정은 재료(`dateStatus`·`date`·`time`)로 주고, 문장과 D-day는 FE가 만든다.
- **등록 API**: -310(B10·B11)이 아직 없다. "실 API로 동작"은 테스트 픽스처로 확인하고, 결과 문서에 미충족으로 남긴다. Jira 완료는 -310 뒤로 미룬다(11/04 결정 유지).

## 왜 필요한가

07 내 신청 목록, 07-6 신청 상세·종료 상세, 02 공고 상세의 기록 버튼이 읽을 API가 없다. 홈 B1(-375)만 진행 중 카드를 낸다.

## 설계

### API

| ID | Method | Endpoint | 역할 |
| --- | --- | --- | --- |
| B2 | `GET` | `/api/me/housing-applications?scope=ACTIVE\|CLOSED&noticeId=` | 07 목록, 02 기록 버튼 |
| B3 | `GET` | `/api/me/housing-applications/{applicationId}` | 07-6 상세·종료 상세 |

`/api` 접두사는 -375 B1 컨트롤러(`/api/me/home/applications`)를 따른다.

- `scope`:
  - `ACTIVE`: `not is_completed`. `UNKNOWN`과, 종료 목록으로 옮기기 전의 `CONTRACTED`를 포함한다. B1과 같은 기준이다.
  - `CLOSED`: `is_completed`.
  - 값이 없으면 전체를 준다.
  - 모르는 값이면 `400` 공통 입력 오류다.
- `noticeId`: 서비스 공고 id(`notice.service_notice_id`). 없는 공고이거나 직접 입력 기록뿐이면 `items: []`이고, 오류로 답하지 않는다.
- 정렬: `created_at desc, housing_application_record_id desc`. 정렬 파라미터는 두지 않는다.
- B3에서 남의 기록이나 없는 기록이면 `404 APPLICATION_NOT_FOUND`다. 남의 기록이 있다는 사실을 드러내지 않기 위해서다.
- `applicationId`가 숫자가 아니면 `404`로 답한다. 같은 이유다.

### -375 계약 재사용·확장

| 대상 | 지금(-375) | 252 변경 |
| --- | --- | --- |
| `ApplicationCardQuery` | `findActiveCards(memberId)`, `Card` 8칸 | 필터를 받는 `findCards(memberId, filter)`와 단건 `findCard(memberId, id)`를 더한다. `Card`에 `completed`·`terminationReason`·`statusRecordedAt`·`noticeVersionId`·`ruleRevision`을 더하거나, 252 전용 행 타입을 둔다. `findActiveCards`의 결과·SQL은 바꾸지 않는다 |
| `HomeApplicationsService`의 `assessment()`·`flow()` | private | 같은 패키지의 공용 클래스(`ApplicationCardParts`, 가칭)로 옮기고 B1·B2·B3이 함께 쓴다. `flow()`는 아래 규칙으로 바꾼다. 그래서 당첨 먼저 공고에서 B1 `statusFlow`가 `STANDARD`에서 `STANDARD_NO_DOC_TARGET`으로 바뀐다 |
| `ApplicationFlow` | `STANDARD`·`HOUSING_SEARCH` | `STANDARD_NO_DOC_TARGET`(`UNKNOWN`·`SUBMITTED`·`SELECTED`·`RESERVE`·`CONTRACTED`)을 더한다 |
| `ActiveApplicationNoticeQuery`(-374) | `LINKED`이고 완료되지 않은 공고 id | 바꾸지 않는다. 계약 대조 테스트만 더한다 |

-375 코드를 옮기는 일과 B1 `statusFlow`가 바뀌는 일은 홍석호에게 알린다.

### `statusFlow` 규칙

명세 「Reference · 신청 관리 코드」의 「정하는 규칙」을 위에서부터 차례로 적용한다. 일정은 공고 현재 버전·현재 규칙 차수의 `NoticeQuery.findSchedule`에서 읽는다(다음 일정과 같은 조회).

| 순서 | 조건 | 결과 |
| --- | --- | --- |
| 1 | 공고 미연결, 또는 `supply_frame` 미매핑 | `null` |
| 2 | `supply_frame`이 `SEARCH` | `HOUSING_SEARCH` |
| 3 | 일정이 하나도 없음(공개한 규칙 차수가 없을 때 포함) | `STANDARD` |
| 4 | `DOC_TARGET_ANNOUNCE`가 있음 | `STANDARD` |
| 5 | `DOC_SUBMIT`이 `WINNER_ANNOUNCE`보다 앞 | `STANDARD` |
| 6 | 그 밖 | `STANDARD_NO_DOC_TARGET` |

- 5의 "앞": 두 일정 모두 `FIXED`이고 날짜가 있으면 시작 날짜로 비교한다. 그렇지 않으면 공고 기재 순서(`findSchedule` 결과 순서)로 비교한다. 둘 중 하나라도 없으면 5를 만족하지 않는다.
- 판정은 신청 구분과 관계없이 공고 일정 전체로 한다. 흐름은 공고 절차이기 때문이다.
- 정정으로 흐름이 바뀌어 저장된 `status`가 선택지에 없어도 `status`는 그대로 낸다(명세대로 FE가 첫 칸으로 그린다).
- 규칙은 `…/domain/ApplicationFlowRule`(가칭, 순수 함수: `supplyFrame`·일정 목록 → 흐름)에 둔다. 공용 클래스가 이것을 부른다.

### B2 카드

명세 B2 Response를 따른다. B1 칸에 `terminationReason`·`statusRecordedAt`·`priorityCategory`·`nextSchedule`을 더한다. `multipleApplicationNotice`는 B2에 없다.

| 필드 | 연결 기록(`LINKED`) | 직접 입력(`MANUAL`) |
| --- | --- | --- |
| `noticeId`·`noticeTitle`·`agency`·`corrected` | B1과 같다(-375 SQL·`versionNo > 1`) | `null`·`manual_notice_name`·`manual_metadata_json.agency`·`false` |
| `statusFlow` | 아래 「`statusFlow` 규칙」. B1도 같은 규칙을 쓴다 | `null` |
| `completed` | `is_completed`. 명세에 새로 더하는 칸 | 같음 |
| `status` | 실제 진행 상태 그대로(7개). `CLOSED`를 만들지 않는다 | 같음 |
| `terminationReason` | 저장값(`NOT_SELECTED`·`WITHDRAWN`·`OTHER`). 계약 완료로 종료한 기록은 `null`이고, FE는 `completed && status == CONTRACTED`로 「계약 완료로 기록」을 그린다 | 같음 |
| `statusRecordedAt` | `updated_at`. 상태가 아닌 칸을 고쳐도 바뀐다는 한계를 명세에 적는다 | 같음 |
| `applicantType`·`supplyClass` | B1과 같다 | `null` |
| `priorityCategory` | `null`. 저장 칸이 없어 -310이 저장을 만들면서 채운다 | `null` |
| `assessment` | B1과 같다. 종료 기록이면 `null` | `null` |
| `nextSchedule` | 아래 규칙. 종료 기록이면 `null` | `null` |

**다음 일정 규칙** (명세가 "-252 규칙"으로 미룬 부분. 11/04 결정 1을 새 상태 모델에 맞춤)

- 공고 **현재 버전·현재 규칙 차수**의 일정(`NoticeQuery.findSchedule`)에서 고른다. 정정으로 바뀐 일정을 보여야 하기 때문이다.
- 기록의 신청 구분에 맞는 일정과 공통 일정(`trackId null`)만 쓴다. 신청 구분이 없으면 공통 일정만 쓴다.
- 신청 상태별 후보 event(앞에서부터 우선):

  | `status` | 후보 event |
  | --- | --- |
  | `SUBMITTED` | `DOC_TARGET_ANNOUNCE` → `WINNER_ANNOUNCE` |
  | `DOCUMENT_TARGET` | `DOC_SUBMIT` → `WINNER_ANNOUNCE` |
  | `SELECTED`·`RESERVE`·`HOUSING_SELECTED` | `HOUSE_SEARCH_DEADLINE`(물색형) → `CONTRACT` |
  | `UNKNOWN` | 위 전체 순서에서 아직 지나지 않은 첫 일정 |
  | `CONTRACTED` | 없음(`null`). FE가 축하 문구를 그린다 |
  | 완료 기록(`is_completed`) | 없음(`null`) |

- "아직 지나지 않음": `FIXED`면 비교 날짜(기간이면 끝 날짜)가 오늘(KST) 이후다. `TBD`·`INDIVIDUAL_NOTICE`는 날짜가 없으므로 지나지 않은 것으로 본다.
- 모양은 명세 B2와 같다: `event`·`point`·`sourceLabel`·`dateStatus`·`date`·`time`. `point`는 시작과 끝이 다른 기간 일정이면 `END`(끝 날짜·시각), 하루짜리면 `null`(시작 값, 없으면 끝 값)이다. A21과 같은 기준이다.

### B3 상세

명세 B3 Response를 따른다. 공고 정보는 주지 않는다(FE가 `noticeId`로 A14를 부른다).

- `manualNotice`: `manual_notice_name`과 `manual_metadata_json`의 `agency`·`url`. 연결 기록이면 `null`.
- `track`: 기록의 `apply_track_id` → `{trackId, applicantType, supplyClass}`. 없으면 `null`.
- `priorityCategory`·`answers`: `null`(B2와 같은 이유).
- `assessment`·`statusFlow`·`completed`·`status`·`terminationReason`·`statusRecordedAt`: B2와 같다.
- `submissions[]`: `document_submission_fact`를 `stage` 순서(`APPLY`·`REVIEW`·`CONTRACT`·`AFTER_HOUSING`)로 읽는다. 없으면 `[]`. 쓰기(B5·B6)는 -186 몫이다.

### 공고 상세 기록 버튼

B2를 `scope` 없이 `noticeId`로 부른 결과의 건수로 FE가 정한다(명세 B2 표). 종료 기록도 센다. BE는 따로 할 일이 없다. 테스트로 0건·1건·2건 이상(진행 중·종료 섞임)을 확인한다.

### 코드 위치

경로의 `…/`는 `backend/src/main/java/com/oinkoink/domain/housingapplication/`다.

| 할 일 | 위치 |
| --- | --- |
| 목록·단건 카드 원자료 | `…/application/ApplicationCardQuery`, `…/infrastructure/JdbcApplicationCardQuery` 확장 |
| 판정 요약·`statusFlow` 공용 조립 | `…/application/ApplicationCardParts`(가칭, -375에서 옮김) |
| 다음 일정 규칙 | `…/domain/NextScheduleRule` |
| 제출 기록 읽기 | `…/infrastructure/JdbcApplicationRecordReader`(가칭) 또는 카드 조회에 합침 |
| 흐름 | `…/application/MyApplicationService` |
| 응답 | `…/application/MyApplicationListResponse`·`MyApplicationDetailResponse`, `ApplicationScope`, `ApplicationNotFoundException` |
| HTTP | `…/presentation/MyApplicationController`·`MyApplicationExceptionHandler`(공통 처리기가 있으면 그것을 쓴다) |

## 할 일 — 파일 단위

- `…/application/ApplicationCardQuery.java`·`…/infrastructure/JdbcApplicationCardQuery.java`: 필터 목록·단건 조회 추가
- `…/application/HomeApplicationsService.java`: `assessment()`·`flow()`를 공용 클래스로 옮기고 그것을 부른다. 동작은 바꾸지 않는다
- `…/application/`: `ApplicationCardParts`, `MyApplicationService`, 응답·필터·예외 타입
- `…/domain/NextScheduleRule.java`
- `…/domain/ApplicationFlow.java`: `STANDARD_NO_DOC_TARGET` 추가. `…/domain/ApplicationFlowRule.java`: 흐름 규칙 6단계
- `…/presentation/MyApplicationController.java` 등
- 남은 `.gitkeep` 삭제(파일이 생긴 계층만)
- `backend/src/main/java/com/oinkoink/domain/README.md`: housingapplication 구현 상태 갱신
- `docs/api/notice-analysis-api.md`:
  - B2·B3를 코드에 맞춘다:
    - `completed` 추가, `status`에서 `CLOSED` 제거, `terminationReason`에서 `CONTRACT_COMPLETED` 제거
    - `scope=CLOSED`를 `is_completed` 기준으로 고친다
    - B1·B2 `statusFlow` 설명에 `STANDARD_NO_DOC_TARGET`과 규칙 5의 "앞" 비교 방법을 적는다
    - `statusRecordedAt`은 `updated_at`이라고 적고, `status_changed_at` 추가 문구를 지운다
    - `priorityCategory`·`answers`는 -310 전까지 `null`이라고 적는다
  - 「B2~B13 구현 전 맞출 것」의 종료 표현·`STANDARD_NO_DOC_TARGET` 행을 해결로 정리하고, 계약 완료 이동(-186) 행은 남긴다
  - B2 `nextSchedule` "-252 규칙"을 위 규칙으로 잇는다
- 테스트(`backend/src/test/...`):
  - `housingapplication/application-fixture.sql`: 기존 공고 샘플 위에 연결·직접 입력, 진행 중·`UNKNOWN`·`CONTRACTED`(미완료·완료)·미선정 완료, 남의 기록, 같은 공고 2건(진행 중 1·종료 1), 제출 기록 1건
  - `MyApplicationServiceTest`(Testcontainers):
    - `scope` `ACTIVE`·`CLOSED`·없음, 정렬, `noticeId` 필터(0·1·2건, 없는 공고)
    - 직접 입력 카드(공고 필드 `null`, 일정 없음), 신청 구분 유무
    - 다음 일정: `FIXED`·`TBD`·`INDIVIDUAL_NOTICE`, 지난 일정 건너뛰기, `CONTRACTED`·완료 기록 `null`
    - 상세(연결·직접 입력, 제출 기록), 남의 기록 404
  - 계약 대조(같은 픽스처를 쓰므로 `MyApplicationServiceTest` 안의 테스트로 둔다): `findNoticeIds`가 `ACTIVE` 목록 중 `LINKED` 기록의 공고 집합과 같은지
  - `HomeApplicationsServiceTest`: 공용 클래스로 옮긴 뒤에도 통과. 당첨 먼저 공고 카드가 `STANDARD_NO_DOC_TARGET`인지 확인을 더한다
  - `NextScheduleRuleTest`(단위)
  - `ApplicationFlowRuleTest`(단위): 규칙 1~6, 규칙 5의 날짜 비교·기재 순서 비교. `ApplicationFlowTest`에 새 흐름의 허용 상태를 더한다
  - 픽스처: 당첨 먼저 공고가 샘플에 없으므로, 일정만 다른 테스트 공고를 픽스처에 만든다
  - `MyApplicationControllerTest`(WebMvc): JSON 모양, 잘못된 `scope` 400, 404 코드
  - `OpenApiDocumentationTest`: 경로 수와 요약 갱신

## 검증 — 단계 → 확인 방법

- `backend/`에서 `.\gradlew.bat build`(Docker Desktop 켬, Checkstyle·NullAway·테스트 포함) → 성공, 실패 0
- 가독성 지침(`docs/conventions/backend/readability.md`)·메서드 네이밍 지침에 맞춰 선언·생성·사용부를 검토하고, 결과 문서에 따로 적는다
- 실 API 확인: 등록 API가 없어 앱 화면에서는 확인할 수 없다. 테스트 픽스처와 MockMvc 실제 JWT 호출로 대신하고, 미충족 여부를 결과 문서에 적는다

## 하지 않을 것

- 신청 기록 등록·입력 수정(-310 B10~B13), 상태 변경·제출 기록 쓰기·삭제(-186 B4~B7)
- `ActiveApplicationNoticeQuery`·`findActiveCards`의 시그니처·SQL 변경
- 서류 준비 n/m·서류 카드(-187), 중복신청 안내(-188·-376), 다음 할 일 안내(-243)
- 대기자 모집 흐름: 추출 데이터에 판별 칸이 없다(명세 `statusFlow`)
- 개발 DB 실제 공고로 흐름 규칙 확인(명세 B2 추가 확인): 당첨 먼저 공고 샘플이 없어 픽스처로만 확인하고, 결과 문서에 남긴다
- 새 DB 칸(`status_changed_at`, 선정순위·입력값 저장): 상태 변경(-186)·등록(-310)에서 쓰기와 함께 정한다
- A14 응답 변경

## 열린 질문

**11/04 사용자 결정(2차)**: 명세와 코드가 다르면 코드(-375 구현·ADR 0008·현재 DB)를 따르고, 명세를 코드에 맞춰 고친다. 그래서 1은 A, 3은 B, 4는 A, 5는 추천안으로 정한다. 3·4는 DB에 칸이 없으므로 새 칸을 만들지 않는다. 2는 예외로 A다. 명세 규칙대로 `STANDARD_NO_DOC_TARGET`을 넣는다. 넣지 않으면 당첨 먼저 공고에 「서류제출 대상」이 잘못 보이기 때문이다(11/04 사용자 결정 3차).

11/04 결정 중 유지하는 것: 다음 일정은 현재 버전 기준(위 규칙), `assessment`는 A안 재사용 판정(-375가 구현함), "실 API로 동작"은 미충족으로 남기고 Jira 완료는 -310 뒤로 미룬다. 초안의 2(`statusFlow`)·4(A25 분리·제출 기록 제외)·6(이름)은 명세와 -375로 정해져 아래로 대체한다.

1. **종료 표현**: 명세 B2·B3는 `status: CLOSED` + `terminationReason`(`CONTRACT_COMPLETED` 포함)이다. DB(ADR 0008)는 `is_completed` + 진행 상태 + 사유(`NOT_SELECTED`·`WITHDRAWN`·`OTHER`, 계약 완료는 사유 없음)다.

   | 선택지 | 응답 | 장단점 |
   | --- | --- | --- |
   | A(추천) | `completed: boolean`을 더하고 `status`는 실제 진행 상태를 그대로 낸다. `terminationReason`은 저장값이다. 종료 카드 「계약 완료로 기록」은 `completed && status == CONTRACTED`로 그린다. 명세를 이에 맞춰 고친다 | DB·ADR과 같아 변환이 없다. FE가 명세 초안과 다른 칸을 읽어야 한다 |
   | B | 완료 기록은 `status: CLOSED`로 바꿔 내고, 계약 완료면 `terminationReason: CONTRACT_COMPLETED`를 만든다 | 명세 초안을 유지한다. ADR이 뺀 `CLOSED`를 응답에서 다시 만들고, 미선정 기록의 원래 진행 상태가 사라진다 |

2. **`statusFlow` 규칙**: 명세는 `supply_frame`과 일정으로 `STANDARD_NO_DOC_TARGET`까지 정한다. -375 B1은 `COMPLEX`·`UNIT` → `STANDARD`, `SEARCH` → `HOUSING_SEARCH`만 낸다.

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A | 명세 규칙 6단계를 공용 클래스에 구현하고 B1·B2·B3이 함께 쓴다. `ApplicationFlow`에 `STANDARD_NO_DOC_TARGET`을 더한다 | 홈·목록이 같다. B1 응답과 -375 코드가 바뀌므로 홍석호 확인이 필요하다. 당첨 먼저 공고 샘플이 없다 |
   | B(추천) | -375 매핑을 그대로 공유하고 `STANDARD_NO_DOC_TARGET`은 후속 티켓으로 둔다. 명세의 「맞출 것」 행은 남긴다 | 이번 범위가 작고 B1을 건드리지 않는다. 당첨 먼저 공고에 「서류제출 대상」이 보이는 문제가 남는다 |

3. **`statusRecordedAt`**: 명세는 `status_changed_at` 칸을 추가한다고 적었지만 DB에 없다.

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 252에서 마이그레이션으로 `status_changed_at timestamptz not null default clock_timestamp()`를 더하고, 기존 행은 `updated_at`으로 채운다. 쓰기(-186·-310)가 상태를 바꿀 때 갱신한다 | 명세대로다. 252에 마이그레이션이 들어간다 |
   | B | 칸을 만들지 않고 `updated_at`을 낸다 | 단순하다. 상태 말고 다른 칸을 고쳐도 시각이 바뀐다 |

4. **`priorityCategory`·`answers`**: 저장할 칸이 DB에 없다. 등록(B10, -310)이 저장 모양을 정한다.

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 252는 두 칸을 응답에 두되 연결 기록도 `null`로 낸다. -310에서 저장을 만들면서 채운다. 명세에 그 상태를 적는다 | 저장 설계를 -310 한 곳에서 한다. 그 전까지 FE는 연결 기록의 선정순위를 못 그린다 |
   | B | 252에서 저장 칸(마이그레이션)까지 정하고 읽는다 | 응답이 완성된다. 등록 요청 모양이 없는 상태에서 저장 모양을 먼저 정해야 한다 |

5. **브랜치 기준**: 지금 작업 트리는 -406 커밋(`76b53c4`, develop 미머지)에 있다. 252 브랜치는 `origin/develop`에서 만든다(추천). -406도 `notice-analysis-api.md`를 고치므로, 머지 순서에 따라 명세 충돌을 풀어야 할 수 있다.
