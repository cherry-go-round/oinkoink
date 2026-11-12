# S15P31A303-534 — 매물 찜 저장·해제·목록 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-534
- 브랜치: `feat/S15P31A303-534-house-like-api` (develop e6dd373에서 분기, 11/10 c384e57로 최신화, 커밋 뒤 0394f39로 rebase)
- 계획서: [S15P31A303-534-house-like-api.md](../../plan/backend/S15P31A303-534-house-like-api.md)
- 한 줄 요약: 공고별 찜 목록(F1)·찜하기(F2)·찜 풀기(F3)를 만들었다. 찜은 모집단위 이름표 × 주택형으로 저장하고 지금 차수의 주택으로 바꿔 내린다. 카드의 보증금·월세는 BE가 고른다. 어필 한 마디 문장은 FE가 만들고, 생활환경 재료는 -608로 옮겼다.

## 2. 구조

| 계층 | 파일 | 무엇 |
| --- | --- | --- |
| notice application·infrastructure | `NoticeQueryRepository.findRecruitUnitKeys`·`JdbcNoticeQueryRepository` | 차수의 추출 모집단위 id → 이름표(`natural_key`) |
| housingapplication domain | `LikedHouse` | 찜한 주택 VO(이름표 × 주택형). 애그리거트 구조 「공고별 찜」의 VO, 차수와 무관한 찜 키 |
| | `CurrentHouses` | 지금 차수의 이름표·공급 배정으로 찜한 주택 ↔ 지금 차수의 주택(`House`)을 바꾸고, 지금 공고에 없는 찜을 가린다 |
| | `HouseRentRule` | 한 주택형의 임대조건 행에서 카드 금액을 고른다(D3) |
| application | `HouseLikeService` | F1~F3 흐름. 지금 버전 → 이름표·배정 → 저장·삭제 → 카드 조립(A15·A17 재사용) → 개수 |
| | `HouseLikeQueryRepository` | 회원·공고의 찜 행 읽기 계약(ADR 0015) |
| | `dto/response/HouseLikesResponse`·`HouseLikeCountResponse`, `exception/HouseNotFoundException` | 응답·업무 예외 |
| infrastructure | `JdbcHouseLikeQueryRepository`, `HouseLikeRepository` | 찜 읽기, 찜 넣기(`on conflict do nothing`)·지우기 |
| presentation | `HouseLikeController`, `HouseLikeExceptionHandler`, `api/HouseLikeApi`·`HouseLikeExamples` | HTTP 계약·문서(태그 「찜」)·오류 변환 |
| 테스트 | `HouseRentRuleTest`·`CurrentHousesTest`·`HouseLikeControllerTest`·`HouseLikeIntegrationTest`, `resources/housingapplication/house-like-reextract.sql`, `OpenApiDocumentationTest` 경로 수 | 아래 4절 |
| 문서 | `docs/api/notice-analysis-api.md`(변경 이력·빠른 탐색·엔드포인트 목록·「F1~F3 공고별 찜」 절과 FE 연동 메모), `domain/README.md` | |
| FE 인계 | `docs/handoff/S15P31A303-534-fe-guide.md` | FE(-560, Claude로 작업 예정)가 연동할 때 보는 요약. -313 안내와 같은 형식: 언제 부르나·칸별 화면 요소·화면 문구·어필 한 마디 원칙·오류 처리·아직 없는 것 |

API:

| ID | Method | Endpoint |
| --- | --- | --- |
| F1 | `GET` | `/api/me/notices/{noticeId}/house-likes?trackId=` |
| F2 | `PUT` | `/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}?trackId=` |
| F3 | `DELETE` | 같은 주소 |

## 3. 코드

### 결정(계획서 D1~D7, 11/10 지영 확인)

- D1 F1~F3, `PUT`·`DELETE`로 멱등. D2 카드 값은 BE가 조립. D3 금액 고르기 규칙. D4 `trackId`는 FE가 보냄. D5 notice 조회 계약에 메서드 추가. D6 어필 문장은 FE, 생활환경 재료는 -608. D7 지금 공고에 없는 찜은 숨기고 개수도 보이는 찜 수.

### 흐름

1. `getCurrentVersion`: 없는 공고면 `NoticeDetailNotFoundException`(404 `NOTICE_NOT_FOUND`).
2. `getCurrentHouses`: 지금 차수의 이름표(`findRecruitUnitKeys`)와 공급 배정(`findAllocations`, `trackId`가 있으면 그 신청 구분만, 모집단위 없는 배정은 뺌)으로 `CurrentHouses`를 만든다. 공개한 분석 결과가 없으면 `CurrentHouses.none()`.
3. F2는 화면이 보낸 `House`(모집단위 id × 주택형)를 `findLikedHouse`로 `LikedHouse`로 바꿔 저장하고, 없으면 `HouseNotFoundException`(404 `HOUSE_NOT_FOUND`). F3은 바꿀 수 있을 때만 지우고 늘 200이다. 지울 때는 신청 구분과 상관없이 바꾼다(다른 신청 구분으로 찜한 주택도 풀 수 있게).
4. F1은 저장된 `LikedHouse`를 `findHouse`로 지금 주택에 맞추고(없으면 뺌), A15에서 이름·지역을, 찜한 모집단위마다 A17 행을 한 번씩 불러 금액·면적을 채운다.
5. `likeCount`는 늘 `countVisibleLikes`(2·4와 같은 기준)로 센다.

### 계획과 달라진 것

- 금액 규칙 이름 `HouseLikeRentRule` → `HouseRentRule`. 찜이 아니라 「주택의 금액을 고르는 규칙」이라 하는 일로 이름을 지었다(`function-naming.md` 7절).
- 찜 키 ↔ 지금 주택 바꾸기를 서비스 안 코드 대신 domain `CurrentHouses`로 뺐다. 「이름표가 없거나 그 주택형 배정이 없으면 지금 공고에 없는 찜」이라는 업무 규칙이라 domain에 두었다.
- 해당하지 않는 행(`appliesToMe: FALSE`)은 다른 행이 남으면 범위에서 뺀다. 계획 D3에 없던 세부다.
- 주택형이 맞는 임대조건 행이 없으면 주택형이 없는 행(모집단위·공고 단위)을 쓴다. 계획 할 일에는 없던 세부다.
- 찜한 시각 `likedAt`을 KST(+09:00)로 바꿔 내린다. 로컬 호출에서 UTC(`Z`)로 나와 명세와 맞췄다(5절 참고).
- 커밋 전 규칙 검토(11/10, 아래)로 `LikedHouse` VO를 더하고 `House`를 서비스 인자로 쓰게 바꿨다.

### 백엔드 규칙 검토 (11/10 커밋 전, 지영님 요청)

`backend/AGENTS.md`(DDD·패키지·의존·Null·ADR), `function-naming.md`, `readability.md`, ADR 0014~0017·0021, `애그리거트구조.mmd`·`용어사전.md`와 대조했다. 규칙 문서는 이 브랜치를 만든 뒤 -443(`*Port`) 말고는 바뀌지 않았다.

| 관점 | 규칙 | 처음 코드 | 조치 |
| --- | --- | --- | --- |
| DDD 업무 개념 | 용어사전·애그리거트 구조로 개념·불변 조건을 표현한다 | 애그리거트 구조의 VO 「찜한 주택(이름표 × 주택형)」이 타입으로 없고 `naturalKey`·`houseType` 문자열 두 개로 흩어져 있었다 | **고침**: domain `LikedHouse` VO를 더해 `CurrentHouses`·`StoredLike`·`HouseLikeRepository`가 쓴다 |
| DDD 애그리거트 루트 | 계층을 채우려고 모델을 만들지 않는다 | 「공고별 찜」 루트 객체가 없다 | **그대로**: -534의 불변 조건은 「같은 주택은 한 번」뿐이고 DB UNIQUE·`on conflict do nothing`이 지킨다. 「찜한 주택만 저장」「공고마다 저장한 주택 하나」를 처리하는 -535에서 루트의 행동으로 둔다 |
| DDD 규칙 위치 | 업무 규칙은 domain, application은 순서만 | 금액 고르기·지금 공고에 있는지는 domain(`HouseRentRule`·`CurrentHouses`)에 있었다 | 맞음 |
| 계층·하위 패키지 | Controller·예외 처리기는 presentation, `*Api`·`*Examples`는 `presentation/api`, 응답은 `application/dto/response`, 예외는 `application/exception` | 모두 맞음. 요청 본문이 없어 `*Request`·`*ServiceRequest`는 없다 | 맞음(`PackagePlacementRulesTest` 통과) |
| 의존 | 앞 순서 모듈만 참조, 뒤 모듈 정보가 필요하면 `*Port` | `housingapplication` → `notice`(앞 순서)만 참조. Port 불필요 | 맞음(`DependencyRulesTest` 통과) |
| 다른 모듈 재사용 | 같은 테이블을 쓴다고 Repository를 합치지 않는다 | A15·A17 계산은 notice 공개 서비스(`NoticeDetailService`)로 재사용, 찜 표는 따로 | 맞음. 대가: A15·A17 응답 모양이 바뀌면 F1 조립도 바뀐다. 같은 계산을 한 곳에 두는 쪽을 골랐다 |
| 저장 Repository | 저장용은 interface 대상이 아니다(ADR 0015) | `HouseLikeRepository`(infrastructure 클래스)를 서비스가 직접 쓴다 | 맞음(-313 `ConfirmationPreferenceRepository`와 같은 형태) |
| 이름 — `count` | `count`는 개수를 돌려준다 | `countLikes`가 응답 DTO를 돌려줬다 | **고침**: `countVisibleLikes`가 `int`를 돌려주고 응답은 호출부에서 만든다 |
| 이름 — `find`/`get` | `find`는 Optional·목록, `get`은 필수 조회 | `findCurrentHouses`가 늘 값을 돌려줬다 | **고침**: `getCurrentHouses`(분석 결과가 없으면 빈 `CurrentHouses`, 부재 예외 없음을 Javadoc에 적음) |
| 이름 — 화면 이름 | application·domain·infrastructure에 화면 이름을 쓰지 않는다 | 「월드컵」 등 화면 이름 없음 | 맞음 |
| 가독성 — 같은 타입 위치 인자 | 함께 다니는 값은 묶음을 검토한다 | `likeHouse(memberId, noticeId, recruitUnitId, houseType, trackId)`에 `String` 네 개, `saveLike`에 `String` 두 개 | **고침**: 서비스는 `House`, 저장소는 `LikedHouse`를 받는다. 남은 `String`은 `noticeId`·`trackId` 두 개다 |
| Null 계약 | 새 패키지는 `@NullMarked` | 새 패키지 없음(모두 기존 표시 패키지) | 맞음(NullAway 컴파일 통과) |
| 시각 | 현재 시각은 주입한 `Clock` | 코드에서 현재 시각을 구하지 않는다(DB `clock_timestamp()`) | 맞음 |
| ADR | 저장 방식·구조 선택은 ADR | 저장 방식은 ADR 0021. 이번 API 선택(번호·멱등·금액 규칙)은 계획서·명세에 남겼다 | 새 ADR 없음(저장 방식·계층 결정을 바꾸지 않음) |

### 가독성 검토

- 서비스 공개 메서드는 「지금 버전 → 지금 주택 → 저장/삭제 → 개수」 순서가 메서드 이름으로 읽히게 나눴다(`getCurrentVersion`·`getCurrentHouses`·`findVisibleLikes`·`countVisibleLikes`).
- 주택을 가리키는 값은 두 가지 타입으로 나눴다. 지금 차수의 주택 `House`(화면이 주고받는 모집단위 id × 주택형)와 차수와 무관한 찜한 주택 `LikedHouse`(이름표 × 주택형). 바꾸는 곳은 `CurrentHouses` 하나다.
- 카드 조립 `toLike`의 인자는 찜·모집단위·행으로 서로 타입이 달라 뒤바뀌지 않는다. `VisibleLike`(지금 주택 + 저장된 찜)로 짝을 묶었다.
- 남은 한계: `HouseLikeRepository.saveLike(memberId, noticeId, likedHouse)`의 `long` 두 개는 위치를 바꿔도 컴파일된다. 다른 저장소(-313 등)와 같은 모양이라 그대로 뒀다. 응답 금액 record(`Rent`·`RentRange`·`Range`)가 domain `HouseRentRule`의 record와 모양이 같다. API 계약과 업무 규칙을 떼어 두려고 따로 두었다. A15 모집단위가 두 조회 사이에 없어지면 카드 이름에 이름표가 보인다(같은 트랜잭션 안의 두 조회라 실제로는 생기기 어렵다).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava checkstyleMain` | 성공(NullAway 포함) |
| 새 테스트 + 구조 규칙(`HouseRentRuleTest` 6, `CurrentHousesTest` 4, `HouseLikeControllerTest` 3, `HouseLikeIntegrationTest` 7, `OpenApiDocumentationTest` 3, `DependencyRulesTest` 5, `PackagePlacementRulesTest` 11) | 모두 통과(규칙 검토 반영 뒤에도 다시 통과) |
| `./gradlew build` (develop c384e57, Docker 29.6.1) | `BUILD SUCCESSFUL in 3m 25s`, 테스트 1384개 실패·오류 0 (`likedAt` KST 수정 전) |
| `./gradlew build` (`likedAt` KST 수정 뒤, develop c384e57 그대로) | `BUILD SUCCESSFUL in 3m 37s`, 테스트 1384개 실패·오류 0. KST는 `HouseLikeIntegrationTest`가 확인한다 |
| `./gradlew build` (규칙 검토 반영 뒤: `LikedHouse`·`House` 인자·이름 변경) | `BUILD SUCCESSFUL in 3m 19s`, 테스트 1384개 실패·오류 0 |
| `./gradlew build` (커밋 뒤 develop 0394f39로 rebase) | `BUILD SUCCESSFUL in 3m 48s`, 테스트 1390개 실패·오류 0. develop의 푸시 API(-598·-599) 테스트가 늘었다 |
| 로컬 실제 호출: `bootTestRun` + 샘플 SQL + qx15 로그인, curl | F1 빈 목록 → F2 강동 29S 두 번(개수 1 유지) → F2 디에이치 49(신혼 신청 구분) → F2 강동 29(배정 없음) 404 `HOUSE_NOT_FOUND` → F1 전체 2건·금액(8,968만·35.9만, 1억 8,160만·72.6만) → F1 고령자 신청 구분 1건 → F3 두 번(개수 1 유지) → 없는 공고 404 `NOTICE_NOT_FOUND` → 로그인 없이 401 |

통합 테스트가 보는 것:

| 테스트 | 확인 |
| --- | --- |
| `likingTheSameHouseTwiceKeepsOneLikeWithCardValues` | 같은 주택 두 번 찜 → 1개, 이름·지역·금액·`saved`·`likedAt` KST |
| `likesAreVisibleOnlyToTheirOwner` | 다른 회원은 안 보이고, 다른 회원의 F3은 아무것도 지우지 않는다 |
| `houseWithoutAllocationOrUnknownNoticeIsRejected` | 배정 없는 주택형·없는 모집단위 → `HOUSE_NOT_FOUND`, 없는 공고 → `NOTICE_NOT_FOUND` |
| `trackIdLimitsWhichLikesAreShownAndLikeable` | `trackId`별로 보이는 찜·찜할 수 있는 주택이 다르다 |
| `unlikingTwiceIsHarmlessAndAlsoRemovesTheSavedMark` | F3 두 번 무해, 저장한 주택의 찜을 풀면 저장도 사라진다 |
| `reextractedNoticeShowsLikesByNaturalKeyAndHidesVanishedOnes` | 차수 1(새 모집단위 id)을 공개하면 같은 이름표의 찜은 새 id로 보이고, 구가 바뀐 단지의 찜은 숨겨지되 행은 남는다 |
| `endpointsNeedLogin` | F1~F3 로그인 없이 401 |

- 재추출 흉내: 추출 행은 DB 트리거(`guard_extracted_row`)가 UPDATE를 막아, 신청 기록 픽스처처럼 차수 1을 복사해 공개하는 SQL(`house-like-reextract.sql`)을 썼다.
- 생략·실행 불가 항목과 이유: 「판정 기록이 있을 때 `appliesToMe`로 행을 고르는 경우」는 실제 DB 테스트로 보지 않았다. 판정 기록을 만들려면 판정 엔진 결과가 필요하다. 이 분기는 `HouseRentRuleTest`가 규칙으로 확인한다. A17 `appliesToMe` 계산 자체는 -299 테스트 범위다.
- 최신 기준 브랜치 반영 여부: 11/10 작업 시작 때 develop c384e57로 빨리 감기(겹친 파일 없음). 커밋 뒤 develop 0394f39(-598 푸시 기기, -599 알림 설정, -623 평면도 수집)로 rebase했다. 겹친 파일 두 개는 양쪽을 합쳤다.
  - `OpenApiDocumentationTest`: develop이 푸시 경로 2개로 63 → 65, 찜 경로 2개를 더해 **67**. 푸시·찜 검사를 모두 남겼다.
  - `domain/README.md`: develop이 housingapplication 행의 -252 부분을 리팩터링 내용(`LinkedNoticeService`·`RecordAssessmentService`)으로 바꿨다. develop 줄을 그대로 두고 끝에 찜 문장만 붙였다.
  - API 명세는 자동으로 합쳐졌다. 푸시 API는 번호 없는 「FUT-01」 절이라 F1~F3과 번호가 겹치지 않는다.
  - develop `backend/AGENTS.md`는 모듈 순서 5번 `notification`만 더했다. 찜 코드와 무관하고 `DependencyRulesTest`가 통과한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「카드 값: 사진·평면도」 → -608(Jira -608 본문에 옮김).
  - 「어필 한 마디 비교 재료(생활환경)를 매물마다 싣는다」 → -608로 옮김. 문장은 FE로 정함(Jira -534 「11/10 구현 결정」).
- 남은 작업·위험:
  - 노션 「FE-BE API 명세서」에 F1~F3을 옮겨야 FE가 본다(지영님).
  - -535(저장·다시 고르기): 「찜한 주택만 저장」「공고마다 저장한 주택 하나」는 애그리거트 「공고별 찜」의 행동으로 domain에 둔다. 지금은 루트 객체 없이 `LikedHouse`·`CurrentHouses`만 있다.
  - F1은 찜한 모집단위마다 A17을 한 번씩 부른다. A17 한 번에 SQL 다섯 개쯤이라, 찜한 단지가 많으면(20곳 이상) 느려질 수 있다. 시연 규모(4~8곳)에서는 문제없다고 본다. 느려지면 공고 전체 임대조건을 한 번 읽어 모집단위별로 나누는 조회를 notice에 더한다.
  - 다른 API의 DB 시각(B2 `statusRecordedAt` 등)은 UTC(`Z`)로 나간다. 찜만 KST로 맞췄다. 다른 API는 이 티켓 범위가 아니다.
  - 샘플 데이터에는 전용면적 칸이 없어 로컬 호출의 `exclusiveAreaM2`가 `null`이었다. 개발 DB의 SH 시연 공고에는 값이 있다(29.09㎡ 등).
- 전달 상태: 커밋 5개(feat 찜 API, test 찜 테스트, docs 명세·FE 연동 안내, docs 계획서·결과 문서, docs rebase 뒤 검사 결과). develop 0394f39 위. push·MR은 따로 허락을 받는다. 이번 변경에는 DB 스키마 변경이 없다(-533 표를 쓴다).
- 참고: develop에 들어온 -623이 주택형별 평면도를 `notice_document` 행(`payload_json.house_type`)으로 채우기 시작했다. -608에서 F1에 평면도를 붙일 때 이 행을 쓸 수 있다.
