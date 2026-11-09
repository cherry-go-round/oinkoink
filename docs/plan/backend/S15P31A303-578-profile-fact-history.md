# S15P31A303-578 — 프로필 시점별 값 저장과 판정 요청 이력 칸

## 티켓·완료 기준

- 티켓: [S15P31A303-578](https://ssafy.atlassian.net/browse/S15P31A303-578)
- 브랜치: `feat/S15P31A303-578-profile-fact-history`
- 완료 기준(11/09 결정 반영. 티켓 본문은 계획 확인 후 같이 고친다)
  - [ ] 시점별 값이 필요한 항목을 정한다 → 아래 「이력 대상 항목」
  - [ ] 저장 구조(이력 표)와 마이그레이션 범위를 정하고 ADR 0020로 남긴다
  - [ ] ~~변화와 정정을 구분하는 U4 신호를 FE와 정한다~~ → 하지 않음. 수정은 모두 「현실이 바뀜」, 저장한 날부터 적용(가은 결정)
  - [ ] 값을 고르는 위치를 AI 담당과 정한다 → 엔진이 고른다(지영 님 답, 11/09). BE는 `person.fact_history`를 싣는다
  - [ ] 시점별 값 저장(마이그레이션 포함)
  - [ ] 판정 요청에 `fact_history`를 싣는다. 첫 값은 그 이전 기간 전체에 적용된다(엔진 처리, BE는 실제 저장일을 보낸다)
  - [ ] 입력 버전 증가·같은 값 재저장 규칙(-244)이 유지된다
  - [ ] 테스트 작성·통과(9월·10월 소득 예시 포함), judgment README·FE-BE API 명세의 판정 요청 설명 반영

## 왜 필요한가

요구사항 6.1은 현실이 바뀌면 이전 값을 두고 새 시점의 값을 더하도록 한다. 9월 3일에 소득 250만 원을 넣고 10월 15일에 300만 원으로 고치면, 기준일이 10월 14일 이전인 공고는 250만 원으로 판정해야 한다. 지금 프로필 표(ADR 0009)는 항목마다 현재 값 하나만 두고 덮어써서 이 구분을 할 수 없다.

판정 엔진은 기준일을 규칙마다 따로 갖고 있다(공고일·신청일·고정 날짜). 그래서 BE가 값을 하나로 골라 보낼 수 없고, 항목별 이력을 보내 엔진이 고르게 한다(지영 님 답 Q1).

## 결정

### 이력 대상 항목 (본인 표 칼럼만)

| 묶음 | 칼럼 |
| --- | --- |
| 소득 | `applicant_monthly_income`, `spouse_has_income`, `spouse_monthly_income`, `co_registered_parents_monthly_income`, `co_registered_members_monthly_income` |
| 자산 | `applicant_total_assets`, `spouse_total_assets`, `co_registered_parents_total_assets`, `co_registered_members_total_assets` |
| 자동차 | `owns_car`, `applicant_car_value`, `spouse_car_value`, `co_registered_parents_car_value`, `co_registered_members_car_value` |
| 무주택 | `owns_house`, `household_member_owns_house`, `spouse_owns_house`, `co_registered_parents_owns_house`, `co_registered_members_owns_house`, `supported_ascendant_owns_house` |
| 거주지 | `residence_sido`, `residence_sigungu`, `residence_move_in_date`, `residence_start_date`, `sido_residence_start_date` (같은 날짜로 함께 남김) |
| 추가(지영 님 제안) | `is_household_head`, `welfare_qualifications` |

넣지 않음: 날짜 칸(생년월일·혼인신고일·청약 가입일 등), 청약 납입 횟수·금액, 혼인·학생·취업 준비 여부(열린 질문 2), 자녀·세대원 행과 인원 칸(`co_registered_counts`).

### 저장 구조

새 표 `housing.member_profile_fact_history` 하나에 항목 1개 × 시점 1개를 한 행으로 둔다.

| 칼럼 | 내용 |
| --- | --- |
| `member_id` | FK `member` ON DELETE CASCADE |
| `field_key` | 카탈로그 식별자(위 표의 칼럼 이름) |
| `effective_from` | 이 값이 적용되기 시작한 날(저장한 날, KST) |
| `state` | `housing.answer_state` |
| `value` | `jsonb`. 판정 요청에 실을 값 그대로(숫자·불·문자·날짜 문자열·목록). ANSWERED가 아니면 null |

- PK `(member_id, field_key, effective_from)`. 같은 날 여러 번 고치면 그 날 행을 덮어쓴다.
- 값 칼럼을 jsonb 하나로 두는 것은 ADR 0009에서 피한 EAV 꼴이다. 다만 이 표는 판정 요청에 그대로 싣는 사본이고, 값 검사는 지금처럼 본인 표의 CHECK가 맡는다. 그래서 타입별 칼럼을 두지 않는다(ADR 0020에 적는다).
- 현재 값은 지금처럼 본인 표에 둔다. 이력 표는 판정 요청용 사본이다.

### 이력을 쌓는 규칙 (도메인 규칙, 순수 함수로 테스트)

저장 전후 값이 달라진 대상 칸마다:

1. 그 칸의 가장 늦은 이력이 **오늘**이면 그 행을 새 값으로 덮어쓴다.
2. 가장 늦은 이력의 상태가 `UNKNOWN`·`NOT_ANSWERED`면 그 행을 새 값으로 덮어쓴다. 「몰랐던 것을 알게 됨」이라서다(지영 님 요청). 이력이 없을 때도 같다.
3. 그 밖(이전 값이 `ANSWERED`·`NOT_APPLICABLE`)이면 `effective_from = 오늘`로 새 행을 더한다.
4. 거주지 5칸은 하나라도 바뀌면 5칸 모두 같은 `effective_from`으로 위 규칙을 적용한다.

덮어쓸 때 `effective_from`은 그대로 둔다. 2번으로 덮어쓴 첫 값도 엔진이 그 이전 기간 전체에 적용한다.

### 처음 행과 기존 회원

- 마이그레이션이 기존 회원의 대상 칸 현재 값을 첫 행으로 넣는다. `effective_from`은 금액 칸이면 `_as_of`, 아니면 `member.created_at`의 KST 날짜다. 첫 값은 엔진이 과거 전체에 적용하므로 날짜는 순서만 맞으면 된다.
- 새 회원은 온보딩 저장 때부터 위 규칙으로 쌓인다.

### 판정 요청

- `person.fact_history`: `{칼럼: [{from, state, value}]}`. **행이 2개 이상인 칸만** 싣는다. 1개면 지금 `facts`와 같아 보낼 필요가 없다.
- `facts`·`unknown_fields`·`not_applicable_fields`는 지금처럼 현재 값이다.
- 재사용 키에는 요청 본문이 들어가므로 이력이 바뀌면 자동으로 새로 판정한다. 이력은 값이 바뀔 때만 늘고, 그때 입력 버전도 오른다.
- 엔진 `Person`은 `extra="forbid"`다. 엔진이 `fact_history`를 받기 전에 BE가 보내면 모든 판정이 422로 실패한다. 순서는 열린 질문 1.
  - 11/09 MR 리뷰 반영: develop 머지가 개발 서버 자동 배포로 이어져 머지 순서만으로는 막을 수 없다. 보내기만 설정 `oinkoink.judgment.send-fact-history`(`JUDGMENT_SEND_FACT_HISTORY`, 기본 `false`)로 끄고 지금 머지한다. 이력은 꺼져 있어도 쌓이고, 엔진 배포 뒤 켠다(열린 질문 1의 (b)).

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V2026111xxxxx__create_member_profile_fact_history.sql`: 표·PK·FK·CHECK(ANSWERED ↔ value not null), 기존 회원 첫 행 채우기.
- `backend/src/main/java/com/oinkoink/domain/member/domain/profile/FactHistory.java`(새): 대상 칸 명단, 거주지 묶음, 위 규칙 1~4(이전 최신 행 + 바뀐 값 → 덮어쓰기/더하기 목록).
- `backend/.../member/infrastructure/persistence/MemberFactHistoryRepository.java`(새, JDBC): 칸별 최신 행 읽기, 덮어쓰기·더하기, 회원 이력 전체 읽기.
- `backend/.../member/application/ProfileFactHistoryWriter.java`(새): 저장 전후 답을 받아 `FactHistory`로 바뀐 행을 저장한다.
  - 호출: `OnboardingService.updateStepAnswers`(온보딩·U4, `before`·`after`)와 `ProfileAnswerWriter.saveSelf`(A23·U4 추가 질문, 이전 값·`updates`). 본인 표에 쓰는 곳은 이 둘뿐이다(`HouseholdMemberService`의 `has_children`은 대상이 아니다).
- `backend/.../member/application/MemberProfileQueryService.java`: `CompletedProfile`에 이력(2행 이상인 칸만) 추가.
- `backend/.../judgment/infrastructure/client/ProfileSnapshot.java`, `dto/Person.java`: `factHistory` 추가(JSON `fact_history`, 비면 빈 맵).
- `backend/.../judgment/application/MemberProfileSnapshotService.java`: 이력을 스냅샷에 싣는다. 지역 칸은 `facts`처럼 코드 → 이름으로 바꾼다.
- `backend/docs/adr/0020-member-profile-fact-history.md`(새), `backend/docs/adr/README.md`: 결정 기록·목록.
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`, `docs/api/notice-analysis-api.md`: 판정 요청 `fact_history` 설명. FE 응답은 바뀌지 않는다.
- 테스트
  - `FactHistoryTest`(새): 규칙 1~4, 같은 날 두 번 수정, UNKNOWN → 값 덮어쓰기, 거주지 묶음.
  - 통합 테스트(Testcontainers): 9/3 소득 250만 → 10/15 300만 저장 → 이력 2행 → 판정 요청 `fact_history`에 두 값. 같은 값 재저장 시 이력·입력 버전 그대로.
  - 마이그레이션 테스트: 기존 회원 첫 행.
  - `MemberProfileSnapshotServiceTest`: 1행 칸은 싣지 않음, 지역 이름 변환.

## 검증 — 단계 → 확인 방법

- 규칙·저장 → `FactHistoryTest`, 통합 테스트
- 판정 요청 모양 → 스냅샷 테스트, 엔진 계약 예시와 JSON 비교
- 전체 → `./gradlew build`(checkstyle·NullAway·ArchUnit·Testcontainers 포함)
- 엔진 연동 → 엔진 `fact_history` 반영 뒤 로컬에서 판정 한 번(엔진 MR 시점에 따라 결과 문서에 실행 여부를 적는다)

## 하지 않을 것

- 잘못 입력 정정 구분, U4·U5 요청 변경, FE 화면 변경
- 엔진의 값 고르기(지영 님 별도 티켓)
- 자녀·세대원 행, 인원 칸, 혼인·학생 칸 이력
- 「기준일이 전입일보다 앞이면 확인 필요」(엔진 쪽 별도 처리, 지영 님)
- 「결과가 바뀌었다는 안내」(-557)

## 열린 질문

1. **엔진과 머지 순서**: 엔진이 `fact_history`를 받기 전에 BE가 보내면 판정이 깨진다. (a) 엔진 MR이 먼저 머지된 뒤 이 MR을 머지한다(제안) / (b) 설정값으로 보내기를 켜고 끈다.
2. **혼인·학생·취업 준비 여부**: 이번에는 넣지 않는다(제안). 바뀌면 배우자 칸·질문 노출도 함께 바뀌어 따로 다뤄야 한다.
3. **세대주·수급 자격 추가**: 지영 님 제안대로 넣는다(제안).
