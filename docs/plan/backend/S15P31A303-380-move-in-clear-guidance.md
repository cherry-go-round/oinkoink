# S15P31A303-380 — 실제 입주에 따른 대기명부 영향 안내(MOVE_IN_CLEAR)

## 티켓·완료 기준

- 티켓: [S15P31A303-380](https://ssafy.atlassian.net/browse/S15P31A303-380) (2SP, 상태 `진행 중` 확인함)
- 브랜치: 현재 워크트리 브랜치 `claude/REDACTED-380-move-in-clear-fb76c6`. Git 컨벤션 이름은 `feat/S15P31A303-380-move-in-clear-guidance`이며 커밋 전에 `git branch -m`으로 바꾼다. 이 문서의 `<설명>`도 `move-in-clear-guidance`다.
- 크기: 큼. 공개 API 응답 계약(B1·B15)과 조회 범위를 바꾼다.
- 순서: 312(머지됨) → 380 → 311 → 612.
- 근거: 공공임대주택 예비입주자 업무처리지침 제10조 제3항(입주하면 모든 입주대기자 명부에서 제외, 계약 전 안내), LH 공고 확인서, 조은진 `중복신청 BE 요청: 구현 계획 초안`(2026-11-09) 3장.
- 완료 기준(티켓 원문):
  - [ ] 312의 기록 간 대조를 재사용한다. 상대 기록이 당첨 또는 계약 완료이고 양쪽 다 4종이면 유형·기관과 무관하게 예비 카드에 안내한다. 상품 표시명으로 법정 유형을 대신하지 않는다.
  - [ ] 두 공고 중 한 곳이라도 검증 통과·근거 있는 `MOVE_IN_CLEAR` 조항이 있을 때만 안내한다.
  - [ ] 계약 완료 기록을 신호로 읽는다(지금은 규칙에서 제외). 종료 목록으로 옮긴 계약 완료 기록도 신호로 쓸지 정하고 계획서에 남긴다.
  - [ ] 당첨·계약 완료는 입주 영향 확인 신호로만 쓴다. 실제 입주나 지위 소멸을 확정하지 않고, 카드에만 표시하며 공고 상세에는 표시하지 않는다.
  - [ ] 예비 카드가 종료되거나 상대 기록이 당첨·계약 완료가 아니게 되면 다음 조회에서 꺼진다. 근거와 영향 주는 공고를 표시하고 원문 충돌 시 가능성 문형을 쓴다.
  - [ ] 같은/다른 유형·4종 밖 유형·조항 유무·상대 상태·종료·기관 다름 테스트 통과, API 명세 갱신, 문서·리뷰·실제 머지 완료.

## 왜 필요한가

건설형 4종(국민·영구·행복·통합공공)은 한 곳에 입주하면 다른 건설형 예비입주자 명부에서 모두 빠진다(지침 제10조 제3항). 사용자가 한 공고에 당첨·계약했는데 다른 공고에 예비로 남아 있으면, 그 예비 카드에 "입주하면 이 명부에서 빠질 수 있다"고 알려 계약 전에 판단하게 한다. 입주 여부와 지위 소멸을 단정하지 않고 상태 변경도 하지 않는다. 문장은 FE가 만든다(ADR 0013).

## 312 구현 조사 결과 (실제 코드 확인)

경로는 `backend/src/main/java/com/oinkoink/domain/housingapplication/` 기준.

| 대상 | 확인한 사실 |
| --- | --- |
| `domain/ReserveReplacementRule.pair(List<Candidate>) -> List<Pairing>` | 입력 `Candidate(applicationId, Record, Facts, @Nullable Evidence)`, 출력 `Pairing(applicationId, evidenceApplicationId, restrictionId, Guidance)`. 후보는 공고 연결·`!completed`·`terminationReason==null`·`status==RESERVE`·법정 유형 4종. 같은 법정 유형·다른 공고·근거 한쪽 이상이 짝. 날짜 순서·상대 선택(가장 늦은 공고)·`toPairing` 포함 |
| `Facts(legalType, noticeDate, noticeDateConfirmed, applyStart, winnerAnnounce)` | 조회가 채운다. 380은 `legalType`만 쓴다 |
| `Evidence(restrictionId, clauseIds)` | 검증 통과·근거 있는 `RESERVE_REPLACED` 첫 조항. 원문 충돌(`conflict`) 정보가 없다 |
| `MultipleApplicationReviewService.findForRecords(memberId, ids)` | `findRecords(memberId, ids)`의 `Context`로 기존 `review`를 돌리고 `pairReserveReplacements(contexts)`를 이어 붙인다. 근거 조항 탐색은 `findReplacementEvidence`(코드 `RESERVE_REPLACED` 고정). `findForNotice`(B14)는 짝짓기를 호출하지 않는다 |
| `JdbcMultipleApplicationReviewQueryRepository.findRecords` | 조건: `LINKED`, `not is_completed`, `termination_reason is null`, 현재 공개 차수. `current_status`는 `CONTRACTED`도 읽는다. `toContext`가 `Record`를 만들 때 `completed=false`, `terminationReason=null`로 고정한다 |
| `MultipleApplicationRule.review` | `status==CONTRACTED`면 빈 결과. 이 제외는 기록 한 건씩 보는 188 규칙이며 380은 별도 규칙이라 바꾸지 않는다 |
| 응답 | `Wording` 8개(`RESERVE_MAY_BE_REPLACED`·`RESERVE_ONE_OF_TWO` 포함), `Label`은 `CURRENT_RESTRICTION`·`FUTURE_IMPACT`·`STATUS_CHECK`. 312는 `STATUS_CHECK`, `releaseEvent=STATUS_END`, `releaseDate=null`, `sameTypeNames=[]`. `Item`에 `counterpartNoticeId`·`counterpartNoticeName` |
| 표시 순서 `MultipleApplicationNoticeAssembler.DISPLAY_ORDER` | 라벨(enum 순서) → `applicationId` 내림 → `restrictionId`. B1은 카드별 첫 항목(`findNotices`) |
| `ApplicationStatus` | `UNKNOWN, SUBMITTED, DOCUMENT_TARGET, SELECTED(당첨), RESERVE, HOUSING_SELECTED(물색형의 입주대상자 선정, 건설형 흐름에는 없음), CONTRACTED` |
| ADR 0008 | 계약 완료와 종료 목록 이동은 별개다. 계약 완료 후 이동한 기록은 `is_completed=true`, `termination_reason is null`. 미선정·포기·기타 종료는 사유가 있다 |

### 확인한 코드 사실에 따른 결론

1. **`CONTRACTED`는 이미 읽힌다.** `findRecords`는 `current_status`를 거르지 않고, 188의 `review`만 제외한다. 그래서 별도 규칙을 만들면 기존 188·312 동작은 변하지 않는다.
2. **종료 목록으로 옮긴 계약 완료 기록은 지금 읽히지 않는다.** `not is_completed` 조건 때문이다. 신호로 쓰려면 조회 조건이 다른 새 메서드가 필요하다.
3. **신호는 요청한 `ids`에 묶이면 안 된다.** B1은 홈에 보이는 카드의 `ids`만 넘긴다(`findNotices`). 당첨·계약 완료 기록이 그 `ids`에 없을 수 있어, 신호 기록은 `memberId`로 따로 읽는다. 예비 카드 후보는 기존처럼 `ids` 안에서만 본다.
4. **원문 충돌 문형을 위해 근거에 `conflict`가 필요하다.** `Evidence`에 없으므로 추가한다.

## 설계

### (a) 순수 규칙 — 새 `MoveInClearRule` (같은 `domain/`)

`ReserveReplacementRule`의 `Candidate`·`Evidence`·`Pairing`·`Facts`를 재사용한다. 짝짓기 로직을 복사하지 않도록 4종 목록(`LEGAL_TYPES`)과 근거 선택(owner)은 공유한다.

```text
MoveInClearRule.pair(List<Candidate> cards, List<Candidate> signals) -> List<Pairing>
```

- 카드 후보: 312와 같다(공고 연결·진행 중·`RESERVE`·4종). 기관·`compare_basis`·상품 키는 보지 않는다.
- 신호 후보: 공고 연결, 법정 유형 4종, 상태가 당첨(`SELECTED`)·계약 완료(`CONTRACTED`) (결정 사항 3·4). 진행 중이면 종료 사유가 없어야 하고, 종료 목록으로 옮긴 경우는 계약 완료이면서 `termination_reason`이 없을 때만(결정 사항 1).
- 짝: 카드와 신호가 다른 공고이고(`noticeId` 다름), 둘 중 한 곳이라도 `MOVE_IN_CLEAR` 근거가 있다. 유형은 같을 필요가 없다. 카드 자신의 기록은 신호가 될 수 없다(상태가 달라 자동으로 빠진다).
- 카드당 한 건, 상대 선택: 상태 강도(계약 완료 > 당첨) → 최근 등록(`applicationId` 큰 쪽) 순. 날짜 순서는 쓰지 않는다(입주 가능성에 먼저 나온 공고는 관계가 없다).
- 근거 조항: 카드 공고의 조항이 있으면 그것, 없으면 신호 공고의 조항(312와 같은 규칙). `sourceNoticeId`는 근거 조항이 있는 공고다.
- 문형: 근거 조항에 원문 충돌(`conflict`)이 없으면 `MOVE_IN_WILL_CLEAR`("입주하면 빠진다"), 있으면 `MOVE_IN_MAY_CLEAR`("빠질 수 있다"). 둘 다 입주나 지위 소멸을 단정하지 않는다. `label=STATUS_CHECK`, `releaseEvent=STATUS_END`, `releaseDate=null`.

### (b) 조회

- `MultipleApplicationReviewQueryRepository.findMoveInSignals(long memberId)`를 추가한다. 조건: `LINKED`, 현재 공개 차수 조항 대조에 필요한 같은 조인, `current_status in (SELECTED, CONTRACTED)`이고 (`not is_completed and termination_reason is null` 또는 `is_completed and termination_reason is null and current_status='CONTRACTED'`).
- 기존 `findRecords`의 SQL 본문은 공용 문자열로 빼서 where 절만 달리한다. `findRecords`의 결과·조건은 바꾸지 않는다.
- `Record`의 `completed`·`terminationReason` 필드는 기존대로 둔다(조회 조건에서 이미 걸러 규칙에 필요한 값이 없다). 필요하면 신호 후보의 상태만 `Record.status`로 읽는다.

### (c) 서비스

`MultipleApplicationReviewService.findForRecords`가 `findMoveInSignals(memberId)` 결과를 신호 후보로, `contexts`를 카드 후보로 `MoveInClearRule.pair`에 넘겨 결과를 이어 붙인다. `findForNotice`(B14)는 호출하지 않는다. `findReplacementEvidence`는 코드 인자를 받도록 일반화한다.

### (d) 응답·API 명세

- `Wording`에 `MOVE_IN_WILL_CLEAR`, `MOVE_IN_MAY_CLEAR` 추가. `restrictionCode`는 `MOVE_IN_CLEAR`.
- `Item`·`Guidance`: 기존 `counterpartNoticeId`·`counterpartNoticeName`을 상대(당첨·계약 완료) 공고에 재사용하고, 상태 표시용 `counterpartStatus`(`SELECTED`/`CONTRACTED`, 그 밖에는 `null`)를 추가한다. 기존 보조 생성자를 유지한다. 새 필드 이름은 FE 초안과 맞는지 확인한다(결정 사항 5).
- `docs/api/notice-analysis-api.md`: B1 `multipleApplicationNotice` 설명, 문형 표(B14·B15 공통 표)에 두 문형, B15 「입주에 따른 대기명부 영향 안내」 섹션·예시·변경 이력, 새 필드. B14에는 나오지 않는다고 명시한다.

### (e) 홈 카드 겹침

- `MOVE_IN_CLEAR` × `RESERVE_REPLACED`(312): 같은 예비 카드에서 겹칠 수 있다. 둘 다 `STATUS_CHECK`다. `DISPLAY_ORDER`에서 같은 라벨·같은 기록이면 `RESERVE_REPLACED`가 먼저 오도록 코드 순위 비교를 `applicationId` 뒤에 추가한다(새 코드만 뒤로 가므로 기존 항목의 순서는 변하지 않는다). 근거: 이미 지위가 없어졌을 수 있는 것이 앞으로 입주하면 빠질 것보다 급하다. 결정 사항 2.
- `MOVE_IN_CLEAR` × `RESERVE_HOLD`(매입): 건설형 4종 카드에는 매입 상품 조항이 붙지 않는다. 겹치지 않는 것을 테스트로 확인한다.
- `MOVE_IN_CLEAR` × `DOC_SUBMITTED`: 카드가 `RESERVE`일 때만 나오고 `DOC_SUBMITTED`는 `RESERVE`에서 나오지 않는다.

## 할 일 — 파일 단위

테스트를 먼저 작성하고 실패를 확인한 뒤 구현한다.

- `backend/src/test/java/.../housingapplication/domain/MoveInClearRuleTest.java`(신규): 순수 규칙 테스트.
- `.../application/MultipleApplicationReviewServiceTest.java`: `findForRecords`가 신호·카드 합산, `findForNotice`는 합산하지 않음, 312 결과와 공존.
- `.../infrastructure/JdbcMultipleApplicationReviewQueryRepositoryTest.java`: `findMoveInSignals` 조건(진행 중·종료 목록의 계약 완료·미선정·포기 제외), `findRecords` 불변.
- `.../application/MultipleApplicationNoticeIntegrationTest.java`, `.../presentation/MultipleApplicationNoticeControllerTest.java`: B1·B15 end-to-end, JSON 필드, 표시 순서.
- `domain/MoveInClearRule.java`(신규), `domain/ReserveReplacementRule.java`(공유 상수·`Evidence.conflict`, 기존 생성자 유지), `domain/MultipleApplicationRule.java`(`Wording` 2개, `Guidance.counterpartStatus`, 보조 생성자 유지).
- `application/MultipleApplicationReviewQueryRepository.java`, `infrastructure/JdbcMultipleApplicationReviewQueryRepository.java`: `findMoveInSignals`, SQL 공용화.
- `application/MultipleApplicationReviewService.java`: 합산, 근거 탐색 일반화.
- `application/MultipleApplicationNoticeAssembler.java`, `application/dto/response/MultipleApplicationNoticeResponse.java`: 정렬 순위, 새 필드.
- `docs/api/notice-analysis-api.md`, `docs/result/backend/S15P31A303-380-move-in-clear-guidance.md`, 필요하면 `backend/src/main/java/com/oinkoink/domain/README.md` 한 줄.

DB 마이그레이션은 없다(`MOVE_IN_CLEAR`는 제한 코드로 이미 추출·저장됨, 286).

## 검증 — 단계 → 확인 방법

- 테스트 먼저 → 새 테스트를 작성하고 `backend/`에서 `./gradlew test --tests "*MoveInClearRuleTest"` 등으로 실패(컴파일 실패 포함)를 확인한 뒤 구현한다.
- 규칙(순수): 4종 안에서 같은 유형·다른 유형 모두 안내, 4종 밖 유형(매입 등)·유형 `null`은 카드·신호 양쪽에서 제외, 조항 한쪽만 있음 안내·양쪽 없음 미안내, `validated` 아님·근거 없음 미안내, 상대 상태(당첨·계약 완료 안내 / 예비·신청 완료·서류 대상·미상 미안내), 종료 목록의 계약 완료는 신호, 미선정·포기·기타 종료는 제외, 직접 입력 제외, 기관 다름 안내, 같은 공고 기록끼리 제외, 상대가 둘 이상일 때 한 건만(계약 완료 우선, 같으면 최근 등록), 충돌 시 `MOVE_IN_MAY_CLEAR`, 카드가 예비가 아니면 안내 없음, `compare_basis`·상품 표시명 무관.
- 서비스: `findForRecords` 합산·312 공존, `findForNotice` 불변.
- 저장소·통합(실제 DB): 신호 조회 조건, 예비 카드가 종료되거나 상대 상태가 바뀌면 다음 조회에서 사라짐, B1·B15 JSON, 표시 순서(`RESERVE_REPLACED` 먼저).
- 회귀: 312(`ReserveReplacementRuleTest` 등)·188·376·377 테스트가 수정 없이 통과.
- 전체: `backend/`에서 `./gradlew build`(Checkstyle·NullAway·ArchUnit·Testcontainers 포함; Docker Desktop 필요. 실제 명령은 `backend/README.md` 검사 명령에서 다시 확인). 실행하지 못한 항목은 사유와 함께 결과 문서에 적는다.
- 문서: B1·B15 갱신 내용을 실제 응답 필드와 대조. 가독성은 `docs/conventions/backend/readability.md` 기준으로 결과 문서에 근거를 적는다.

## 하지 않을 것

- `RESERVE_REPLACED`(312, 완료), 공고 상세(B14) 안내와 02 화면 안내(612), `SAME_NOTICE_DATE`(311).
- 세대 전체 대조, 전세임대 유형 간 계약, 단지명 매칭, 제한 없음 판정.
- 실제 입주 확정·지위 소멸 단정, 상태 자동 변경, 결과 저장.
- `compare_basis` 조건화, 상품 표시명으로 법정 유형 대체.
- 기존 `MultipleApplicationRule.review`·`ReserveReplacementRule.pair`·B14 동작 변경.

## 결정 사항 (사용자 확인 2026-11-09)

열린 질문 6개를 아래처럼 확정했다. 근거와 한계를 함께 남긴다.

1. **종료 목록으로 옮긴 계약 완료 기록도 신호로 쓴다.** 단 종료 사유가 있는 기록(`NOT_SELECTED`·`WITHDRAWN`·`OTHER`)은 쓰지 않는다.
   - 근거: 앱에는 입주 완료·거주 중 상태가 없다(`AWAITING_OCCUPANCY` 폐지, ADR 0008). 이미 입주해 살고 있는 사람은 앱에서 계약 완료 기록으로만 드러나고, 그 기록은 보통 종료 목록으로 옮겨진다. 공고문은 입주 여부를 실입주일(입주지정기간 후에는 임대보증금 완납)로 본다. 종료 목록의 계약 완료 기록을 빼면 이미 입주한 사용자의 예비 카드에서 안내가 꺼진다.
   - 티켓 문구 「상대 기록이 당첨·계약 완료가 아니게 되면 꺼진다」는 상태가 바뀌는 경우(예: 계약 완료에서 다른 상태로 되돌림)로 해석한다. 종료 목록 이동 자체는 계약 완료 사실을 바꾸지 않는다.
   - 한계: 앱에 기록하지 않은 입주(이미 살고 있지만 신청 기록이 없는 경우)는 알 수 없다. 사용자가 계약 완료 기록을 삭제하면 안내도 사라진다.
2. **312와 380이 한 카드에서 겹치면 `RESERVE_REPLACED` → `MOVE_IN_CLEAR` 순서**, 380의 라벨은 `STATUS_CHECK`.
3. **`HOUSING_SELECTED`는 신호가 아니다(질문 삭제).** 이 상태는 물색형(`HOUSING_SEARCH`, 전세임대 등)의 「입주대상자 선정」 단계로 건설형 4종 흐름(`STANDARD`·`STANDARD_NO_DOC_TARGET`)에는 없다. 4종 조건이 이미 걸러낸다. 신호 상태는 `SELECTED`·`CONTRACTED`뿐이다. 사용자가 예비 선정을 `SELECTED`로 기록하면 그 기록이 신호가 되는 한계는 312와 같이 받아들이며, 그 기록은 `RESERVE`가 아니므로 카드가 되지 않는다.
4. **4종(국민·영구·행복·통합공공) 밖 유형은 신호에서 제외한다. 원문 확인 전까지의 잠정 결정이다.**
   - 확인한 근거: LH 공고문에 「건설형 공공임대주택에 입주 시 모든 건설형 공공임대주택의 입주 대기자 명부에서 제외」, 제10조 제3항 인용(「공공임대주택에 입주하면 모든 입주대기자 명부에서 제외, 계약 전 안내」)이 있다. 일부 공고문은 「다른 공공임대주택(국민·영구·행복)」으로 풀어 쓴다(통합공공이 빠진 것은 문구가 오래된 것으로 보이나 확인하지 못했다). 입주 여부는 실입주일 기준이다.
   - 찾지 못한 근거: 매입임대·전세임대 입주가 건설형 명부에서 빠진다는 근거. LH 매입임대 공고는 매입임대 입주 후에도 다른 공공임대에 신청할 수 있되 기존 주택을 명도하는 조건이라고 한다. 이는 명부 제외와 다른 규칙이다. 전세임대는 별도 업무처리지침이 있고 명부 제외 규정이 없다.
   - 확인하지 못한 것: 지침(국토교통부훈령, 2021-05-12 제1389호 개정, 2025-03-31 제1853호 개정으로 보도됨)의 적용 범위(제2조)와 제10조 제3항의 현행 전문. 법제처 페이지는 본문이 스크립트로 로드되어 읽지 못했고 국토교통부 페이지는 리다이렉트 오류가 났다.
   - 결과: 근거 없는 유형에 「빠진다」고 안내하면 잘못된 정보가 되므로 4종 한정으로 구현한다. 원문 확인 후 범위를 넓힐지는 후속 판단이다.
5. **문형·필드 이름은 `MOVE_IN_WILL_CLEAR`·`MOVE_IN_MAY_CLEAR`, `counterpartStatus`로 둔다.** FE(조은진) 초안과의 일치는 확인하지 못했으므로 결과 문서의 남은 위험에 적는다.
6. **브랜치 이름을 `feat/S15P31A303-380-move-in-clear-guidance`로 바꾼다.** 바꿨다.

## 알려진 한계·후속 확인 (결과 문서에 옮긴다)

- 지침 제10조 제3항 현행 전문과 제2조 적용 범위의 원문 확인(4종 한정이 지침 범위에서 나온 것인지).
- 공고문의 「국민·영구·행복」 표기와 통합공공 포함 여부.
- 앱에 기록하지 않은 입주는 알 수 없다. 안내는 가능성 문형이다.
- FE 초안과 문형·필드 이름 대조.
