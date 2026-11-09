# S15P31A303-312 — 건설형 예비 지위 교체: 카드 간 대조·상태 확인 안내

## 1. 머리말

- 티켓: [S15P31A303-312](https://ssafy.atlassian.net/browse/S15P31A303-312) (진행 중)
- 브랜치: `feat/S15P31A303-312-reserve-replaced-guidance` (기존 `claude/...` 워크트리 브랜치에서 이름만 바꿨다)
- 계획서: [S15P31A303-312-reserve-replaced-guidance.md](../../plan/backend/S15P31A303-312-reserve-replaced-guidance.md)
- 한 줄 요약: 같은 법정 유형의 예비입주자 기록 두 건을 짝지어 먼저 나온 공고의 카드(B1·B15)에 `RESERVE_REPLACED` 안내(`RESERVE_MAY_BE_REPLACED`·`RESERVE_ONE_OF_TWO`)를 내린다. 공고 상세(B14)와 기존 한 건씩의 대조는 그대로다. DB 마이그레이션은 없다.

## 2. 구조

경로는 `backend/src/main/java/com/oinkoink/domain/housingapplication/` 기준이다.

| 파일 | 변경 |
| --- | --- |
| `domain/ReserveReplacementRule.java` (신규) | 기록 간 짝짓기 순수 규칙 `pair(List<Candidate>)`. `Facts`·`Evidence`·`Candidate`·`Pairing` record |
| `domain/MultipleApplicationRule.java` | `Wording`에 2개 추가, `Guidance`에 `counterpartNoticeId`·`counterpartNoticeName` 추가(기존 9인자 생성자 유지). `review`는 바뀌지 않음 |
| `application/MultipleApplicationReviewQueryRepository.java` | `Context`에 `ReserveReplacementRule.Facts` 추가(기존 6인자 생성자 유지) |
| `infrastructure/JdbcMultipleApplicationReviewQueryRepository.java` | `findRecords` SQL에 `m.legal_type`·`v.notice_date`·`v.notice_date_certainty`, `Facts`에 접수 시작일(`APPLY`)·발표일(`WINNER_ANNOUNCE`) |
| `application/MultipleApplicationReviewService.java` | `findForRecords`가 기존 결과에 짝짓기 결과를 합친다. `findForNotice`는 그대로 |
| `application/dto/response/MultipleApplicationNoticeResponse.java`, `application/MultipleApplicationNoticeAssembler.java` | `Item`에 상대 공고 2필드 추가(기존 11인자 생성자 유지), 조립 |
| `docs/api/notice-analysis-api.md` | B1·B14 문형 표·B15 「예비 지위 교체 안내」·변경 이력 |

테스트: `ReserveReplacementRuleTest`(신규), `MultipleApplicationReviewServiceTest`, `JdbcMultipleApplicationReviewQueryRepositoryTest`, `MultipleApplicationNoticeIntegrationTest`, `MultipleApplicationNoticeControllerTest`.

## 3. 코드

- **규칙 분리**: 기록 한 건씩 보는 `review`와 달리 두 기록을 함께 본다. 후보(공고 연결, 진행 중, `RESERVE`, 법정 유형 4종)를 모아 `pair`가 카드마다 한 건만 만든다. 상대는 짝지어진 공고 중 가장 늦은 공고이고, 순서를 알 수 없는 쌍은 최근 등록 기록을 더 늦은 것으로 본다.
- **날짜 비교**: 공고일(확정 `CONFIRMED`만) → 접수 시작일 → 발표일 순으로 처음 다른 날짜가 정한다. 한 단계라도 값이 불확실하면(`null`) 거기서 멈추고 `RESERVE_ONE_OF_TWO`. 세 날짜가 모두 같을 때도 같다. 앞 단계가 다르면 뒤 단계 불확실은 무시한다. 접수일은 `APPLY`의 시작일(`date_value`)이다.
- **근거**: `RESERVE_REPLACED` 조항이 검증을 통과하고 근거가 있는 기록의 첫 조항이다. 두 공고 중 한쪽만 있어도 되고, 둘 다 있으면 카드 자신의 공고를 쓴다. `compare_basis`·상품 키는 보지 않는다. `Review`의 `sourceVersionId`·`ruleRevision`은 근거를 가진 기록의 것이다.
- **응답**: `releaseEvent=STATUS_END`, `releaseDate=null`, `sameTypeNames=[]`. 문장은 FE가 만든다(ADR 0013).
- **하위 호환**: 기존 생성자를 보조 생성자로 남겨 188·376·377 호출부와 테스트를 수정하지 않았다. 짝짓기 사실을 모르는 `Context`는 법정 유형이 `null`이라 짝짓기에서 빠진다.
- **홈 카드 겹침 확인**: 예비 상태만 후보라 `DOC_SUBMITTED`와는 한 기록에서 겹치지 않고, `RESERVE_HOLD`(매입)와 건설형 상품은 함께 붙지 않는다. 겹칠 수 있는 `MOVE_IN_CLEAR`는 380에서 순서를 정한다. 그래서 기존 `DISPLAY_ORDER`는 바꾸지 않았다.
- **가독성 검토**: 규칙 클래스는 짝 판정(`isPair`)·날짜 비교(`compare`/`compareDates`)·상대 선택(`counterpartFor`)·안내 조립(`toPairing`)으로 나눠 한 메서드가 한 가지만 하게 했다. 한계: `isLater`의 순서가 UNDECIDED 쌍에서는 추이적이지 않을 수 있어 셋 이상에서 공고일이 불확실한 조합은 최근 등록순에 기대며, 테스트는 동률 한 경우만 고정한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*ReserveReplacementRuleTest"` (구현 전) | 컴파일 실패로 실패 확인(클래스 없음) |
| `./gradlew test --tests "*ReserveReplacementRuleTest" --tests "*MultipleApplicationReviewServiceTest" --tests "*JdbcMultipleApplicationReviewQueryRepositoryTest"` | 성공 |
| `./gradlew test --tests "*MultipleApplicationNoticeIntegrationTest"`, `--tests "*MultipleApplicationNoticeControllerTest"` | 성공 |
| `./gradlew build` (`backend/`, Docker Desktop 실행 중, 전체 테스트·Checkstyle·NullAway·ArchUnit 포함) | 성공(3분 36초). 기존 188·376·377 테스트 포함 회귀 통과. Checkstyle 지적(import 그룹·120자·한 글자 변수명)은 고쳐 재실행 |

- 시나리오 커버: 날짜 3단계, 불확실(공고일 없음·확인 필요·일정 불확실), 세 날짜 동률, 기관 다름, 조항 한쪽만/양쪽 없음, 법정 유형 다름·4종 아님·미상, 상대가 당첨·신청 완료·계약 완료 등, 종료·완료·직접 입력, 예비 셋 이상(A·B 카드에 C, C 없음), 최신 기록 동률, 같은 공고 기록끼리 제외, 한쪽이 예비가 아니게 되면 소멸(DB 통합), B1 연결, JSON 필드.
- 생략·실행 불가 항목: 없음. 다만 아래 「남은 것」의 rebase 후 재검사는 아직 하지 않았다.
- 최신 기준 브랜치 반영 여부: **미반영**. 확인 결과 `origin/develop`이 이 브랜치보다 13커밋 앞서 있다. 미커밋 변경이 있어 rebase하지 않았고, MR 직전에 `git fetch origin`·`git rebase origin/develop` 후 영향 받는 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「문서·리뷰·실제 머지 완료」(커밋·MR·리뷰·사람의 머지 전). 그 밖의 기준은 코드와 테스트로 충족했다. 「겹칠 때의 홈 카드 표시 순서」는 `RESERVE_HOLD`·`DOC_SUBMITTED`와 겹치지 않아 변경 없음, `MOVE_IN_CLEAR`는 380에서 정하는 것으로 기록했다(계획서 열린 질문 1에 대한 사용자 승인).
- 남은 작업·위험:
  - 순서 기준이 Notion 결정 50(공고일만)과 달라 Notion 갱신이 필요하다. 이 티켓에서는 수정하지 않았다.
  - 사용자가 예비 선정을 `SELECTED`(당첨)로 기록하면 짝짓기에서 빠진다(티켓 확정안).
  - 짝짓기는 요청한 기록 ID 집합 안에서만 한다. B1·B15는 본인의 진행 중 기록 전체를 넘기므로 정상이나, 일부 ID만 넘기는 호출은 짝을 놓친다.
  - 새 응답 필드 이름(`counterpartNoticeId`·`counterpartNoticeName`)은 FE(조은진) 초안과 맞는지 확인이 필요하다.
  - 기존 `Context`·`Guidance`·`Item`의 보조 생성자는 호환용이다. 380·311이 필드를 더 추가할 때 정리할 수 있다.
- 전달 상태: 미커밋, 미push, MR 없음, 미머지. 브랜치 이름만 컨벤션에 맞게 바꿨다.
