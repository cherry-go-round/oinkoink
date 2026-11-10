# S15P31A303-535 — 저장한 주택(저장됨) 저장·변경·목록 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-535
- 브랜치: `feat/S15P31A303-535-saved-house-api` (develop 94df005, -534 머지 뒤)
- 완료 기준(Jira 본문):
  - [ ] 공고 1개 = 매물(단지 × 주택형) 1개 저장, 매물 변경(「다시 고르기」)·삭제
  - [ ] 공고별 저장한 주택 조회: 06 상자용(주택명·전용면적·보증금·월세)과 저장한 단지 카드 표시용 → **D1**
  - [ ] 저장한 공고 목록: 공고·상태 「저장됨」·다음 할 일 「신청하기」·접수 마감 D-day. B2와 같이 내릴지 따로 내릴지 → -533에서 「따로」로 정함
  - [ ] 「주택 바로보기 ›」용 키를 저장한 공고와 저장에서 이어진 신청 기록의 모든 단계 카드(종료 탭 포함)에 내린다 → **D2 (나): B2·B3 `house`**
  - [ ] 내 순위·가점은 내리지 않는다
  - [ ] 신청하러 갈 때 신청 기록으로 넘기는 경로를 정한다(B10 재사용 여부). (가정) 신청 완료로 바꿔도 「주택 바로보기」는 남는다 → **D2**
  - [ ] 테스트, FE-BE API 명세 추가

## 왜 필요한가

S4-A 화면(-538, 와이어프레임 04-2 저장 확인·04-3 저장 완료·05 신청 관리·06 공고 상세 저장한 뒤)의 「저장하기」·「다시 고르기」·「저장됨」 카드·「주택 바로보기 ›」가 이 API를 쓴다. 은진님 FE 연동 -561이 기다린다. 표는 -533(ADR 0021, `notice_house_like.saved_at`), 찜은 -534(F1~F3)에서 만들었다.

## 명세 재점검 (노션 「FE-BE API 명세서(11/02)」)

- Drive 사본은 11/09 11:12 수정본 그대로다. 저장됨 API는 없다. 저장소 명세에 F4~F6으로 먼저 쓴다. 노션 반영은 지영님.

## 지금 코드에서 확인한 것

| 확인한 것 | 내용 | 설계에 주는 뜻 |
| --- | --- | --- |
| `notice_house_like.saved_at` | 회원·공고마다 하나(부분 유일 인덱스) | 저장을 옮길 때 같은 트랜잭션에서 이전 행을 먼저 비워야 한다 |
| F1(-534) `likes[].saved` | 저장한 주택이면 카드 값과 함께 `saved: true` | 06 상자(주택명·전용면적·보증금·월세)는 F1로 그릴 수 있다 → D1 |
| `housing_application_record.actual_target_json` | 아직 아무 코드도 쓰지 않는다. B10(-310) 등록도 이 칸을 쓰지 않는다 | ADR 0021의 「신청 기록으로 넘길 때 복사」를 하려면 가은님 B10을 바꿔야 한다 → D2 |
| B2(-252)·B1(-375) 카드 | 신청 기록 카드에 주택 칸이 없다. 둘 다 다른 분 코드 | 「주택 바로보기」를 B2에 넣으려면 B1·B2·B3을 바꿔야 한다 → D2 |
| `NextScheduleRule.findUpcoming` | 후보 일정 종류를 앞에서부터 보고 지나지 않은 첫 일정을 고른다. 접수 일정은 `APPLY` | 저장됨 카드의 「접수 마감 D-n」을 같은 규칙으로 고를 수 있다 |
| `NoticeRecordCountQueryRepository` | 회원의 공고별 신청 기록 수(B8 -406이 씀) | 「같은 공고에 신청 기록이 있으면 저장됨 카드를 내리지 않는다」에 그대로 쓴다 |
| B2 조회(`JdbcApplicationRecordQueryRepository`) | housingapplication 조회가 공고 제목·기관을 `housing.notice`·`notice_version`에서 같이 읽는다 | 저장됨 카드의 제목·기관도 같은 방식으로 읽는다 |

## 결정할 것 — 선택지와 추천

### D1. API 번호와 주소

F1~F3(-534) 다음 번호를 쓴다.

| ID | Method | Endpoint | 역할 |
| --- | --- | --- | --- |
| F4 | `PUT` | `/me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}` | 이 주택으로 저장(04-2 「저장하기」, 06 「다시 고르기」 뒤). 이미 다른 주택이 저장돼 있으면 옮긴다. 같은 주택이면 그대로(멱등) |
| F5 | `DELETE` | `/me/notices/{noticeId}/saved-house` | 저장 취소. 찜은 남는다. 저장한 주택이 없어도 200 |
| F6 | `GET` | `/me/saved-houses` | 신청 기록이 아직 없는 공고의 저장한 주택 목록(공고마다 하나). 신청 관리 「저장됨」 카드가 쓴다(D3) |

- 공고별 저장한 주택 조회(06 상자)는 **새 API를 만들지 않는다(추천).** F1에 이미 `saved`와 카드 값(이름·전용면적·보증금·월세)이 있다. 06은 F1 `likes[]`에서 `saved: true`인 찜을 쓴다.
  - 대안: `GET /me/notices/{noticeId}/saved-house`를 따로 만든다. F1과 같은 값을 두 번 만드는 셈이라 고르지 않았다.

### D2. 신청 기록 카드의 「주택 바로보기 ›」 — **(나)로 정함(11/10 지영)**

신청 기록 표의 빈 칸 `actual_target_json`(「회원이 실제 신청했다고 기록한 신청 대상」)에 주택을 적어 두고, 신청 관리 카드가 그 칸을 읽는다. ADR 0021 그대로다(새 ADR 없음).

| 할 일 | 고칠 곳(담당) | 내용 |
| --- | --- | --- |
| 신청 기록 등록 때 옮겨 적기 | B10 `HousingApplicationRecordService.createLinked`·`ApplicationRecordWriter.LinkedRecord`·`JdbcApplicationRecordWriter`(가은님 -310) | 그 공고에 저장한 주택이 있으면 그 찜한 주택(이름표 × 주택형)을 `actual_target_json`에 넣는다. 없으면 비운다(「주택을 고르지 않은 기록」) |
| 신청 관리 카드에 주택 내리기 | B2·B3 `MyApplicationService`·`MyApplicationListResponse.Item`·`MyApplicationDetailResponse`(가은님 -252) | 기록마다 `house: {recruitUnitId, houseType}`. 이름표를 지금 차수의 주택으로 바꿔 내리고(-534 `CurrentHouses`), 지금 공고에 없으면 `null`. 주택 이름은 내리지 않는다(Jira 「고른 주택 이름은 카드에 내리지 않는다」) |
| 홈 카드(B1) | 바꾸지 않는다(석호님 -375) | 와이어프레임 홈 카드에 「주택 바로보기」가 없다 |

- 크기: 다른 분 코드 파일 6개쯤(B10 3, B2·B3 3)과 그 테스트 2~3개(응답 record에 칸이 하나 늘어 생성자를 고친다). 기록 요약 `RecordSummary`는 여러 테스트가 만들어서 건드리지 않고, 주택은 따로 읽는 조회로 붙인다.
- FE 영향: B2·B3 응답에 칸이 **하나 늘 뿐**이라 지금 FE 신청 관리 화면은 깨지지 않는다. -561이 새 칸을 쓴다.
- 리뷰: B10·B2·B3을 바꾸므로 가은님께 미리 알리고(11/10 지영이 전달), MR에서 바뀐 부분을 봐 달라고 한다. 가은님이 따로 할 일은 없다.

### D2-1. 언제 옮겨 적을까 — **등록 때 한 번만으로 정함(11/10 지영)**

신청 기록을 먼저 만들고 나중에 저장하는 경우(그 기록에는 주택이 없음)는 무시한다.

| 선택지 | 내용 |
| --- | --- |
| **신청 기록 등록(B10) 때 한 번만 (정함)** | 그때 저장한 주택을 적고, 나중에 「다시 고르기」·찜 풀기를 해도 이미 만든 기록은 바꾸지 않는다. 칸 설명 「현재 공고별 응답의 선택값을 계속 참조하지 않는다」와 같다. 신청 기록을 먼저 만들고 나중에 저장하면 그 기록에는 주택이 없다 |
| 저장(F4) 때 같은 공고의 빈 기록도 채운다 | 기록을 먼저 만든 경우도 버튼이 생긴다. 대신 「실제 신청 대상을 자동으로 바꾸지 않는다」는 칸 뜻과 어긋날 수 있다 |

- 「신청하러 갈 때 신청 기록으로 넘기는 경로」: 새 API 없이 B10을 그대로 쓴다. FE는 지금처럼 B10으로 기록을 만들고, BE가 저장한 주택을 옮겨 적는다.

### D3. 저장됨 카드(F6)에 무엇을 내릴까

| 선택지 | 내용 |
| --- | --- |
| **신청 기록이 아직 없는 공고의 저장한 주택만 (추천)** | 같은 공고에 공고 연결 신청 기록이 하나라도 있으면(종료 포함) F6에서 뺀다. 그 공고는 B2 카드(+ `house`)로 보인다. FE는 F6을 「진행 중」 탭 맨 위에 그대로 붙인다 |
| 모두 내리고 `applied` 표시 | FE가 한 번 더 걸러야 한다. (나)에서는 기록 카드가 주택을 스스로 알아 필요 없다 |

- 지금 공고에 그 주택이 없으면(재추출로 단지가 사라짐, F1과 같은 기준) F6에서도 뺀다.

### D4. 저장 조건과 오류

| 선택지 | 내용 |
| --- | --- |
| **찜한 주택만 저장한다 (추천, ADR 0021)** | 지금 공고에 없는 주택 404 `HOUSE_NOT_FOUND`(F2와 같음), 찜하지 않은 주택 409 `HOUSE_NOT_LIKED`. 화면 흐름(찜 → 월드컵·찜 1개 → 저장)에서는 늘 찜한 주택만 저장한다 |
| 저장하면서 찜도 같이 한다 | 오류가 하나 줄지만 「찜하지 않은 주택은 저장할 수 없다」(ADR 0021)와 다르다 |

### D5. 업무 규칙을 둘 곳 (애그리거트 루트)

| 선택지 | 내용 |
| --- | --- |
| **domain에 「공고별 찜」 루트 `NoticeHouseLikes`를 둔다 (추천)** | 한 회원 × 한 공고의 찜 목록을 받아 `saveHouse(LikedHouse)`가 「찜한 주택만」을 검사하고 「저장 표시를 옮길 행(이전 저장 → 새 저장)」을 돌려준다. 저장소는 그대로 한 트랜잭션에 반영한다. 애그리거트 구조 「공고별 찜(저장한 주택은 하나 이하)」을 코드로 옮긴 것이다(-534 검토에서 -535로 미룬 것) |
| 서비스에서 바로 검사한다 | 클래스가 하나 줄지만 업무 규칙이 application에 들어간다(`backend/AGENTS.md` 「업무 규칙은 domain」과 다름) |

### D6. 저장됨 카드의 「접수 마감」 일정

- F6 항목마다 `nextSchedule`을 B2와 같은 모양으로 준다. 후보 일정은 `APPLY`(접수) 하나이고 `NextScheduleRule.findUpcoming`을 그대로 쓴다. 문장과 D-day는 FE가 만든다(B2와 같음).
- 신청 구분: 저장은 신청 구분과 무관해서 공고 공통 `APPLY` 일정을 먼저 보고, 없으면 신청 구분별 `APPLY` 일정 중 가장 이른 것을 쓴다. 접수가 끝났으면 `nextSchedule: null`(FE는 「접수 마감」).
- 시연 공고(N-SH428)의 `APPLY` 일정이 공통인지 개발 DB에서 확인한다(읽기만). → 11/10 확인: 현재 차수 4의 `APPLY` 두 건(인터넷 9/9~9/11, 방문 9/10~9/11) 모두 공통이다. 오늘(11/10) 기준으로는 지났으므로 시연 때 F6 `nextSchedule`은 `null`(「접수 마감」)이다

## 할 일 — 파일 단위 (housingapplication 모듈)

- `domain/NoticeHouseLikes.java`(D5): 공고별 찜 루트. `saveHouse`와 저장 옮김 결과 record, 생성자가 「저장한 주택은 찜한 주택 중 하나」를 확인한다. `domain`의 업무 예외 `HouseNotLikedException`. 저장 취소(F5)는 지킬 규칙이 없어 저장소를 바로 부른다(구현 중 정리)
- `domain/SavedHouseScheduleRule.java`(D6): 공통 접수 먼저, 없으면 신청 구분별 접수 중 가장 이른 것(구현 중 domain 규칙으로 뺌). B2와 같은 응답 모양은 `MyApplicationListResponse.NextSchedule.of`로 두 서비스가 같이 쓴다
- `application/SavedHouseService.java`: F4~F6 흐름. 지금 버전·주택 바꾸기는 -534 `CurrentHouses`를 재사용하고, 읽는 코드는 `CurrentHousesService`로 빼서 찜·저장·B2·B3이 같이 쓴다(구현 중 정리)
- `application/HouseLikeQueryRepository.java`·`infrastructure/JdbcHouseLikeQueryRepository.java`: 회원의 저장한 주택 목록(공고 제목·기관 포함) 조회 추가
- `infrastructure/HouseLikeRepository.java`: 저장 표시 옮기기·비우기 추가
- `application/dto/response/SavedHouseResponse.java`(F4), `SavedHousesResponse.java`(F6)
- `presentation/SavedHouseController.java`·`api/SavedHouseApi.java`·`api/SavedHouseExamples.java`, 예외 처리(404·409)
- B10(D2): `ApplicationRecordWriter.LinkedRecord`에 찜한 주택 칸, `JdbcApplicationRecordWriter` insert에 `actual_target_json`, `HousingApplicationRecordService.createLinked`가 저장한 주택을 찾아 넘김
- B2·B3(D2): 기록 id별 실제 신청 대상을 읽는 조회(새 `ApplicationTargetQueryRepository`), `MyApplicationService`가 지금 차수의 주택으로 바꿔 `MyApplicationListResponse.Item`·`MyApplicationDetailResponse`에 `house` 칸
- 테스트: `NoticeHouseLikesTest`(D4·D5 규칙), `SavedHouseControllerTest`, `SavedHouseIntegrationTest`(저장·옮기기·취소·찜 풀기와 함께 사라짐·신청 기록이 생기면 F6에서 빠짐·재추출·다른 회원), B10 등록 뒤 `actual_target_json`·B2/B3 `house`(저장한 주택이 있을 때·없을 때·재추출 뒤), 기존 B2·B3 테스트의 생성자, `OpenApiDocumentationTest` 경로 수
- `docs/api/notice-analysis-api.md`: 전체 목록 F4~F6, 「F4~F6 저장한 주택」 절과 FE 연동 메모, B2·B3 `house` 칸과 B10 설명 한 줄, 변경 이력
- `docs/handoff/S15P31A303-535-fe-guide.md`: FE(-561, Claude로 작업 예정)용 안내(-534 안내와 같은 형식)
- `domain/README.md`, `애그리거트구조.mmd`(루트가 코드에 생긴 것만 맞춤, 필요하면), Jira -535 본문, 결과 문서

## 검증 — 단계 → 확인 방법

- 규칙 → `NoticeHouseLikesTest`: 찜한 주택 저장, 다른 주택으로 옮김, 같은 주택 다시 저장, 찜 안 한 주택 거부. 접수 일정 → `SavedHouseScheduleRuleTest`
- 저장소 → 부분 유일 인덱스가 있어도 옮기기가 한 트랜잭션에서 실패하지 않는다(이전 행을 먼저 비움)
- F4~F6 → 통합 테스트: 저장 → F1 `saved`·F6 항목, 다시 고르기 → 이전 저장 풀림, F5 → 찜은 남음, F3로 찜을 풀면 F6에서 빠짐, 신청 기록이 생기면 F6에서 빠짐(기록을 먼저 만든 경우 포함), 재추출 뒤에도 새 id로 보임, 다른 회원 차단, 401
- 전체 → Docker를 켜고 `cd backend && ./gradlew build`
- 로컬 실제 호출 → `bootTestRun` + 샘플 공고 + qx15로 F2 → F4 → F6 → F5 curl
- 시연 공고 접수 일정 → 개발 DB에서 N-SH428 `APPLY` 일정 확인(읽기만)

## 하지 않을 것

- B1(홈 카드) 변경. B2·B3·B10은 D2 (나)대로 바꾼다
- 이미 만든 신청 기록의 주택을 나중에 다시 바꾸기(D2-1)
- 저장한 주택 사진·평면도(-608)
- 월드컵 진행 상태 저장(FE 상태로만)
- 신청하러 가기 버튼의 카카오톡 연결(S4-C)

## 열린 질문

- 없음. D2 (나)·D2-1 등록 때 한 번만(11/10 지영 결정), 나머지는 추천안대로 진행한다. B10·B2·B3 변경은 지영님이 가은님께 미리 알린다
