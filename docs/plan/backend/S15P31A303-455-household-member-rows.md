# S15P31A303-455 — 세대원 카드·자녀 추가 API(A24~A27)와 세대원 행 관리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-455
- 브랜치: `feat/S15P31A303-455-household-member-rows` (develop `2eddf49`에서 시작)
- 확정: 11/05 지영 「추천안대로 확정」(D1~D7 모두 A, 「명세에 더할 규칙」 표 포함).
- 크기: 큼. DB 마이그레이션(칼럼·CHECK·유일 인덱스·기존 회원 채우기), member 도메인 규칙, 온보딩 저장 흐름 변경, 새 API 4개, 판정 요청 연결 확인.
- 정해진 것(티켓 본문, 11/05 지영):
  - 8번 A안: 인원을 저장할 때 서버가 빈 세대원 행(MEMBER, 출처 ONBOARDING)을 맞춘다. `memberId` = `person_id` = 엔진 `member_id`.
  - 23번: 온보딩 출처 행은 같은 등본을 처음부터 ANSWERED 예로 둔다.
  - 구현 담당 (가): 행 맞추기·마이그레이션·A24~A27·자녀 행 갱신을 이 티켓에서 하고, 가은님은 리뷰한다. -244는 이 티켓이 공개하는 행 맞추기를 부른다.
  - 가은님 확인 중이던 세 가지는 추천안으로 정함(11/05 지영 「추천안으로」): 인원을 줄이면 뒤 번호부터 지우고 그 사람 답도 지운다, 인원 「잘 모르겠어요」면 있던 행을 그대로 둔다, 칼럼 이름은 `origin`·`ordinal`.
- 완료 기준(티켓 본문):
  - [ ] 온보딩을 마친 회원은 관계별 인원만큼 세대원 행이 있고(기존 회원은 마이그레이션으로), 판정 요청 `members[]`에 같은 ID로 실을 수 있다
  - [ ] 인원을 늘리거나 줄이거나 관계를 빼거나 1-4를 「아니요」로 바꾸면 행이 규칙대로 맞춰지고, 같은 값을 다시 저장하면 행·입력 버전이 그대로다. MANUAL 행은 영향을 받지 않는다
  - [ ] A24~A27 정상·실패·권한(남의 세대원·삭제 불가 카드) 테스트 통과
  - [ ] 온보딩 자녀 목록을 다시 저장해도 남은 자녀의 `person_id`와 자녀별 답이 유지된다
  - [ ] 온보딩 출처 행 `is_resident_together` = true, MANUAL 행 입력값이 판정 요청 `members[]`에 실리는 테스트 통과(-460과 맞출 것)
  - [ ] 명세 갱신, 리뷰(가은님 포함)와 develop Merge
- 관련: -309(A22·A23, 이 티켓에 막힘), -244(가은님, 인원 수정), -402(판정 요청, 머지됨), -460(엔진 세대범위, 진행 중), -456(사람별 소득·자산 칸), -416(세대원 수 계산), -417·-201(FE).

## 왜 필요한가

추가 질문의 사람별 질문(「부모 1의 생년월일」 등)은 세대원 행 ID를 대상 ID로 쓴다. 그런데 지금 온보딩 저장(`OnboardingService`)은 관계별 인원 4칸만 저장하고 세대원(MEMBER) 행을 만들지 않는다. 그래서 엔진이 세대원을 0명으로 보고 세대원 질문(Q05-1)이 열리지 않는다. 자녀 저장은 목록 전체 교체(`MemberProfileRepository.replaceChildren`: CHILD 행을 지우고 다시 넣기)라 목록을 다시 저장하면 `person_id`가 바뀌고 자녀별 답(Q19 입양 등)이 사라진다.

개발 DB(11/05 조회): 프로필 행 5개, 그중 인원을 답한 회원 1명(부모 2), 자녀·세대원 행 0개.

## 명세 재점검 (FE-BE API 명세서, 11/05 지영이 붙여 준 노션 본문)

- 「세대원 카드」 절이 11/05 결정을 이미 반영했다: 온보딩 저장·내 정보 수정 때 서버가 인원만큼 행을 만들고, 온보딩 카드는 같은 등본 「예」 고정, `memberId`는 카드에 항상 있다, 온보딩 카드는 `deletable: false`. 초안의 `memberId: null`·A24 「첫 저장(ordinal)」 분기는 노션에서 빠졌다.
- 「BE 확인 필요」 표에 8·10·23·27~31·34·38번이 더는 없다(본문에 반영됨). 남은 1·5·15·32·39번은 -309·-456 범위다.
- 저장소 사본(`docs/api/notice-analysis-api.md` 3400행 「세대원 카드」~A27)은 노션보다 앞선 초안이라 이 티켓에서 노션 기준으로 고친다.
- 명세 예시의 `"member-1"`·`"child-3"`은 설명용이다. 본문은 「`subjectId`는 세대원 행 `person_id`이고 엔진 `member_id`와 같다」라서 D2로 표기를 정한다.
- 명세가 정하지 않은 것: A24·A25 칸 상태 규칙, `OTHER` 관계를 A24로 받는지, A27에서 「자녀 없음」 회원 처리, A26이 지울 공고 전용 답의 저장 모양. 아래 D5·D6과 「명세에 더할 규칙」에서 정한다.

## 정할 것 — 설계 선택

### D1. 세대원 행 읽기·쓰기 방식

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. JdbcClient로 SQL을 직접 쓴다 (추천)** | 지금 `MemberProfileRepository`처럼 SQL 문자열로 읽고 쓴다 | 같은 표를 다루는 기존 코드(-281 가은님)와 방식이 같다. 행 맞추기처럼 「있는 행과 있어야 할 행의 차이」를 SQL 몇 줄로 처리한다 | 엔티티 매핑이 주는 컴파일 검사는 없다(통합 테스트로 확인) |
| B. JPA 엔티티(표 주석의 SINGLE_TABLE 상속) | `HouseholdPerson` 엔티티와 Repository 인터페이스 | 객체로 다룬다 | 같은 표를 JdbcClient와 JPA가 함께 쓰게 되고, 칸 20여 개를 엔티티로 옮겨야 한다. 이번 범위를 넘는다 |

- JdbcClient: Spring의 SQL 실행 도구. SQL을 직접 쓰고 결과를 Java 값으로 받는다. JPA: 표를 객체(엔티티)로 매핑하고 SQL을 대신 만들어 준다(ORM).

### D2. `memberId`·`subjectId` 표기

| 안 | 값 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. `person_id` 숫자를 문자열로 그대로 (추천)** | `"31"` | 판정 요청 `members[].member_id`(-402가 이미 `String.valueOf(personId)`로 보냄)와 글자까지 같다. 바꾸는 코드가 없다 | 명세 예시(`"member-1"`)를 고쳐야 한다 |
| B. 접두어를 붙임 | `"member-31"`, `"child-3"` | 명세 예시와 같다 | 엔진 `member_id`와 달라져 BE가 계속 붙이고 떼야 한다. 「같은 값」 원칙과 어긋난다 |

FE는 해석하지 않고 그대로 쓰므로 화면에는 영향이 없다. 정한 값은 -309(A22 `subjectId`·`questionId` `Q22-1:31`)에도 쓴다.

### D3. 온보딩 자녀 목록을 다시 저장할 때 행을 맞추는 기준

온보딩 4단계 저장은 자녀 목록 전체(생년월일·같은 세대)를 보내고 행 ID는 보내지 않는다.

| 안 | 맞추는 기준 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 생년월일로 맞추기 (추천)** | 같은 생년월일끼리 등록 순서대로 짝짓는다. 짝이 있으면 행을 남기고 같은 세대 칸만 고친다. 남는 새 자녀는 행을 더하고, 남는 옛 자녀 행은 지운다 | FE 변경이 없다. 중간 자녀를 지워도 남은 자녀의 행·답이 그대로다(쌍둥이도 순서로 짝지음) | 생년월일 오타를 고치면 다른 자녀로 보아 그 자녀의 자녀별 답(입양 등)이 사라진다 |
| B. 순서로 맞추기 | 목록의 n번째 ↔ 기존 n번째 행 | 단순하다 | 첫째를 지우면 둘째의 답이 첫째 행으로 밀린다(틀린 사람에게 답이 붙음) |
| C. FE가 행 ID를 같이 보냄 | `children[].personId` | 가장 정확하다 | 머지된 FE 온보딩(-331)을 고쳐야 한다. 티켓 원칙(FE 온보딩 변경 없음)과 어긋난다 |

-244(내 정보 수정)는 화면이 행 ID를 알 수 있으니 C를 쓸 수 있다. 이 티켓의 갱신 메서드는 A로 만들고, -244가 필요하면 ID를 받는 길을 더한다.

### D4. 인원 상한을 BE에서도 검사할지

FE는 관계별 최대 인원을 막는다(부모 2·조부모 4·배우자의 부모·조부모 4·손자녀 9, `COUNTED_RELATION_MAX`). BE는 지금 0 이상만 본다.

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. BE도 같은 상한을 검사 (추천)** | `OnboardingProfile.checkCounts`에서 상한을 넘으면 400 `PROFILE_ANSWER_INVALID` | 이제 인원만큼 행을 만들므로, 잘못된 요청 하나로 행이 수백 개 생기는 것을 막는다 | FE·BE 두 곳에 같은 숫자가 있다 |
| B. 검사하지 않음 | 지금처럼 0 이상 | 변경이 적다 | 위 위험이 남는다 |

### D5. A27(자녀 추가)을 「자녀 없음」(4-1 `has_children` 아니요·미답)인 회원이 부를 때

온보딩 규칙(`OnboardingProfile.resolveChildren`)은 `has_children`이 「예」가 아니면 자녀 목록을 비운다. 그대로 두면 A27로 더한 자녀가 다음 4단계 저장에서 지워진다.

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. `has_children`을 「예」로 바꾸고 더한다 (추천)** | 같은 트랜잭션에서 4-1을 ANSWERED 예로 저장 | 자녀를 더했다는 사실과 프로필이 맞는다. 입력 버전은 한 번만 오른다 | 4-1 답을 이 API가 고친다 |
| B. 409로 거절 | 오류 코드를 새로 둔다 | 4-1을 건드리지 않는다 | 명세에 없는 오류가 생기고, 자녀별 질문 화면에서 막힌다 |
| C. 행만 더한다 | 4-1은 그대로 | 단순하다 | 다음 온보딩 저장에서 자녀가 지워진다 |

### D6. A26이 지울 「그 사람에 연결된 공고 전용 답」

명세는 A26이 그 사람의 공고 전용 답도 지운다고 했다. 공고 전용 답은 `notice_specific_response.answers_json`(회원·공고당 한 행)에 둘 예정인데, 사람별 답을 그 안에 어떤 모양으로 둘지는 -309가 아직 정하지 않았다(지금 이 칸을 쓰는 코드는 A6 내 신청 구분뿐이고 `answers_json`은 비어 있다).

| 안 | 이 티켓 | -309 |
| --- | --- | --- |
| **A. 행만 지우고 공고 전용 답 정리는 -309에 넘김 (추천)** | 행을 지운다. 행 칸에 저장된 답(생년월일·같은 등본 등)은 행과 함께 사라진다. 공고 전용 답을 지우는 자리는 서비스에 한 곳으로 둔다(지금은 지울 것이 없음) | 사람별 공고 전용 답의 모양을 정할 때 그 자리를 채운다 |
| B. 이 티켓에서 `answers_json` 모양까지 정함 | 모양을 정하고 지우기까지 구현 | 정한 모양을 따른다 |

B는 -309 설계를 앞당겨 정하는 일이라 범위를 넘는다.

### D7. 「세대원 행은 온보딩 인원으로 서버가 만든다」를 어디에 남길지

| 안 | 내용 |
| --- | --- |
| **A. 새 ADR 0012 (추천)** | 대안(B 처음 답할 때 만들기, C v1에서 사람별로 묻지 않기)을 비교해 고른 설계라 ADR 대상이다(backend AGENTS). 11/05 결정이라 `Accepted`. ADR 0009는 고치지 않고 관련 링크만 더한다 |
| B. 계획·결과 문서에만 | 문서는 줄지만 -244·-309가 저장 규칙을 찾기 어렵다 |

## 행 맞추기 규칙 (member domain)

관계별 인원(`co_registered_counts`) 상태를 보고 관계마다 「인원 수 = 온보딩 출처 행 수」가 되게 맞춘다. 순서(`ordinal`)는 1부터 빈틈없이 둔다.

| 인원 상태 | 처리 |
| --- | --- |
| ANSWERED, 처음 저장(부모 2) | 부모 1·2 행을 만든다. 같은 등본 ANSWERED 예, 생년월일 NOT_ANSWERED |
| ANSWERED, 늘림(조부모 1 → 2) | 뒤 번호(조부모 2) 행을 더한다. 있던 행과 답은 그대로 |
| ANSWERED, 줄임(조부모 2 → 1) | 뒤 번호부터 지운다. 그 행 칸에 저장한 답도 함께 사라진다 |
| ANSWERED, 관계를 뺌(부모 0) | 그 관계의 온보딩 출처 행을 모두 지운다 |
| NOT_APPLICABLE (1-4 아니요, 그 외 사람만 고름) | 온보딩 출처 행을 모두 지운다 |
| UNKNOWN (잘 모르겠어요) | 행을 만들지 않고 있던 행은 그대로 둔다 |
| NOT_ANSWERED (관계를 다시 골라 인원을 다시 물음) | UNKNOWN과 같이 그대로 둔다. 인원을 답하면 그때 맞춘다 |
| 같은 인원을 다시 저장 | 아무것도 바꾸지 않는다 |
| MANUAL 행(따로 사는 가족) | 대상이 아니다. A24~A26으로만 바뀐다 |

- 행이 바뀌면 그 저장의 「바뀜」에 넣어 입력 버전을 한 번만 올린다(지금 흐름과 같음). 판정은 돌리지 않는다.
- 공개 처리: 온보딩 저장(`OnboardingService.saveOnboardingStep`)이 같은 트랜잭션에서 부르고, -244가 같은 메서드를 부른다.

## 명세에 더할 규칙 (A24~A27, 명세가 정하지 않은 부분)

| 항목 | 규칙 | 이유 |
| --- | --- | --- |
| 경로 | `/api/me/household-members`, `/api/me/household-members/{memberId}`, `/api/me/children` | A1(`/api/me/notices/...`) 구현과 같은 앞부분 |
| A24·A25 칸 | `birthDate`·`isResidentTogether`는 `{answerState, value}`. 상태는 `ANSWERED`·`UNKNOWN`, 칸을 비우면(null) `NOT_ANSWERED`로 저장한다. A25는 보낸 내용으로 두 칸을 통째 바꾼다 | A24와 같은 Body로 쓰는 PUT이라 통째 바꾸기가 단순하다 |
| 온보딩 카드 수정 | 관계는 지금 값과 같아야 하고(다르면 400), 같은 등본은 늘 ANSWERED 예다(다른 값을 보내면 400) | `relationLocked`, 23번 결정 |
| A24 관계 | `PARENT`·`GRANDPARENT`·`SPOUSE_PARENT_OR_GRANDPARENT`·`GRANDCHILD`만 받는다. `OTHER`는 400 | Figma 추가 시트에 선택지가 없고, 「그 외 사람」은 세대구성원이 아니다 |
| 카드 순서·번호 | 관계마다 온보딩 행(`ordinal` 순) 다음 MANUAL 행(등록 순)으로 번호를 매긴다. A26 뒤 번호는 다시 매긴다 | 명세 30번 |
| 카드 이름 | `부모 1`·`조부모 1`·`배우자의 부모·조부모 1`·`손자녀 1`·`그 외 사람 1`(FE 온보딩 `RELATION_LABELS`와 같은 말) | 명세 `label` |
| `isComplete` | 두 칸 모두 `NOT_ANSWERED`가 아니면 true | 「정보 입력 필요」 표시 |
| `relationLocked`·`deletable` | 온보딩 카드 true·false, MANUAL 카드 false·true | 명세 10·29번 |
| 남의 ID | 없거나 남의 `memberId`, 숫자가 아닌 ID, 자녀 행 ID는 404 `MEMBER_NOT_FOUND` | 명세 |
| 입력 버전 | A24·A26·A27은 +1, A25는 값이 바뀔 때만 +1. 재판정은 하지 않는다 | 명세, `MemberInputVersionService` 규칙 |
| A27 응답 | 저장 뒤 자녀 전체 `{subjectId, relation: CHILD, label: 자녀 n, child: {birthDate, isResidentTogether}}` | 명세(A22 `subjects[]`와 같은 모양) |

## 할 일 — 파일 단위 (추천안 기준)

DB

- `backend/src/main/resources/db/migration/V<만드는 시각>__add_household_person_origin.sql`(새로):
  - `member_household_person`에 `origin varchar(16)`(MEMBER만: `ONBOARDING`·`MANUAL`), `ordinal integer`(ONBOARDING만, 1 이상).
  - 기존 MEMBER 행은 `origin = 'MANUAL'`로 채운 뒤 CHECK를 건다(지금 개발 DB엔 0개).
  - CHECK `ck_mhp__origin_values`, `ck_mhp__origin_by_type`(MEMBER ↔ 출처 있음), `ck_mhp__ordinal_by_origin`(ONBOARDING ↔ 순서 있음, NULL 비교는 `coalesce`로), `ck_mhp__ordinal_range`.
  - 유일 인덱스 `uq_mhp__onboarding_slot (member_id, relation, ordinal) WHERE origin = 'ONBOARDING'`.
  - `COMMENT ON` 칼럼·제약·인덱스. 기존 표 주석의 `person_type`·`relation` 설명도 새 칼럼에 맞춘다(새 파일에서 `COMMENT ON` 다시 씀).
  - 채우기: `co_registered_counts_state = 'ANSWERED'`인 회원의 인원 4칸만큼 ONBOARDING 행을 넣는다(같은 등본 ANSWERED 예). 프로필 수정 시각 트리거가 그 회원의 `profile_updated_at`을 바꾼다. 입력 버전은 올리지 않는다(판정 재사용 키에 요청 본문이 들어가 `members[]`가 바뀌면 재판정된다).

member domain

- `domain/profile/OnboardingMemberRows.java`(새로, 이름은 함수 네이밍 문서를 보고 정함): 위 「행 맞추기 규칙」. 입력 = 인원 답과 지금 온보딩 출처 행(관계·순서·행 ID), 출력 = 더할 칸(관계·순서)과 지울 행 ID. 저장소를 모르는 순수 계산이다.
- `domain/profile/ChildRows.java`(새로) 또는 같은 위치: D3 A 자녀 짝짓기(생년월일 + 등록 순서).
- `domain/profile/HouseholdMemberCard.java` 등(새로): 카드 번호·이름·`isComplete`·`relationLocked`·`deletable` 계산.
- `domain/profile/OnboardingProfile.java`: D4 인원 상한 검사(`checkCounts`). 상한 값은 FE와 같은 표.
- `domain/profile/HouseholdPerson.java`: 출처·순서를 읽어야 하면 칸을 더한다(판정 쪽 사용처 영향 확인).

member infrastructure

- `infrastructure/persistence/MemberProfileRepository.java`: `replaceChildren` → 행을 유지하는 갱신(D3). 온보딩 출처 행 읽기·더하기·지우기.
- `infrastructure/persistence/HouseholdMemberRepository.java`(새로, 파일이 너무 커지면): MANUAL 행 더하기·고치기·지우기, 회원 소유 확인 조회, 자녀 한 명 더하기.

member application

- `application/HouseholdMemberService.java`(새로): A24~A26, 카드 목록 조회(-309 A22 `list.items`가 재사용), 공개 행 맞추기(온보딩·-244가 부름), A27 자녀 추가(D5 A).
- `application/OnboardingService.java`: 답이 바뀐 저장에서 행 맞추기를 같은 트랜잭션으로 부르고, 행이 바뀌면 「바뀜」에 넣는다. 자녀는 새 갱신 메서드로.
- `application/dto/request`·`response`(새로): `HouseholdMemberRequest`, `ChildAddRequest`, `HouseholdMembersResponse`(카드), `ChildrenResponse`. 예외 `HouseholdMemberNotFoundException`(404 `MEMBER_NOT_FOUND`), `HouseholdMemberNotDeletableException`(409 `MEMBER_NOT_DELETABLE`), 입력 오류는 400 `VALIDATION_FAILED`.

member presentation

- `presentation/HouseholdApi.java`·`HouseholdController.java`·`HouseholdExceptionHandler.java`(새로): A24~A27 HTTP 계약·문서(Swagger)와 오류 변환. 모든 경로 Access 토큰 필요.

판정 연결 확인

- `src/test/.../judgment/infrastructure/profile/MemberProfileSnapshotReaderTest.java`: 온보딩 출처 행은 `is_resident_together` true로, MANUAL 행은 입력값대로 `members[]`에 실리는 테스트(코드 변경은 없을 것으로 봄. `MemberProfileSnapshotReader`가 행 칸을 그대로 옮긴다).

테스트

- `domain/profile/OnboardingMemberRowsTest`(새로): 규칙 표 한 줄씩.
- 자녀 짝짓기 단위 테스트: 중간 자녀 삭제, 쌍둥이, 생년월일 변경, 같은 세대만 변경.
- `OnboardingProfileTest`: 인원 상한.
- `OnboardingIntegrationTest`: 부모 2·조부모 1 저장 → 행 3개, 같은 값 다시 저장 → 행·입력 버전 그대로, 줄이기·관계 빼기·1-4 아니요 → 행 삭제·MANUAL 행 유지, 자녀 목록 다시 저장 → 남은 자녀 `person_id` 유지.
- `HouseholdIntegrationTest`(새로, MockMvc + Testcontainers): A24~A27 정상, 400(관계 OTHER·잠긴 관계 변경·같은 등본 변경·출생 자녀인데 같은 세대 없음), 404(남의 ID·자녀 ID·숫자 아닌 ID), 409(온보딩 카드 삭제), 401, 입력 버전.
- 마이그레이션 채우기 테스트(새로): 테스트 DB 안에 빈 DB를 하나 더 만들어 Flyway를 이 파일 바로 앞 버전까지 적용 → 인원을 답한 회원을 넣음 → 최신까지 적용 → 행 수·같은 등본·순서 확인. 저장소에 이 방식의 시험이 아직 없어 처음 만든다.
- `MemberProfileMigrationTest`·`DbRolePermissionTest`·`DependencyRulesTest`: 새 칼럼·제약으로 깨지는 곳이 있으면 맞춘다.

문서

- `docs/api/notice-analysis-api.md`: 「세대원 카드」~A27을 노션 기준으로 맞추고 「명세에 더할 규칙」과 「BE 구현(-455)」 절을 더한다. D2 표기(`"31"`)로 예시를 고친다.
- `backend/docs/adr/0012-household-member-rows-from-onboarding-counts.md`(새로)·`docs/adr/README.md` 목록, ADR 0009에 관련 링크 한 줄(D7).
- `backend/src/main/java/com/oinkoink/domain/README.md`(member 모듈 주요 클래스), `db/migration/README.md`(세대원 행 출처 한 줄).
- 계획서·결과 문서. 은진님(FE 추가 질문 화면)·가은님(-244 호출 방법)·재현님(-460 배포 순서)께 알릴 내용 초안.

## 검증 — 단계 → 확인 방법

- 규칙·짝짓기 → 단위 테스트(`./gradlew test --tests ...`).
- 온보딩 저장·A24~A27·마이그레이션 채우기·판정 요청 연결 → Testcontainers 통합 테스트(로컬 Docker 필요).
- 전체 → `backend/`에서 `./gradlew build`(checkstyle·NullAway·ArchUnit 포함).
- 가독성 → `docs/conventions/backend/readability.md`·`function-naming.md`를 읽고 선언·생성·사용 흐름을 검토해 결과 문서에 근거와 한계를 적는다.
- 배포 뒤(머지·배포는 사람) → 개발 DB 조회만: 인원을 답한 회원(지금 1명, 부모 2)의 ONBOARDING 행 2개가 생겼는지.

## 배포 순서·위험

- -460(엔진이 온보딩 5-2 답으로 같은 등본 세대원 주택을 채움)과 같이 또는 -460이 먼저다. 행이 생긴 뒤 엔진이 그대로면 세대원마다 주택을 묻게 된다(티켓 본문). 머지 전에 -460 상태를 확인하고, 늦으면 알린다.
- 마이그레이션은 머지 뒤 고칠 수 없다. develop에 더 늦은 버전 파일이 먼저 들어오면 rebase 때 이 파일의 버전을 올린다.
- 판정 요청 `members[]`가 바뀌므로 인원을 답한 회원은 다음 A1에서 재판정된다(의도한 동작).

## 하지 않을 것

- 추가 질문 조회·답 저장 A22·A23(-309). 카드 목록 조회 메서드만 공개한다.
- 사람별 소득·자산·자동차·주택 칸(-456), 세대원 수 계산(-416), 판정 요청 `members[]` 만들기 자체(-402, 머지됨).
- 내 정보 수정 API 자체(-244). 행 맞추기 공개 메서드만 둔다.
- 사람별 공고 전용 답 모양과 그 삭제(D6, -309).
- FE 화면 변경(은진님·-201, 알림만).

## 열린 질문

- D1~D7 선택. 추천은 모두 A.
- 「명세에 더할 규칙」 표를 그대로 명세에 넣어도 되는지(노션 원본은 지영이 고침).
