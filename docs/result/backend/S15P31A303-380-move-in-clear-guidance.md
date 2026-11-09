# S15P31A303-380 — 실제 입주에 따른 대기명부 영향 안내(MOVE_IN_CLEAR)

## 1. 머리말

- 티켓: [S15P31A303-380](https://ssafy.atlassian.net/browse/S15P31A303-380) (진행 중)
- 브랜치: `feat/S15P31A303-380-move-in-clear-guidance` (워크트리 브랜치 `claude/...`에서 이름만 바꿨다)
- 계획서: [S15P31A303-380-move-in-clear-guidance.md](../../plan/backend/S15P31A303-380-move-in-clear-guidance.md)
- 한 줄 요약: 건설형 4종(국민·영구·행복·통합공공) 중 한 곳에 당첨·계약 완료한 기록이 있으면 다른 4종 예비 카드(B1·B15)에 `MOVE_IN_CLEAR` 안내(`MOVE_IN_WILL_CLEAR`·`MOVE_IN_MAY_CLEAR`)를 내린다. 공고 상세(B14)와 312·188의 기존 동작은 그대로다. DB 마이그레이션은 없다.

## 2. 구조

경로는 `backend/src/main/java/com/oinkoink/domain/housingapplication/` 기준이다.

| 파일 | 변경 |
| --- | --- |
| `domain/MoveInClearRule.java` (신규) | `pair(cards, signals)`. 312의 `Candidate`·`Evidence`·`Pairing`을 재사용한다 |
| `domain/ReserveReplacementRule.java` | `Evidence`에 `conflict` 추가(기존 2인자 생성자 유지). 4종 판단 `isConstructionType`·예비 카드 후보 `isCandidate`를 package-private으로 열어 공유. `pair`의 동작은 바뀌지 않음 |
| `domain/MultipleApplicationRule.java` | `Wording`에 `MOVE_IN_WILL_CLEAR`·`MOVE_IN_MAY_CLEAR`, `Guidance`에 `counterpartStatus`(기존 9·11인자 생성자 유지). `review`는 바뀌지 않음 |
| `application/MultipleApplicationReviewQueryRepository.java` | `findMoveInSignals(memberId)` 추가 |
| `infrastructure/JdbcMultipleApplicationReviewQueryRepository.java` | SQL의 선택·조인을 `SELECT_RECORDS`로 공유하고 where 절만 달리했다. `is_completed`·`termination_reason`을 읽어 `Record`에 담는다 |
| `application/MultipleApplicationReviewService.java` | `findForRecords`가 신호 조회를 합쳐 `MoveInClearRule`을 돌린다. 근거 조항 탐색을 코드 인자로 일반화했다. `findForNotice`는 그대로 |
| `application/MultipleApplicationNoticeAssembler.java`, `application/dto/response/MultipleApplicationNoticeResponse.java` | `Item.counterpartStatus`(기존 11·13인자 생성자 유지), 정렬 순위 |
| `docs/api/notice-analysis-api.md` | B1 설명, 필드·문형 표, B15 「입주에 따른 대기명부 제외 안내」, 변경 이력 |
| `backend/src/main/java/com/oinkoink/domain/README.md` | 기록 간 대조 규칙 두 개 설명 한 문장 |

테스트: `MoveInClearRuleTest`·`MultipleApplicationNoticeAssemblerTest`(신규), `MultipleApplicationReviewServiceTest`, `JdbcMultipleApplicationReviewQueryRepositoryTest`, `MultipleApplicationNoticeIntegrationTest`, `MultipleApplicationNoticeControllerTest`.

## 3. 코드

- **카드와 신호**: 카드는 312와 같은 기준(공고 연결·진행 중·`RESERVE`·4종)이며 `ReserveReplacementRule.isCandidate`를 그대로 쓴다. 신호는 공고 연결·4종·종료 사유 없음이고, 상태는 `SELECTED`는 진행 중일 때만, `CONTRACTED`는 종료 목록으로 옮겼어도 인정한다. 두 법정 유형이 같을 필요는 없고 기관·`compare_basis`·상품 표시명은 보지 않는다. 같은 공고의 기록은 짝짓지 않는다.
- **조항 근거**: 두 공고 중 한 곳이라도 검증 통과·근거 있는 `MOVE_IN_CLEAR` 조항이 있으면 안내한다. 둘 다 있으면 카드 자신의 공고 조항을 쓴다(312와 같다). 원문 충돌(`conflict`)이 있으면 `MOVE_IN_MAY_CLEAR`, 없으면 `MOVE_IN_WILL_CLEAR`다. 둘 다 입주를 단정하지 않는다.
- **카드당 한 건**: 신호가 여럿이면 계약 완료가 먼저, 같은 상태면 최근 등록 기록이다. 날짜 순서는 입주 가능성과 관계가 없어 쓰지 않는다.
- **신호는 `memberId`로 읽는다**: B1은 홈에 보이는 카드의 `ids`만 넘기므로 신호가 `ids`에 없을 수 있다. 그래서 `findMoveInSignals`는 요청 ID와 무관하게 본인 기록에서 읽는다. 카드는 기존처럼 `ids` 안에서만 본다. `findRecords`의 조건과 결과는 바꾸지 않았다(`Record.completed`·`terminationReason`을 DB 값으로 채우지만 `findRecords`의 where가 `false`·`null`만 읽는다).
- **종료 목록의 계약 완료를 신호로 쓴 이유**: 앱에는 입주 완료 상태가 없고(`AWAITING_OCCUPANCY` 폐지, ADR 0008) 이미 입주한 사용자는 계약 완료 기록으로만 드러나며 그 기록은 보통 종료 목록으로 옮겨진다. 사유가 있는 종료(미선정·포기·기타)는 신호가 아니다. 근거는 계획서 「결정 사항 1」.
- **표시 순서**: 라벨(`STATUS_CHECK`) 순서에서 `RESERVE_REPLACED`와 `MOVE_IN_CLEAR`가 같은 기록에서 겹치면 `MOVE_IN_CLEAR`를 뒤로 보낸다. `DISPLAY_ORDER`의 `applicationId` 뒤에 `MOVE_IN_CLEAR` 여부 비교를 넣었고 다른 안내끼리의 순서는 바뀌지 않는다. `DOC_SUBMITTED`는 `RESERVE`에서 나오지 않고 `RESERVE_HOLD`(매입)는 건설형 4종 카드에 붙지 않아 이 둘과는 겹치지 않는다.
- **응답**: `restrictionCode=MOVE_IN_CLEAR`, `label=STATUS_CHECK`, `releaseEvent=STATUS_END`, `releaseDate=null`, `sameTypeNames=[]`. 상대(당첨·계약 완료) 공고를 `counterpartNoticeId`·`counterpartNoticeName`에, 상대 기록 상태를 `counterpartStatus`(`SELECTED`·`CONTRACTED`)에 담는다. 문장은 FE가 만든다(ADR 0013).
- **하위 호환**: `Guidance`·`Item`의 기존 생성자를 보조 생성자로 남겨 188·312·376·377의 호출부와 테스트를 수정하지 않았다.
- **가독성 검토**(`docs/conventions/backend/readability.md` 기준): 규칙 클래스는 신호 판정(`isSignal`)·카드별 안내(`guide`)·응답 조립(`toPairing`)으로 나눠 한 메서드가 한 가지만 하게 했고, 상대 선택은 `STRONGEST_SIGNAL` 비교자 하나에 이름을 붙였다. 서비스의 근거 탐색·조립은 312와 중복을 피하려 코드 인자를 받는 `findEvidence`·`toReviews`로 합쳤다. 한계: `ReserveReplacementRule`의 package-private 메서드 두 개를 `MoveInClearRule`이 공유하므로 두 규칙이 같은 패키지에 있어야 한다. 정적 검사·테스트 통과로 이 검토를 대체하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*MoveInClearRuleTest"` (구현 전, `backend/`) | 컴파일 실패로 실패 확인(`MoveInClearRule` 없음, 오류 26개) |
| `./gradlew test --tests "*MoveInClearRuleTest" --tests "*ReserveReplacementRuleTest" --tests "*MultipleApplicationRuleTest"` | 성공 |
| `./gradlew build` (`backend/`, Docker Desktop 실행 중, 전체 테스트·Checkstyle·NullAway·Error Prone·ArchUnit 포함) 첫 실행 | 실패 2건: 서비스 테스트의 기대 문형 오류(테스트 입력의 충돌 플래그를 빠뜨림), Checkstyle 120자 초과 1건(`MoveInClearRuleTest`). 둘 다 테스트 쪽을 고침 |
| 같은 명령 재실행 | 성공(5분 12초). 전체 테스트 1339건 통과. 기존 188·312·376·377 테스트 포함 회귀 통과 |

- 서비스·저장소·통합·컨트롤러·정렬 테스트는 구현 전에 별도로 실패를 확인하지 않았다. 규칙 테스트만 구현 전 실패를 확인했고 나머지는 구현과 같은 변경 안에서 작성해 마지막에 한꺼번에 통과를 확인했다.
- 시나리오 커버: 같은/다른 유형(4종 안), 4종 밖·유형 미상 제외(카드·신호 양쪽), 조항 한쪽/양쪽 없음, 카드 조항 우선, 원문 충돌 문형, 신호 상태(당첨·계약 완료 / 신청 완료·서류 대상·예비·미상·주택 선택 제외), 종료 목록의 계약 완료 신호, 사유 있는 종료·종료 목록의 당첨 제외, 직접 입력 제외, 같은 공고 제외, 기관 다름, 신호 여럿에서 한 건(계약 완료 우선·최근 등록), 카드 종료 시 꺼짐, 신호 상태 변경·사유 부여 시 꺼짐(DB 통합), 신호가 `ids`에 없어도 안내(저장소·서비스), B14 불변, 표시 순서, JSON 필드.
- 생략·실행 불가 항목: 없음. 다만 아래 「최신 기준 브랜치 반영」을 아직 하지 않았다.
- 최신 기준 브랜치 반영 여부: **아직 반영하지 않았다.** 확인 시점에 `origin/develop`이 `8101c2cb`로 앞서 있고(작업 시작 기준 `dd70f7fc`), 이 중 `backend/src/main/java/com/oinkoink/domain/README.md` 한 줄이 우리 변경과 같은 파일이다. 작업 트리에 미커밋 변경이 있어 rebase하지 않았다. 커밋 승인 뒤 `git fetch origin` · `git rebase origin/develop`을 하고 `./gradlew build`를 다시 실행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「문서·리뷰·실제 머지 완료」(커밋·MR·리뷰·사람의 머지 전). 그 밖의 기준은 코드와 테스트로 충족했다. 「종료 목록으로 옮긴 계약 완료 기록도 신호로 쓸지 정하고 계획서에 남긴다」는 쓴다로 정하고 계획서에 근거와 함께 기록했다.
- 남은 작업·위험:
  - 예비입주자 업무처리지침 제10조 제3항 현행 전문과 제2조 적용 범위의 원문을 읽지 못했다(법제처 페이지 본문이 스크립트로 로드되고 국토교통부 페이지는 리다이렉트 오류). 4종 밖 유형(매입임대·전세임대 등)을 신호에서 제외한 것은 공고문 문구(「건설형 공공임대주택에 입주 시 모든 건설형 공공임대주택의 입주 대기자 명부에서 제외」)와 매입임대 공고(입주 후에도 다른 공공임대 신청 가능하되 기존 주택 명도 조건)에 근거한 잠정 결정이다. 원문 확인 후 범위를 넓힐지 판단이 필요하다.
  - 일부 공고문은 명부 제외 대상을 「국민·영구·행복」으로 적어 통합공공이 빠져 있다. 문구가 오래된 것으로 보이나 확인하지 못했다.
  - 앱에 기록하지 않은 입주(이미 살고 있지만 신청 기록이 없는 경우)는 알 수 없다. 사용자가 계약 완료 기록을 지우면 안내도 사라진다.
  - 사용자가 예비 선정을 `SELECTED`(당첨)로 기록하면 그 기록은 카드가 아니라 신호로만 쓰인다(312와 같은 한계).
  - 문형·필드 이름(`MOVE_IN_WILL_CLEAR`·`MOVE_IN_MAY_CLEAR`, `counterpartStatus`)이 FE(조은진) 초안과 맞는지 확인하지 못했다.
  - `findMoveInSignals`가 본인 기록 전체에서 당첨·계약 완료를 읽으므로 계약 완료 기록이 많아지면 카드 조회마다 읽는 행이 늘 수 있다. 현재 규모에서는 문제 없다고 보지만 측정하지 않았다.
  - 홈 카드 겹침은 `RESERVE_REPLACED`와만 있고 `MOVE_IN_CLEAR`를 뒤로 보내 정했다. FE가 카드에 한 줄만 쓰므로 `MOVE_IN_CLEAR`는 `RESERVE_REPLACED`가 없는 카드에서만 보인다.
- 전달 상태: 미커밋·미push·미머지. 브랜치 이름만 컨벤션에 맞게 바꿨다. 커밋·push·MR은 각각 별도 허락을 받아 진행한다.
