# S15P31A303-535 — 월드컵 결과를 공고×매물 저장됨으로 저장·변경 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-535
- 브랜치: `feat/S15P31A303-535-saved-house-api` (develop 243a79b에서 분기, 커밋 뒤 1d0a190, push 전 37b676e, MR 충돌 뒤 d00e872로 rebase)
- 계획서: [S15P31A303-535-saved-house-api.md](../../plan/backend/S15P31A303-535-saved-house-api.md)
- 한 줄 요약: 저장하기·다시 고르기(F4)·저장 취소(F5)·저장한 주택 목록(F6, 신청 관리 「저장됨」 카드)을 만들었다. 신청 기록을 등록하면(B10) 그 공고의 저장한 주택을 기록에 옮겨 적고, 신청 관리 카드(B2·B3)에 `house`로 내린다.

## 2. 구조

| 계층 | 파일 | 무엇 |
| --- | --- | --- |
| housingapplication domain | `NoticeHouseLikes`(새) | 애그리거트 「공고별 찜」의 루트. 「찜한 주택만 저장」「공고마다 하나」를 지키고 저장을 어디서 어디로 옮길지 정한다(D4·D5) |
| | `HouseNotLikedException`(새) | 찜하지 않은 주택 저장 → 409 `HOUSE_NOT_LIKED` |
| | `SavedHouseScheduleRule`(새) | 저장됨 카드의 접수 일정: 공통 접수 먼저, 없으면 신청 구분별 접수 중 가장 이른 것(D6) |
| application | `SavedHouseService`(새) | F4~F6 흐름 |
| | `CurrentHousesService`(새, -534 `HouseLikeService` 안의 메서드를 뺌) | 공고 버전·신청 구분으로 지금 차수의 `CurrentHouses`를 읽는다. 찜·저장·신청 관리 카드가 같이 쓴다 |
| | `ApplicationTargetQueryRepository`(새) | 신청 기록 id → 적어 둔 실제 신청 대상(찜한 주택) 읽기 계약 |
| | `HouseLikeQueryRepository`(고침) | 공고의 저장한 주택 `findSavedHouse`, 회원의 저장한 주택 목록 `findSavedHouses` 추가 |
| | `HouseLikeService`(고침) | `CurrentHousesService`를 쓰게만 바꿈. 동작 그대로 |
| | `LinkedNoticeService`(고침, 가은님 -252) | 서비스 공고 id로 부르는 `findNotice(String)`을 더함. 기존 `findNotice(RecordSummary)`는 그것을 부른다 |
| | `HousingApplicationRecordService`(고침, 가은님 -310) | B10 등록 때 그 공고의 저장한 주택을 찾아 기록에 넘긴다 |
| | `ApplicationRecordWriter.LinkedRecord`(고침, 가은님 -310) | `actualTarget` 칸 추가 |
| | `MyApplicationService`(고침, 가은님 -252) | B2·B3에 `house`를 채운다. 일정 응답 변환을 `NextSchedule.of`로 옮김 |
| | `dto/response/SavedHouseResponse`·`SavedHousesResponse`(새), `MyApplicationListResponse`·`MyApplicationDetailResponse`(고침) | F4·F6 응답. B2 `Item`·B3 끝에 `house`, 새 `House` record, `NextSchedule.of` |
| infrastructure | `JdbcHouseLikeQueryRepository`(고침), `HouseLikeRepository`(고침) | 저장한 주택 읽기, 저장 옮기기(`moveSavedHouse`)·비우기(`clearSavedHouse`) |
| | `JdbcApplicationTargetQueryRepository`(새), `JdbcApplicationRecordWriter`(고침) | `actual_target_json` 읽기·쓰기(B10 공고 연결만, 직접 입력은 null) |
| presentation | `SavedHouseController`, `api/SavedHouseApi`·`SavedHouseExamples`(새), `HouseLikeExceptionHandler`(고침) | HTTP 계약·문서(태그 「찜」), 오류 변환에 F4~F6과 409 추가 |
| 테스트 | `NoticeHouseLikesTest`·`SavedHouseScheduleRuleTest`·`SavedHouseControllerTest`·`SavedHouseIntegrationTest`(새), `HousingApplicationRecordRulesTest`·`MyApplicationServiceTest`·`MyApplicationControllerTest`·`OpenApiDocumentationTest`(고침) | 아래 4절 |
| 문서 | `docs/api/notice-analysis-api.md`, `domain/README.md`, 계획서 | 변경 이력·빠른 탐색·엔드포인트 목록·「F4~F6 저장한 주택」 절과 FE 연동 메모·B2·B3 `house`·B10 저장 뒤 처리 |
| FE 인계 | `docs/handoff/S15P31A303-535-fe-guide.md`(새), `S15P31A303-534-fe-guide.md`(고침) | FE(-561, Claude로 작업 예정)용 요약. -534 안내의 「-535에서 나온다」 문장을 새 안내 링크로 바꿈 |

DB 스키마 변경은 없다. 저장 표시는 -533의 `notice_house_like.saved_at`, 기록의 주택은 기존 빈 칸 `housing_application_record.actual_target_json`을 쓴다(ADR 0021 그대로).

API:

| ID | Method | Endpoint |
| --- | --- | --- |
| F4 | `PUT` | `/api/me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}` |
| F5 | `DELETE` | `/api/me/notices/{noticeId}/saved-house` |
| F6 | `GET` | `/api/me/saved-houses` |
| B2·B3 | (그대로) | 응답 끝에 `house: {recruitUnitId, houseType}` |

## 3. 코드

### 결정(계획서 D1~D6)

- D1 F4~F6. 공고별 저장한 주택 조회는 새 API 없이 F1 `saved`를 쓴다.
- D2 (나) 신청 기록 카드의 「주택 바로보기 ›」는 `actual_target_json`에 적어 둔 주택으로(11/10 지영 결정). D2-1 등록(B10) 때 한 번만 적는다(11/10 지영 결정).
- D3 F6은 공고 연결 신청 기록이 아직 없는 공고만(종료 포함), 지금 공고에 없는 주택은 뺀다.
- D4 찜한 주택만 저장(404 `HOUSE_NOT_FOUND`, 409 `HOUSE_NOT_LIKED`). D5 규칙은 domain 루트 `NoticeHouseLikes`. D6 접수 일정은 공통 먼저.

### 흐름

1. F4: 지금 버전(없으면 404) → `CurrentHousesService`로 화면이 보낸 `House`를 `LikedHouse`로(없으면 404) → 그 공고의 찜 행으로 `NoticeHouseLikes`를 만들고 `saveHouse` → 바뀐 게 있으면 `moveSavedHouse`(이전 저장을 먼저 비우고 새 행에 `clock_timestamp()`). 부분 유일 인덱스(공고마다 저장 하나)에 걸리지 않게 두 문장 순서를 정했다.
2. F5: 지금 버전(없으면 404) → `clearSavedHouse`. 지킬 규칙이 없어 루트를 거치지 않는다.
3. F6: 회원의 저장 행(공고 현재 버전 제목·기관 포함, 저장 순서) → `NoticeRecordCountQueryRepository`(B8과 같은 LINKED 기록 수)로 기록이 있는 공고를 뺀다 → 공고마다 `LinkedNoticeService.findNotice`(현재 버전·일정) → 지금 주택으로 바꾸고 없으면 뺀다 → `SavedHouseScheduleRule`.
4. B10: 등록하기 직전 `findSavedHouse(member, notice)`를 `LinkedRecord.actualTarget`으로 넘기고, writer가 `{"recruit_unit_natural_key", "house_type"}`로 넣는다. 요청·응답은 그대로다.
5. B2·B3: B2는 기록 id로 적어 둔 주택을 한 번에 읽고(`findActualTargets`), B3은 한 건을 읽는다(`findActualTarget`). 기록마다 그 공고 현재 버전의 `CurrentHouses`로 지금 id로 바꾸고, 없으면 `null`.

### 계획과 달라진 것

- D6 일정 고르기를 서비스 안 코드 대신 domain `SavedHouseScheduleRule`로 뺐다. 「공통 접수 먼저」가 업무 규칙이고 `ScheduleEntry.passed`가 domain 패키지 전용이라서다.
- B2와 F6이 같은 일정 응답 모양을 쓰므로 `MyApplicationService`의 private 변환을 `MyApplicationListResponse.NextSchedule.of`로 옮겨 같이 쓴다(가은님 코드, 동작 그대로).
- `NoticeHouseLikes`에 `clearSavedHouse`를 두지 않았다(F5는 규칙이 없다). 계획서를 고쳤다.
- F4~F6의 오류 변환은 새 처리기 대신 -534 `HouseLikeExceptionHandler`가 두 Controller를 같이 맡는다. 같은 공고·주택 오류 코드를 쓰기 때문이다.
- 개발 DB 확인(D6): N-SH428 현재 차수의 `APPLY` 두 건(인터넷 9/9~9/11, 방문 9/10~9/11)은 모두 공통 일정이다. 오늘(11/10) 기준 지났으므로 시연에서 F6 `nextSchedule`은 `null`(「접수 마감」)이다. 문서 예시는 `asOf` 9/1로 두었다.

### 백엔드 규칙 검토 (11/10 커밋 전, 지영님 요청)

`backend/AGENTS.md`(DDD·패키지·의존·Null·설정·ADR), `function-naming.md`, `readability.md`, ADR 0015·0016·0017·0021, `애그리거트구조.mmd`·`용어사전.md`(「찜」「저장한 주택」「신청 기록」)와 대조했다. 이 브랜치를 만든 뒤 develop에서 규칙 문서·구조 테스트는 바뀌지 않았다(`git diff HEAD origin/develop`로 확인).

| 관점 | 규칙 | 처음 코드 | 조치 |
| --- | --- | --- | --- |
| DDD 애그리거트 루트 | 불변 조건은 애그리거트가 지킨다 | `NoticeHouseLikes.saveHouse`가 「찜한 주택만」을 검사했지만, 생성자는 「저장한 주택은 찜한 주택 중 하나」를 확인하지 않았다 | **고침**: 생성자가 그 불변 조건을 확인한다(어기면 저장소 오류로 보고 `IllegalArgumentException`). 「공고마다 하나」는 저장 하나만 받는 구조와 DB 부분 유일 인덱스가 지킨다 |
| DDD 루트의 공개 범위 | 필요한 계약만 둔다 | 테스트만 쓰는 `findSavedHouse()`가 있었다 | **고침**: 지웠다. 저장을 옮기는 결과 `SavedHouseChange`만 내놓는다 |
| DDD 규칙 위치 | 업무 규칙은 domain, application은 순서만 | 저장 규칙·접수 일정 규칙(`SavedHouseScheduleRule`)은 domain에 있었다 | 맞음. F6의 「신청 기록이 있는 공고는 뺀다」는 무엇을 보일지 고르는 조회 조건이라 서비스에 두었다 |
| DDD 용어 | 용어사전·애그리거트 구조의 이름을 쓴다 | 「저장한 주택(Saved House)」「찜(House Like)」「신청 기록의 신청 대상(actual target)」을 그대로 썼다 | 맞음. 애그리거트 구조의 「공고별 찜 루트」가 이제 코드(`NoticeHouseLikes`)로 있다. 그림은 이미 맞아 고치지 않았다 |
| 이름 — 조회 계약 필드 | `*QueryRepository` 필드는 `QueryRepository`로 끝낸다. `query`·`reader`는 쓰지 않는다 | `likeQuery`(이 티켓과 -534 `HouseLikeService`), `noticeQuery`, `noticeDetail` | **고침**: `houseLikeQueryRepository`·`noticeQueryRepository`·`noticeDetailService`, 저장소도 `houseLikeRepository`로 맞췄다. 테스트 필드도 같다(가은님 테스트의 기존 `cards` 등은 그대로) |
| 이름 — 조회 계약을 주입받는 클래스 | 조회 계약을 주입받아 흐름을 짜는 클래스는 `*Service`(예: `LinkedNoticeService`) | `CurrentHousesReader`(`@Component`) | **고침**: `CurrentHousesService`(`@Service`), 필드 `currentHousesService` |
| 이름 — `find`/`get` | `find`는 Optional·목록, `get`은 늘 값 | 늘 루트를 돌려주는 private `findNoticeHouseLikes` | **고침**: `getNoticeHouseLikes`(찜이 없으면 빈 루트, 부재 예외 없음을 Javadoc에 적음) |
| 이름 — 화면 이름 | presentation 밖에 화면 이름을 쓰지 않는다 | 「월드컵」「저장됨」 없음 | 맞음 |
| 계층·하위 패키지 | `*Api`·`*Examples`는 `presentation/api`, 응답은 `application/dto/response`, 조회 계약은 `application` 루트 | 모두 맞음. domain 업무 예외 `HouseNotLikedException`은 기존 `InvalidApplicationRecordException`과 같은 자리 | 맞음(`PackagePlacementRulesTest` 통과) |
| 의존 | 앞 순서 모듈만 참조 | `housingapplication` → `notice`만 | 맞음(`DependencyRulesTest` 통과) |
| 조회 계약 | 필요한 계약만 둔다 | B3이 묶음 조회 `findActualTargets(…, List.of(id)).get(id)`로 한 건을 꺼냈다 | **고침**: 한 건 조회 `findActualTarget`(Optional)을 더했다. B2는 묶음, B3은 한 건을 쓴다 |
| 가독성 — 긴 생성자 호출 | 긴 생성자 호출은 인자별 한 줄 | F6 `Item`(8개)을 세 줄에 몰아 썼고, 접수 일정을 주택이 있는지 보기 전에 계산했다 | **고침**: 인자별 한 줄, 일정은 주택이 있을 때만 계산 |
| 가독성 — 같은 타입 위치 인자 | 함께 다니는 값은 묶는다 | 서비스·저장소는 `House`·`LikedHouse`를 받는다. `LinkedRecord`에 더한 칸은 `LikedHouse` 타입이라 다른 칸과 뒤바뀌지 않는다 | 맞음 |
| Null 계약 | `@Nullable`은 실제 null 위치에 | 지역 변수 세 곳에 `@Nullable`을 달았다(저장소 코드는 지역 변수에 달지 않는다) | **고침**: 지역 변수 표시를 지웠다(NullAway가 추론). 필드·인자·record 칸의 표시는 그대로 |
| 시각 | 현재 시각은 주입한 `Clock` | F6 `asOf`는 `Clock`, 저장 시각은 DB `clock_timestamp()`, 응답은 KST로 바꿈 | 맞음 |
| 트랜잭션 | 사용 사례의 트랜잭션은 application | F4·F5 `@Transactional`, F6 `readOnly`. 저장 옮기기 두 문장이 한 트랜잭션 | 맞음 |
| ADR | 저장 방식·구조 선택은 ADR | ADR 0021이 「복사하는 API는 -535에서 정한다」로 남긴 것을 B10으로 정했다. 표·칸·계층 결정은 바뀌지 않는다 | 새 ADR 없음(계획서 D2 그대로). 결정은 계획서·Jira·명세에 남겼다 |

### 가독성 검토

- `SavedHouseService.saveHouse`는 「지금 버전 → 지금 주택 → 루트가 정함 → 옮김」이 한 줄씩 읽힌다. 바꿀 게 없으면(같은 주택) 저장소를 부르지 않는다.
- 주택 타입 세 가지를 나눴다: 화면과 주고받는 지금 차수의 `CurrentHouses.House`, 차수와 무관한 `LikedHouse`, 응답 `MyApplicationListResponse.House`. 응답 타입은 domain 타입을 그대로 내보내지 않으려고 따로 두었다.
- 지금 차수 주택을 읽는 곳을 `CurrentHousesService` 하나로 모아 찜(F1~F3)·저장(F4~F6)·신청 관리 카드(B2·B3)가 같은 기준을 쓴다.
- 남은 한계:
  - `MyApplicationService` 생성자 인자가 7개가 됐다(기존 5개 + 2개). 기록 카드가 공고·판정·주택을 모두 모으는 자리라 그대로 뒀다.
  - 가은님 코드의 기존 긴 생성자 호출(B2 `Item` 16개, `LinkedRecord`)은 인자를 한 줄씩 나누지 않고 칸 하나만 끼워 넣었다. 남의 코드 정리는 이 티켓 범위가 아니다.
  - 찜하기·찜 풀기(F2·F3)는 루트를 거치지 않고 저장소를 바로 부른다. 「같은 주택은 한 번」은 DB UNIQUE가 지키고, 찜을 풀 때 저장도 풀리는 것은 행 삭제로 된다. 루트로 옮기면 F2·F3이 찜 행 전체를 먼저 읽어야 해서 그대로 뒀다.
  - 처리기 이름 `HouseLikeExceptionHandler`가 저장한 주택(F4~F6)도 맡는다. Javadoc에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava`·`compileTestJava` | 성공(NullAway 포함) |
| 관련 테스트(`*SavedHouse*`·`NoticeHouseLikesTest`·`*HouseLike*`·`*MyApplication*`·`*HousingApplicationRecord*`·`OpenApiDocumentationTest`·`PackagePlacementRulesTest`·`DependencyRulesTest`) | 97개 중 1개 실패 → `SavedHouseControllerTest`의 F5 응답 검사가 `data: null`을 기대했는데 `ApiResponse`는 null 칸을 빼고 `{"success":true}`를 준다. 검사와 문서 예시를 고친 뒤 통과 |
| `./gradlew build` 1차 (develop 243a79b, Docker 29.6.1) | 실패: Checkstyle 줄 길이(120자) 3곳. 줄을 나눠 고침 |
| `./gradlew build` 2차 | `BUILD SUCCESSFUL in 3m 21s`, 테스트 1411개 실패·오류 0 |
| `./gradlew build` 3차 (규칙 검토 반영 뒤: 이름 정리·루트 불변 조건·한 건 조회, develop 243a79b 그대로) | `BUILD SUCCESSFUL in 3m 28s`, 테스트 1412개 실패·오류 0(루트 불변 조건 테스트 1개 늘어남). 로컬 실제 호출은 이름 정리 전 코드로 했다. 동작은 바뀌지 않았고 같은 흐름을 통합 테스트가 다시 확인했다 |
| `./gradlew build` 4차 (커밋 뒤 develop 1d0a190으로 rebase) | `BUILD SUCCESSFUL in 3m 7s`, 테스트 1430개 실패·오류 0. develop의 -508·-544 테스트가 늘었다. `OpenApiDocumentationTest` 경로 73 통과 |
| `./gradlew build` 5차 (push 전 develop 37b676e로 다시 rebase) | `BUILD SUCCESSFUL in 3m 23s`, 테스트 1437개 실패·오류 0. develop의 -628·-552·-334가 늘었다 |
| `./gradlew build` 6차 (MR 충돌로 develop d00e872에 다시 rebase) | `BUILD SUCCESSFUL in 3m 23s`, 테스트 1448개 실패·오류 0. develop의 -627·-600 테스트가 늘었다. Gradle 문제 보고의 deprecation 경고 1건은 develop -600 `ExpoPushGateway`라 이 티켓과 무관 |
| 로컬 실제 호출: `bootTestRun` + 샘플 SQL + qx15 로그인, curl | F6 빈 목록 → 찜 전 F4 409 `HOUSE_NOT_LIKED` → F2 강동 29S·아너힐즈 49 → F4 강동 → F1 `saved` 강동만 true → F6 강동 1건(`nextSchedule: null`, 실제 시계 11/10이라 접수 지남) → F4 아너힐즈(옮김) → 같은 주택 다시 F4 → F6 아너힐즈 1건 → 없는 단지 404 `HOUSE_NOT_FOUND`, 없는 공고 404 `NOTICE_NOT_FOUND` → F5 두 번 `{"success":true}` → F1 찜 2개 남고 `saved` 모두 false, F6 빈 목록 → F4 강동 → B10 등록 → B2·B3 `house` 강동 29S, DB `actual_target_json` 이름표·주택형 → F6 빈 목록 → F4 아너힐즈로 다시 골라도 B2 `house`는 강동 그대로 → 로그인 없이 F4·F5·F6 401 |
| 개발 DB 읽기(`ssh oinkoink-dev`, `psql -U backend`, SELECT만) | N-SH428 현재 차수 4: 제목·기관 SH, `APPLY` 두 건 모두 공통(3절) |

통합 테스트(`SavedHouseIntegrationTest`, F6 시계는 9/1로 고정)가 보는 것:

| 테스트 | 확인 |
| --- | --- |
| `savedHouseIsMarkedOnLikesAndListedWithApplySchedule` | F4 → F1 `saved`, F6 항목 칸·KST·접수 일정 끝 날짜(9/11) |
| `savingAnotherHouseMovesTheMarkAndSavingAgainKeepsIt` | 같은 주택 다시 저장 → 저장 시각 그대로, 다른 주택 → 저장 하나만 |
| `clearingKeepsLikesAndUnlikingAlsoClears` | F5 두 번 무해·찜은 남음, F3로 저장한 찜을 풀면 F6에서 빠짐 |
| `onlyLikedHouseOfExistingNoticeCanBeSaved` | 찜 안 한 주택·다른 회원의 찜 → 409, 없는 단지 → 404, 없는 공고(F4·F5) → 404 |
| `savedHousesAreVisibleOnlyToTheirOwner` | 다른 회원 F6 빈 목록, 다른 회원 F5가 내 저장을 지우지 않음 |
| `recordCreatedAfterSavingKeepsTheHouseAndLeavesTheSavedList` | B10 → `actual_target_json`, F6에서 빠짐, B2·B3 `house`, 등록 뒤 다시 골라도 그대로 |
| `recordCreatedBeforeSavingHasNoHouseAndHidesTheSavedCard` | 기록 먼저 → `house: null`, F6에도 없음(D2-1) |
| `reextractedNoticeShowsSavedHouseByNaturalKeyAndHidesVanishedOne` | 테스트 중간에 차수 1을 공개(-534 `house-like-reextract.sql`)하면 B2 `house`가 새 id(`-r1`)로, 구가 바뀐 단지의 저장은 F6에서 빠지되 행은 남음, 새 id로 다시 저장해도 같은 저장 |
| `endpointsNeedLogin` | F4~F6 401 |

- 그 밖: `NoticeHouseLikesTest` 5개(D4·D5, 루트 생성자의 불변 조건 포함), `SavedHouseScheduleRuleTest` 3개(D6), `SavedHouseControllerTest` 4개(HTTP 계약·오류 코드), `HousingApplicationRecordRulesTest`에 B10 옮겨 적기 1개와 「저장한 주택이 없으면 비움」 검사, `MyApplicationControllerTest`에 `house` null 유지 검사, `OpenApiDocumentationTest` 경로 67 → 70과 F4~F6 요약.
- 생략·실행 불가 항목과 이유: 신청 구분별 접수 일정만 있는 공고는 샘플·개발 DB에 없어 규칙 테스트(`SavedHouseScheduleRuleTest`)로만 확인했다.
- 최신 기준 브랜치 반영 여부: develop 243a79b 기준으로 구현·검증하고, 커밋 4개 뒤 develop 1d0a190(-508 내 장소·출퇴근 경로, -544 새 공고 품질 지표)으로 rebase했다.
  - `OpenApiDocumentationTest`만 충돌했다. develop이 내 장소·출퇴근 경로 3개로 67 → 70, 저장한 주택 3개를 더해 **73**. 두 쪽 검사를 모두 남겼다.
  - `domain/README.md`·API 명세는 자동으로 합쳐졌다. 변경 이력은 -508(11/09) 다음에 -534·-535 순서, 엔드포인트 목록은 F1~F6 뒤 U6~U9, 절 순서는 「F4~F6 저장한 주택」 → 「U1」 … 「U6~U9 내 장소」로 맞다.
  - 규칙 문서(`backend/AGENTS.md`·네이밍·가독성·ADR·구조 테스트)는 develop에서 바뀌지 않았다.
  - push 전 develop에 -628(평면도 보기)·-552(A14 보기용 PDF)·-334(서류 근거 열기)가 들어와 37b676e로 다시 rebase했다. 충돌은 없었다. 겹친 파일은 API 명세(변경 이력이 -552·-334 다음에 -534·-535 순서로 합쳐짐)이고, -552가 바꾼 `NoticeQueryRepository`는 Javadoc·공고문 조회만 바뀌어 이 티켓이 쓰는 메서드와 무관하다
  - MR 뒤 develop에 -627(장소 찾기 U10·출퇴근 칩)·-600(푸시 발송)이 들어와 MR이 충돌했다. d00e872로 다시 rebase했다. `OpenApiDocumentationTest`만 충돌했고(develop 71 + 저장한 주택 3 = **74**, 양쪽 검사 유지), API 명세·`domain/README.md`는 자동으로 합쳐졌다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(Jira -535 완료 기준 기준). 사진·평면도는 -608.
- 남은 작업·위험:
  - 노션 「FE-BE API 명세서」에 F4~F6과 B2·B3 `house`를 옮겨야 FE가 본다(지영님).
  - B10·B2·B3은 가은님 코드다. MR에서 바뀐 부분을 봐 달라고 한다(지영님이 미리 알림). 가은님이 따로 할 일은 없다.
  - 시연 공고 N-SH428은 접수(9/11)가 지나 F6 `nextSchedule`이 늘 `null`(「접수 마감」)이다. 시연에서 「접수 마감 D-[n]」을 보이려면 접수가 남은 공고를 쓴다.
  - 같은 회원이 같은 공고에서 **서로 다른 주택**을 거의 동시에 F4로 보내면 두 번째 요청이 부분 유일 인덱스에 걸려 500이 날 수 있다. 화면 흐름상 일어나기 어려워 잠금을 두지 않았다. 같은 주택을 두 번 보내는 경우는 문제없다.
  - B2는 `house`가 있는 기록마다 지금 차수 주택을 읽는 조회가 두 개 더 돈다(F1과 같은 방식). 기록이 많아 느려지면 공고 버전별로 묶어 읽는다.
  - 다른 API처럼 B2 `statusRecordedAt`은 UTC(`Z`)로 나간다(-534 결과 문서에 적은 것과 같음, 이 티켓 범위 아님).
- 전달 상태: 커밋 5개(feat 저장한 주택 API, test 테스트, docs 명세·FE 연동 안내, docs 계획서·결과 문서, docs rebase 뒤 검사 결과). develop d00e872 위. push·MR은 11/10 지영님 허락. DB 스키마 변경 없음.
