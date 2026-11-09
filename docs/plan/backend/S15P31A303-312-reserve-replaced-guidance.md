# S15P31A303-312 — 건설형 예비 지위 교체: 카드 간 대조·상태 확인 안내

## 티켓·완료 기준

- 티켓: [S15P31A303-312](https://ssafy.atlassian.net/browse/S15P31A303-312) (3SP, 해야 할 일. 진행 중 전환은 계획 확인 후)
- 브랜치: 현재 워크트리 브랜치 `claude/REDACTED-312-reserve-replaced-00348d`. Git 컨벤션 이름은 `feat/S15P31A303-312-reserve-replaced-guidance`이며, 커밋 전에 이 이름으로 바꾼다(`git branch -m`). 이 문서의 `<설명>`도 `reserve-replaced-guidance`다.
- 크기: 큼. 공개 API 응답 계약(B1·B15)과 공통 대조 코어를 변경한다.
- 순서: 312 → 380 → 311 → 612. 선행 188·376·377은 develop에 머지됨.
- 근거: 공공임대주택 예비입주자 업무처리지침 제10·11조, LH/SH 공고 원문, 조은진 `중복신청 BE 요청: 구현 계획 초안`(2026-11-09) 2장.
- 완료 기준(티켓 원문):
  - [ ] 공고 연결·진행 중이고 둘 다 예비입주자이며 법정 유형이 같은 4종(국민·영구·행복·통합공공)일 때만 짝짓는다. 기관은 가리지 않고, 당첨·직접 입력 기록은 짝짓지 않는다.
  - [ ] 두 공고 중 한 곳이라도 검증 통과·근거 있는 `RESERVE_REPLACED` 조항이 있을 때만 안내한다. 범위는 제한 코드와 `legal_type`으로 판단하고 `compare_basis`를 조건으로 쓰지 않는다.
  - [ ] 공고일 → 접수 시작일 → 발표일 순으로 먼저 차이 나는 날짜가 빠른 쪽 카드에 안내한다. 세 날짜가 모두 같거나 비교한 날짜가 불확실하면 양쪽에 '둘 중 하나' 문형을 쓴다.
  - [ ] 한 카드에는 한 건만 만들고 상대는 가장 늦은 공고로 한다. 라벨은 `STATUS_CHECK`이며 상태를 자동으로 바꾸지 않는다. 한쪽이 예비가 아니게 되면 다음 조회에서 꺼진다.
  - [ ] 응답에 문형 2개(`RESERVE_MAY_BE_REPLACED`, `RESERVE_ONE_OF_TWO`)와 상대 공고 이름, 근거 조항의 공고 ID를 추가하고 FE-BE API 명세 B1·B15를 갱신한다.
  - [ ] 한 카드에 이 안내와 다른 안내가 겹치는 경우를 확인하고, 겹칠 때의 홈 카드 표시 순서를 정한다.
  - [ ] 날짜 순서 3단계·불확실·기관 다름·조항 한쪽/없음·유형 다름·상대 상태·예비 셋 이상 테스트 통과, 문서·리뷰·실제 머지 완료.

## 왜 필요한가

건설형 공공임대(국민·영구·행복·통합공공)는 예비입주자로 선정된 뒤 같은 유형의 다른 공고에서 예비 지위가 바뀌거나 없어질 수 있다(지침 제11조). 지금은 기록 한 건씩만 공고의 제한 조항과 대조하며 `DOC_SUBMITTED`·`RESERVE_HOLD`만 처리한다. `RESERVE_REPLACED`는 서로 다른 두 기록을 함께 봐야 해서 처리하지 못한다. 사용자가 두 건에 예비로 등록되어 있으면 먼저 나온 공고의 카드에 "지위가 없어졌을 수 있다, 상태를 확인하라"고 알린다. 상태를 자동 변경하지 않고 확인만 요청한다.

## 현재 코드 조사

경로는 `backend/src/main/java/com/oinkoink/domain/housingapplication/` 기준이다.

| 파일 | 현재 동작 | 이 티켓과의 관계 |
| --- | --- | --- |
| `domain/MultipleApplicationRule.java` | `review(Record, Procedure, Restriction, targetProductKey, today)`가 기록 한 건 × 조항 한 건을 대조한다. `activeCode`는 RESERVE·SELECTED면 `RESERVE_HOLD`만, UNKNOWN이면 `DOC_SUBMITTED`·`RESERVE_HOLD`만 고른다. `Wording`은 6개, `Label`은 3개. `Guidance`에 상대 공고 필드가 없다 | `review`는 바꾸지 않는다. 짝짓기 메서드를 새로 추가한다 |
| `application/MultipleApplicationReviewService.java` | `findForRecords(memberId, ids)`는 B1·B15용이고 `findForNotice(memberId, ids, noticeId)`는 B14용이다. 둘 다 private `review(contexts, target)`를 거치며 `Review` 결과 record를 만든다 | `findForRecords`에만 짝짓기 결과를 더한다. `findForNotice`·B14는 불변 |
| `application/MultipleApplicationReviewQueryRepository.java` | `Context(applicationId, sourceVersionId, ruleRevision, record, procedure, restrictions)`, `SourceRestriction(restrictionId, rule)`. `Record`에 법정 유형·날짜가 없다 | `Context`에 짝짓기용 사실(`PairingFacts`)을 추가한다 |
| `infrastructure/JdbcMultipleApplicationReviewQueryRepository.java` | `findRecords` SQL은 LINKED·미완료·미종료 기록을 현재 공개 차수 기준으로 읽는다. `supply_type_mapping`은 left join하지만 `legal_type`은 선택하지 않는다. `findSchedule`은 신청 구분별 일정을, `uniqueDate`는 FIXED 단일 날짜만 돌려주고 아니면 `null`이다 | SQL에 `m.legal_type`, `v.notice_date`, `v.notice_date_certainty`를 추가하고, 기존 `findSchedule` 결과에서 `APPLY`·`WINNER_ANNOUNCE`를 `uniqueDate`로 읽는다. 추가 쿼리는 없다 |
| `application/MultipleApplicationNoticeAssembler.java` | `DISPLAY_ORDER`: 라벨 → `applicationId` 내림 → `restrictionId`. `toItem`이 응답 `Item`을 만든다 | 새 안내도 같은 정렬·조립을 탄다. 라벨이 `STATUS_CHECK`라 순서 문제는 아래 열린 질문 1 |
| `application/dto/response/MultipleApplicationNoticeResponse.java` | `Item` 11개 필드(상대 공고 이름 필드 없음, `sourceNoticeId`·`sourceNoticeName`은 있음) | 아래 설계 (d) 참고 |
| `application/MultipleApplicationNoticeService.java` | B15는 `findForRecords` → 전체 목록, B1은 `findNotices`로 카드별 첫 항목 | `findForRecords`만 바뀌므로 서비스 변경 없음 |

DB는 마이그레이션이 필요 없다. 필요한 값이 모두 이미 있다: `supply_type_mapping.legal_type`(`housing` 스키마 생성 마이그레이션 84행, 시드에 `NATIONAL`·`PERMANENT`·`HAPPY`·`INTEGRATED` 확인), `notice_version.notice_date`·`notice_date_certainty`(`CONFIRMED`/`NEEDS_REVIEW`), `notice_schedule.event`(`APPLY`·`WINNER_ANNOUNCE`). `RESERVE_REPLACED`는 제한 코드로 이미 추출·저장되어 있다(286). 기존 테스트에서는 `MultipleApplicationSpecificationTest`가 코드 목록에만 쓴다.

## 설계

### (a) 조회

`Context`에 `PairingFacts(legalType, noticeDate, noticeDateConfirmed, applyStart, winnerAnnounce)`를 추가한다. `legalType`은 매핑이 없으면 `null`. `noticeDateConfirmed`는 `notice_date`가 있고 `CONFIRMED`일 때만 `true`. `applyStart`·`winnerAnnounce`는 `uniqueDate`를 재사용하므로 일정이 FIXED가 아니거나 여러 날짜면 `null`이다. 접수 시작일은 `APPLY`의 `date_value`(시작)를 쓴다.

기존 `Context` 생성 코드(테스트 포함)는 새 필드 때문에 호출부가 바뀐다. 가능하면 기존 생성자를 유지하는 보조 생성자를 둔다.

### (b) 순수 규칙: 기록 간 짝짓기

`MultipleApplicationRule`에 새 메서드를 더하고 `review`는 건드리지 않는다.

```text
pairReserveReplacement(List<PairingCandidate> candidates) -> List<PairedGuidance>
```

- `PairingCandidate`: 기록 ID, `Record`, `PairingFacts`, 근거 조항(`RESERVE_REPLACED`를 포함하고 `validated`이며 `evidenceClauseIds`가 비어 있지 않은 조항 중 첫 건, 없으면 `null`).
- 후보 조건: `noticeId != null`(공고 연결), `completed`가 아니고 `terminationReason == null`, `status == RESERVE`, `legalType`이 `NATIONAL`/`PERMANENT`/`HAPPY`/`INTEGRATED` 중 하나. 기관·`compare_basis`·상품 키는 보지 않는다. 당첨(`SELECTED` 등)·직접 입력은 후보가 아니다.
- 짝: 같은 `legalType`인 후보 둘. 둘 중 한 곳이라도 근거 조항이 있어야 한다.
- 방향: 공고일 → 접수 시작일 → 발표일 순으로 먼저 값이 다른 날짜에서 빠른 쪽이 "먼저 나온 공고"이고 그 카드에 `RESERVE_MAY_BE_REPLACED`. 비교에 쓴 날짜 중 하나라도 불확실하면 양쪽 카드에 `RESERVE_ONE_OF_TWO`. 세 날짜가 모두 같을 때도 양쪽 `RESERVE_ONE_OF_TWO`.
  - 불확실의 정의: 공고일이 없거나 `NEEDS_REVIEW`, 접수 시작일·발표일이 FIXED 단일 날짜가 아님. 앞 단계 날짜가 서로 다르면 뒤 단계 날짜가 불확실이어도 그 앞 단계로 결정한다.
- 카드당 한 건: 후보 A가 여러 상대와 짝지어지면 상대는 가장 늦은 공고(같은 방식으로 정렬)를 쓴다. 예: 공고일 A<B<C면 A·B 카드에 상대 C 한 건씩, C에는 없다. 날짜가 같은 최늦은 공고가 여럿이면 `applicationId` 큰 쪽(최근 등록)으로 결정해 흔들리지 않게 한다.
- 안내는 `label = STATUS_CHECK`, 근거 조항은 두 공고 중 조항이 있는 쪽의 것이다(안내 대상 카드의 공고에 조항이 없어도 상대 공고 조항으로 안내하므로 `sourceNoticeId`는 근거 공고를 가리킨다).

### (c) 서비스

`MultipleApplicationReviewService.findForRecords`는 기존 `review(...)` 결과에 짝짓기 결과를 이어 붙인다. `findForNotice`(B14)는 호출하지 않는다. 짝짓기는 요청 `ids`(본인 진행 중 기록 전체)만 대상으로 하므로 다른 사용자 기록과 섞이지 않는다.

### (d) 응답·API 명세

- `Wording`에 `RESERVE_MAY_BE_REPLACED`, `RESERVE_ONE_OF_TWO` 추가. `Label`은 기존 `STATUS_CHECK` 재사용. `restrictionCode`는 `RESERVE_REPLACED`.
- `Item`·`Guidance`: 기존 필드는 그대로 두고 상대 공고(`counterpartNoticeId`, `counterpartNoticeName`)를 추가한다. 일반 `Item`에서는 `null`이므로 JSON에 `null`로 내릴지 생략할지는 기존 직렬화 규칙을 확인해 맞춘다. 근거 조항의 공고 ID는 기존 `sourceNoticeId`, 조항 ID는 `restrictionId`를 재사용한다(두 공고 중 조항이 있는 쪽). 새 필드 이름은 계획 확인 후 확정한다.
- 문장은 FE가 만든다(ADR 0013). BE는 코드·값만 내린다.
- `releaseEvent`는 `STATUS_END`, `releaseDate`는 `null`로 둔다(지위 종료 시점은 모른다).
- `docs/api/notice-analysis-api.md`: B1 `multipleApplicationNotice` 설명·B14의 문형 표(B1·B14·B15 공통 표)에 두 문형을 추가하고 B15 본문·응답 예시·변경 이력을 갱신한다. B14는 이 안내가 나오지 않는다고 명시한다. FE 안내에 쓸 상대 공고 필드를 적는다.

### 홈 카드 겹침 확인

현재 한 카드에 올 수 있는 안내와 새 안내의 겹침:

- `RESERVE_REPLACED` × `RESERVE_HOLD`: 건설형(국민 등)과 매입이 한 기록에 동시에 붙을 가능성은 거의 없다. 상품이 다르다.
- `RESERVE_REPLACED` × `DOC_SUBMITTED`: 새 안내는 `status == RESERVE`만 후보로 보고 `DOC_SUBMITTED`는 `DOCUMENT_TARGET`·SUBMITTED(DOCS_AT_APPLY)·UNKNOWN 상태에서 나오므로 같은 기록에서는 겹치지 않는다. UNKNOWN은 새 안내 후보가 아니다.
- `RESERVE_REPLACED` × `MOVE_IN_CLEAR`(380): 같은 건설형 기록에서 겹칠 수 있다. 380에서 순서를 정해야 한다.

이 겹침 확인은 테스트로 고정한다(예비 기록에서 `DOC_SUBMITTED`가 나오지 않음, 새 안내와 `RESERVE_HOLD`가 함께 나와도 `DISPLAY_ORDER`가 안정적으로 동작).

## 할 일 — 파일 단위

테스트를 먼저 작성하고 실패를 확인한 뒤 구현한다.

- `backend/src/test/java/.../housingapplication/domain/MultipleApplicationRuleTest.java`(또는 새 `ReserveReplacementPairingTest.java`): 순수 규칙 테스트(아래 검증 참고).
- `backend/src/test/java/.../application/MultipleApplicationReviewServiceTest.java`: `findForRecords`가 짝짓기 결과를 합치고 `findForNotice`는 합치지 않음.
- `backend/src/test/java/.../infrastructure/JdbcMultipleApplicationReviewQueryRepositoryTest.java`: 새 값(`legal_type`, 공고일·확정도, 접수 시작일, 발표일)을 읽는다.
- `backend/src/test/java/.../application/MultipleApplicationReviewIntegrationTest.java`·`MultipleApplicationNoticeIntegrationTest.java`: 두 공고 시나리오 end-to-end(B1·B15).
- `backend/src/test/java/.../presentation/MultipleApplicationNoticeControllerTest.java`: JSON 필드.
- `domain/MultipleApplicationRule.java`: `Wording` 2개, `PairingFacts`·`PairingCandidate`·짝짓기 메서드, `Guidance` 확장.
- `application/MultipleApplicationReviewQueryRepository.java`: `Context`에 `PairingFacts` 추가.
- `infrastructure/JdbcMultipleApplicationReviewQueryRepository.java`: SQL 3컬럼 추가, `PairingFacts` 구성.
- `application/MultipleApplicationReviewService.java`: `findForRecords`에 짝짓기 결과 합산.
- `application/MultipleApplicationNoticeAssembler.java`, `application/dto/response/MultipleApplicationNoticeResponse.java`: 새 필드 조립.
- `docs/api/notice-analysis-api.md`: B1·B15(문형 표 공통) 갱신.
- `docs/result/backend/S15P31A303-312-reserve-replaced-guidance.md`: 결과 문서.
- 필요하면 `backend/src/main/java/com/oinkoink/domain/README.md`의 대조 설명 한 줄.

DB 마이그레이션은 없다.

## 검증 — 단계 → 확인 방법

- 테스트 먼저: 아래 시나리오를 작성하고 `./gradlew test --tests "*MultipleApplication*"` 등으로 실패를 확인한 뒤 구현한다.
- 규칙 시나리오(순수 단위): 공고일이 다른 경우(빠른 쪽에만), 공고일 같고 접수 시작일이 다른 경우, 앞의 둘이 같고 발표일이 다른 경우, 세 날짜 동률(양쪽 둘 중 하나), 공고일 `NEEDS_REVIEW`·없음(양쪽 둘 중 하나), 일정 FIXED 아님·여러 날짜, LH+SH 기관 다름도 짝지음, 조항이 한쪽에만 있는 경우 안내·양쪽 모두 없는 경우 미안내, `validated` 아님·근거 조항 없음 미안내, 법정 유형 다름·유형 null, 법정 유형이 4종이 아님(10년·매입 등), 상대가 당첨·신청 완료·계약 완료·종료·삭제·직접 입력일 때 짝에서 빠짐, 예비 셋 이상(A→B→C는 A·B에 C, C 없음), 동률 상대 결정의 안정성, 한 카드 한 건.
- 서비스: `findForRecords`는 합산하고 `findForNotice`는 합산하지 않음.
- 저장소·통합: 실제 DB에서 `legal_type`·공고일·일정이 읽히고 B1·B15가 문형·상대 공고 이름을 내린다. 한쪽이 예비가 아니게 되면 다음 조회에서 사라진다.
- 회귀: 기존 188·376·377 테스트(`MultipleApplication*`, `NoticeMultipleApplication*`, `Jdbc...ReviewQueryRepositoryTest`)가 수정 없이 통과한다.
- 전체: `backend/`에서 `./gradlew build`(NullAway·Error Prone·ArchUnit 포함. `README.md`의 검사 명령 표에서 실제 명령 확인). Testcontainers가 필요해 Docker Desktop이 켜져 있어야 한다. Docker를 쓸 수 없으면 실행하지 못한 항목과 사유를 결과 문서에 적고 통과로 쓰지 않는다.
- 문서: B1·B15 갱신 내용을 실제 응답 필드와 대조한다.
- 가독성: `docs/conventions/backend/readability.md` 기준으로 결과 문서에 검토 근거를 적는다.

## 하지 않을 것

- 공고 상세(B14) 안내와 02 화면 안내: Jira 612.
- `MOVE_IN_CLEAR`: 380. `SAME_NOTICE_DATE`: 311.
- 기존 예비 카드의 상시 한 줄.
- 상태 자동 변경, 결과 저장.
- 실제 입주 영향, 세대 전체 신청 대조, 전세임대 유형 간 계약, 특정 단지명 매칭, 제한 없음 판정.
- `compare_basis`를 조건으로 쓰기.
- 기존 `MultipleApplicationRule.review`·B14 동작 변경.

## 열린 질문

1. **홈 카드 표시 순서**: `RESERVE_HOLD`(매입)와 `RESERVE_REPLACED`(건설형)는 한 카드에 거의 같이 붙지 않아 지금 순서(라벨 → 최근 기록 → 조항 ID)를 바꿀 필요가 없어 보입니다. 실제로 겹치는 `RESERVE_REPLACED`·`MOVE_IN_CLEAR`는 380에서 정하는 것으로 두고, 312는 겹침 확인 테스트와 현재 순서 유지만 하면 될까요? 이 경우 완료 기준 「겹칠 때의 홈 카드 표시 순서를 정한다」는 "RESERVE_HOLD와는 겹치지 않아 변경 없음, MOVE_IN_CLEAR는 380에서 정함"으로 충족한 것으로 기록합니다.
2. **예비 선정을 사용자가 '당첨'으로 기록한 경우**: 짝짓기 대상에서 빠집니다(티켓 확정안). 이 한계를 받아들이고 문서에 남기면 될까요?
3. **접수일 해석**: 접수일을 `APPLY` 일정의 시작일로 봅니다(여러 날짜·미확정이면 불확실). 이대로 갈까요?
4. **Notion 갱신**: 순서 기준이 Notion 결정 50(공고일만)에서 공고일 → 접수 시작일 → 발표일로 바뀝니다. 코드 작업과 별개로 Notion 갱신이 필요하며, 이 티켓은 결과 문서에 불일치만 기록하고 Notion은 수정하지 않습니다.
5. **새 응답 필드 이름**: 상대 공고 정보를 `counterpartNoticeId`·`counterpartNoticeName`으로 둡니다. FE(조은진) 초안에 이름이 있으면 그것을 따르겠습니다. 근거 조항 공고는 기존 `sourceNoticeId`·`restrictionId`를 재사용합니다.
6. **브랜치 이름 변경**: 위 컨벤션 이름으로 바꾸는 것을 커밋 전에 진행해도 될까요?

<!-- 사용자 확인 전: 구현하지 않는다. -->

## 구현 중 바뀐 점 (확인 지점 이후)

- 열린 질문 1~6은 계획서의 제안대로 진행하라는 확인을 받았다(사용자 "계획대로 진행").
- 짝짓기 규칙은 `MultipleApplicationRule`에 넣지 않고 같은 `domain/`의 새 클래스 `ReserveReplacementRule`로 분리했다. 문형 `Wording` 2개와 `Guidance`의 상대 공고 필드만 기존 규칙 파일에 더했다. 기존 `review`는 바뀌지 않았다.
- `Context`·`Guidance`·`Item`은 기존 생성자를 보조 생성자로 남겨 기존 호출부와 테스트를 바꾸지 않았다.
