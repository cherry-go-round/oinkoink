# S15P31A303-534 — 매물 찜 저장·해제·목록 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-534
- 브랜치: `feat/S15P31A303-534-house-like-api` (develop e6dd373, -533 머지 뒤)
- 완료 기준(Jira 본문):
  - [ ] 찜 저장·해제(같은 매물은 한 번만), 공고별 찜 목록 조회
  - [ ] 찜 저장·해제 응답에 그 공고의 찜 개수
  - [ ] 찜은 주택형 단위. 카드 하트 채움은 FE가 이 찜 목록으로 맞춘다(A15는 바꾸지 않는다)
  - [ ] 카드 값: 사진·평면도(-608), 보증금·월세(내 계층·소득 여부 행), 전용면적·자치구. 없는 값은 생략. 내 순위·가점은 싣지 않는다
  - [ ] 어필 한 마디 비교 재료(생활환경)를 매물마다 싣는다 → **D6에서 범위 결정**
  - [ ] 어필 한 마디는 A안(템플릿), 문장을 FE와 BE 중 어디서 만들지 정한다 → **D6**
  - [ ] 비교 뱃지는 만들지 않는다
  - [ ] 다른 회원의 찜 접근 차단 테스트, FE-BE API 명세 추가

## 왜 필요한가

S4-A 화면(-538 「11/09 화면 결정」, 와이어프레임 01·01-1·03·04·04-1)의 하트·찜 직후 팝업·월드컵 입구 문구·월드컵 참가 카드가 이 API를 쓴다. 은진님 FE 연동 -560이 기다린다. 저장 구조는 -533(ADR 0021, `housing.notice_house_like`)에서 정했다.

## 명세 재점검 (노션 「FE-BE API 명세서(11/02)」, 11/09 11:12 수정본)

- 찜 API는 없다. 「찜은 2차」라고만 적혀 있다(공고 카드·필터 절). 그래서 이번에 새로 정하고, 저장소 명세(`docs/api/notice-analysis-api.md`)에 먼저 쓴다. 노션 반영은 지영님이 한다.
- A15(모집단위)·A17(임대조건)·A28(단지 위치)의 계약은 바꾸지 않는다.

## 지금 코드에서 확인한 것

| 확인한 것 | 내용 | 설계에 주는 뜻 |
| --- | --- | --- |
| A15 `NoticeDetailService.getRecruitUnits` | 현재 버전·차수의 모집단위 이름·지역(`regionLabel`)·면적·금액 범위. `RecruitUnit` 결과에 `natural_key`가 없다 | 찜 키 변환에 `natural_key`를 읽는 조회가 notice 쪽에 하나 더 필요하다 |
| A17 `NoticeDetailService.getRentConditions(memberId, …)` | 임대조건 행마다 주택형·전용면적·보증금·월세와 `condition.appliesToMe`(TRUE·FALSE·UNKNOWN, 저장된 판정 기록으로 계산, `RentApplicabilityPort`) | 「내 계층·소득 여부 행」을 고르는 재료가 이미 있다. 행에 모집단위 id가 없어 모집단위마다 부른다 |
| A28 `notice_complex` | 기관 단지 목록. 모집단위 id와 이어지지 않고 이름도 A15와 다를 수 있다. SH·GH는 빈 배열 | 지금은 찜한 주택에 생활환경을 붙일 방법이 없다 → D6 |
| 모듈 의존 | `housingapplication` → `notice` 참조는 허용 방향(ADR 0017) | 찜 서비스가 notice의 공개 서비스·조회 계약을 그대로 부를 수 있다 |
| 문장 만드는 곳 | 중복신청 안내 문장은 FE가 문형 코드와 값으로 만든다(ADR 0013). 명세 v0.3도 「화면 문장은 FE가 생성」 | 어필 한 마디도 FE가 만드는 것이 기존 결정과 맞다 → D6 |

## 결정할 것 — 선택지와 추천

### D1. API 번호와 주소

S2 단계 API는 B번호를 쓴다(명세 「신청 관리 호출 구성」). 찜은 S4 기능(FUT)이라 새 글자를 쓴다.

| 선택지 | 내용 |
| --- | --- |
| **F1~F3 (추천)** | FUT의 F. 저장 API(-535)도 F4부터 이어 쓴다 |
| B23~B25 | B 다음 번호. 단계(S2)와 번호가 어긋난다 |

주소(추천): 찜 한 건을 「공고 × 모집단위 × 주택형」 주소로 가리킨다.

| ID | Method | Endpoint | 역할 |
| --- | --- | --- | --- |
| F1 | `GET` | `/me/notices/{noticeId}/house-likes?trackId=` | 공고별 찜 목록(카드 값 포함)과 개수 |
| F2 | `PUT` | `/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}?trackId=` | 찜하기. 이미 찜했으면 그대로 둔다 |
| F3 | `DELETE` | `/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}?trackId=` | 찜 풀기. 없으면 그대로 둔다 |

- 왜 `PUT`인가: 같은 요청을 여러 번 보내도 결과가 같다(멱등). 하트를 빨리 두 번 눌러도 중복 오류가 나지 않는다. `POST`는 「새로 만들기」라 두 번째에 409를 내야 한다.
- F2·F3 응답은 `{ likeCount }`(F1과 같은 기준의 찜 개수, 찜 직후 팝업·입구 문구용). F3로 저장한 주택의 찜을 풀면 저장도 풀린다(ADR 0021).

### D2. 카드 값을 어디서 조립할까

| 선택지 | 좋은 점 | 나쁜 점 |
| --- | --- | --- |
| **BE가 F1에서 조립 (추천)** | 월드컵 화면이 한 번만 부른다. 「내 행」을 고르는 규칙이 BE 한 곳에 있다 | BE가 A15·A17을 안에서 다시 부른다(찜한 모집단위 수만큼 A17) |
| FE가 A15·A17로 합침 | BE가 단순하다(키 목록만) | FE가 찜한 단지마다 A17을 부르고, 행 고르는 규칙을 FE가 따로 가진다 |

F1 카드 한 장(추천안):

```json
{
  "recruitUnitId": "RU-c8036b71-B08-2-12",
  "houseType": "29",
  "name": "방화스카이포레",
  "regionLabel": "서울특별시 강서구",
  "exclusiveAreaM2": 29.0,
  "rent": { "deposit": 72720000, "monthlyRent": 266000 },
  "rentRange": null,
  "rentConditional": false,
  "saved": false,
  "likedAt": "2026-11-09T15:00:00+09:00"
}
```

- `name`·`regionLabel`은 A15와 같은 값이다. 사진·평면도는 -608에서 더한다(이번엔 칸 없음).
- `saved`는 저장한 주택(`saved_at`)이면 true다. 06 화면의 「저장됨」 띠용이고, 저장 API는 -535다.
- 내 순위·가점·비교 뱃지는 없다.

### D3. 보증금·월세를 어느 행에서 고를까

같은 단지·주택형·신청 구분에 임대조건 행이 여러 개일 수 있다(예: 청년 소득 있음·없음).

| 순서 | 규칙 | 응답 |
| --- | --- | --- |
| 1 | 행이 하나면 그 행 | `rent`, `rentConditional: false` |
| 2 | 여러 행 중 `appliesToMe = TRUE`가 하나면 그 행 | `rent`, `rentConditional: false` |
| 3 | 그 밖(판정 기록 없음, 해당 행이 0개·2개 이상) | `rent: null`, `rentRange: {deposit:{min,max}, monthlyRent:{min,max}}`, `rentConditional: true`(A15와 같은 말: 「주택형·신청 조건에 따라 달라요」) |
| - | 금액 값 상태가 `PRESENT`인 행만 쓴다. 하나도 없으면 | `rent`·`rentRange` 모두 null |

- 이 규칙은 `housingapplication/domain`의 순수 규칙 클래스로 두고 단위 테스트한다.

### D4. 신청 구분은 누가 정할까

| 선택지 | 내용 |
| --- | --- |
| **FE가 `trackId`로 보낸다 (추천)** | A15·A17과 같다. FE는 공고 상세 「고정 신청 유형 줄」에서 고른 신청 구분을 이미 갖고 있다. 주면 그 신청 구분에 배정이 있는 찜만 내리고 그 신청 구분 행으로 금액을 고른다. 안 주면 모든 찜을 내리고 금액은 모든 행으로 D3을 적용한다 |
| BE가 내 신청 구분(A6·`defaultTrack`)을 계산한다 | 판정 모듈을 더 불러야 하고, 화면에서 고른 신청 구분과 어긋날 수 있다 |

### D5. 모집단위 `natural_key`를 어떻게 읽을까

| 선택지 | 내용 |
| --- | --- |
| **notice 조회 계약에 메서드 추가 (추천)** | `NoticeQueryRepository.findRecruitUnitKeys(noticeVersionId, ruleRevision)` → 추출 모집단위 id ↔ `natural_key`. 기존 `RecruitUnit` 결과를 쓰는 코드는 그대로 둔다 |
| `RecruitUnit` 결과에 칸 추가 | 결과를 만드는 곳(테스트 픽스처 포함)을 모두 고쳐야 한다 |
| housingapplication이 `recruitment_unit`을 직접 읽는다 | 「추출 데이터는 notice 계약으로 읽는다」(`domain/README.md`)와 어긋난다 |

### D6. 어필 한 마디(생활환경) 범위

| 선택지 | 내용 |
| --- | --- |
| **생활환경 재료는 -608로 옮긴다 (추천)** | 찜한 주택에 생활환경을 붙이려면 단지 좌표가 모집단위와 이어져야 한다. 지금 A28은 모집단위 id가 없고 SH 시연 공고는 비어 있다. 시연 단지 좌표·주변 시설을 채우는 -608(재현님 SH 주소 -507)에서 F1에 `nearby` 칸을 더한다. 문장은 ADR 0013처럼 **FE가** 두 주택의 값을 비교해 만든다(BE는 사실 값만) |
| 지금 A28 단지명으로 맞춰 붙인다 | LH만 되고 이름이 다르면 틀리게 붙는다. 시연(SH)에는 쓸 데가 없다 |

- 추천안이면 -534 완료 기준 「어필 재료」 두 줄은 -608로 옮겨 Jira 두 티켓 본문을 고친다. 「문장은 FE」는 이번에 정해 -534에 남긴다.

### D7. 지금 공고에 없는 찜·개수 기준

- 현재 버전·차수에서 `natural_key`가 없거나, 그 모집단위에 그 주택형 배정이 없으면 목록에서 뺀다(지우지 않는다, ADR 0021).
- `likeCount`는 목록에 보이는 찜 수다(`trackId` 기준 같음). 팝업 「찜한 주택이 N개예요」와 목록이 어긋나지 않게 한다.
- F2에서 지금 공고에 없는 모집단위·주택형이면 404 `HOUSE_NOT_FOUND`. 없는 공고는 A14~A17과 같은 404. 로그인 회원(`@AuthenticationPrincipal`)의 찜만 읽고 쓰므로 다른 회원 찜은 주소로도 닿지 않는다.

## 할 일 — 파일 단위 (housingapplication 모듈, 기존 하위 패키지 규칙)

- `notice/application/NoticeQueryRepository.java`·`notice/infrastructure/JdbcNoticeQueryRepository.java`: `findRecruitUnitKeys` 추가(D5).
- `housingapplication/domain/HouseLikeRentRule.java`: D3 행 고르기 규칙.
- `housingapplication/application/HouseLikeService.java`: F1~F3 흐름. 현재 버전 찾기 → 키 변환 → 저장·삭제 → 목록 조립(A15·A17 재사용) → 개수. 쓰기는 트랜잭션.
- `housingapplication/application/HouseLikeQueryRepository.java` + `infrastructure/JdbcHouseLikeQueryRepository.java`: 회원·공고의 찜 행(키·`likedAt`·`saved`) 읽기(ADR 0015).
- `housingapplication/infrastructure/HouseLikeRepository.java`: 찜 넣기(`on conflict do nothing`)·지우기(`JdbcClient`, -313 `ConfirmationPreferenceRepository` 형태).
- `housingapplication/application/dto/response/HouseLikesResponse.java`(F1), `HouseLikeCountResponse.java`(F2·F3).
- `housingapplication/application/exception/HouseNotFoundException.java` + 예외 처리기 연결.
- `housingapplication/presentation/HouseLikeController.java`, `presentation/api/HouseLikeApi.java`·`HouseLikeExamples.java`.
- 테스트: `HouseLikeRentRuleTest`(D3), `JdbcHouseLikeQueryRepositoryTest`·`HouseLikeRepositoryTest`(DB), `HouseLikeControllerTest` 또는 통합 테스트(F1~F3, 멱등, 다른 회원 차단, 없는 주택 404, 재추출 뒤 숨김).
- `docs/api/notice-analysis-api.md`: 전체 목록에 F1~F3, 「F1~F3 찜」 절, 변경 이력 한 줄.
- `domain/README.md`: housingapplication 행에 찜 클래스 한 줄.
- Jira -534·-608 본문(D6 추천이면), 결과 문서.

## 검증 — 단계 → 확인 방법

- 행 고르기 규칙 → `HouseLikeRentRuleTest`(한 행·해당 행 하나·여럿·판정 없음·금액 없음)
- F1~F3 → MockMvc 또는 통합 테스트: 찜 두 번 넣어도 1개, 풀면 0개, 다른 회원 찜은 안 보임, 없는 주택형 404, `trackId`로 걸러짐
- 재추출 → 같은 `natural_key`의 새 차수에서도 찜이 보이고 새 `recruitUnitId`로 나온다, 키가 없는 차수에서는 숨겨진다
- 전체 → Docker를 켜고 `cd backend && ./gradlew build`
- 로컬 실제 호출 → `bootTestRun` + 샘플 SQL + qx15 로그인으로 F1~F3 curl(메모 「로컬 curl 확인 방법」)

## 하지 않을 것

- 저장·「다시 고르기」·저장됨 목록(-535). F1의 `saved`는 읽기만 한다
- 사진·평면도, 생활환경 `nearby`(-608, D6 추천안)
- 어필 한 마디 문장 만들기(FE)
- A15·A17·A28 응답 변경

## 열린 질문

- D1~D7 추천안으로 가도 되는지(지영님)
- D6을 추천안으로 하면 -534 완료 기준 두 줄을 -608로 옮겨도 되는지
