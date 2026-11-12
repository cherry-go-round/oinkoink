# S15P31A303-533 — 찜·담아둠 저장 구조 설계

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-533
- 브랜치: `feat/S15P31A303-533-like-saved-storage` (develop 61eec0d)
- 완료 기준:
  - [ ] 선택지 비교·결정을 계획서에 남긴다(필요하면 ADR) → 아래 D1~D6, ADR 0021
  - [ ] 마이그레이션 초안과 DB 담당 확인

## 왜 필요한가

-534(찜 API)와 -535(저장됨 API)가 같은 저장 구조를 쓴다. 은진님 FE 연동 -560·-561이 그 둘을 기다린다. 저장 구조가 먼저 정해져야 두 API를 화·수에 만들 수 있다.

화면 흐름은 -538 「11/09 화면 결정」을 따른다. 찜은 한 공고 안에서 여러 개다. 월드컵이나 찜 1개로 고른 주택은 공고마다 1개만 「저장됨」이 된다. 저장됨은 늘 찜한 주택 중 하나다. 저장됨 주택은 신청 관리의 모든 단계 카드에서 「주택 바로보기 ›」로 이어진다.

## 따를 백엔드 규칙 (11/09 develop 857ea9b 기준으로 다시 확인)

읽은 문서: `backend/AGENTS.md`, `docs/conventions/backend/function-naming.md`·`readability.md`, `backend/README.md`(검사·테스트), `domain/README.md`, `db/migration/README.md`, ADR 0008·0014·0015·0016·0017, `애그리거트구조.mmd`, `용어사전.md`.

11/09 최신화로 바뀐 규칙: 다른 모듈이 구현하는 계약은 `*Port`(ADR 0017, `function-naming.md` 7절), 모듈 순서 위반은 동결 없이 바로 실패(`DependencyRulesTest`). develop에 ADR 0017~0020(0020은 -578 프로필 이력)이 먼저 들어와 이 티켓의 ADR은 **0021**이다. -578이 마이그레이션 `V202611091420__create_member_profile_fact_history.sql`과 권한 테스트·마이그레이션 README 줄을 더했다. 이 티켓의 `V202611091422`가 더 늦은 버전이라 버전은 그대로 두고, 겹친 줄은 양쪽을 모두 남겼다. 용어사전·애그리거트 구조는 develop에서 바뀌지 않았다.

이 티켓(-533)에서 지킬 것:

| 규칙 | 출처 | 이 티켓에서 |
| --- | --- | --- |
| 마이그레이션 파일 이름 `V<yyyyMMddHHmm>__<설명>.sql`, 머지된 파일은 고치지 않는다 | `db/migration/README.md` | 새 파일 하나. develop에 더 늦은 버전이 먼저 머지되면 rebase 뒤 버전을 올린다 |
| 새 테이블은 같은 파일에 GRANT, `DbRolePermissionTest` 분류에도 추가 | `db/migration/README.md` | backend만 SELECT·INSERT·UPDATE·DELETE. 테스트에 `expected.put` 한 줄과 티켓 주석 |
| 제약 이름 `pk_`·`fk_`·`uq_`·`ck_`·`nn_` + `<테이블>__<뜻>`, 테이블·칼럼·제약마다 `COMMENT ON`, 머리에 `SET LOCAL lock_timeout`·`statement_timeout` | 기존 마이그레이션(`V202611071330__create_notice_complex.sql`, `V202611051542__add_household_person_origin.sql`) | 같은 형식. 부분 UNIQUE 인덱스는 최근 예 `uq_mhp__onboarding_slot`처럼 `uq_notice_house_like__saved_per_notice` |
| 회원 FK는 `ON DELETE CASCADE NOT DEFERRABLE` | 회원 프로필 표(-281) | 같게 |
| 저장 방식 선택은 ADR로 남긴다. 확인받기 전 `Proposed`, 확인 뒤 `Accepted` | `backend/AGENTS.md` 「ADR 작성과 참조」, `adr/README.md` | ADR 0021 |
| 업무 개념은 용어사전·애그리거트 구조를 기준으로 한다 | `backend/AGENTS.md` 「DDD 적용 범위」 | 찜·저장한 주택이 두 문서에 없다 → D7 |
| 테스트에 Docker가 필요하다. 커밋 전에 `./gradlew build`를 한 번 돌린다 | `backend/README.md` 「테스트」·「검사 명령」 | Docker Desktop을 켜고 실행 |
| DB 테스트는 `@SpringBootTest` + `@Import(TestcontainersConfiguration.class)` | `MemberProfileMigrationTest` | 같은 틀. 제약 위반 뒤에도 다음 문장을 실행하려고 트랜잭션 없이 UUID 키로 행을 만든다 |

다음 티켓(-534·-535)의 코드가 따를 모양(이번에는 만들지 않는다. 미리 맞춰 둘 이름만 정한다):

| 계층 | 둘 것 | 규칙 |
| --- | --- | --- |
| `presentation` | Controller, `presentation/api`의 `*Api`·`*Examples`, `presentation/dto`의 `*Request` | 요청 DTO는 서비스에 넘기지 않는다(ADR 0014). OpenAPI 애너테이션은 `api`·`dto`에만. 200이 아니면 `ResponseEntity` |
| `application` | `*Service`(찜·저장 흐름, 트랜잭션), 조회 계약 `*QueryRepository` interface | 응답 타입은 `application/dto/response`의 `*Response`(ADR 0016). 조회 구현은 `Jdbc*QueryRepository`(ADR 0015) |
| `domain` | 저장 규칙(찜한 주택만 저장, 공고마다 하나) | 업무 규칙은 domain, application은 순서만 |
| `infrastructure` | `Jdbc*QueryRepository`, 저장용 `*Repository`(`JdbcClient`) | 저장용은 interface 없이 -313 `ConfirmationPreferenceRepository`와 같은 형태(ADR 0015 「저장용 Repository는 대상이 아니다」) |
| 이름 | `application`·`domain`·`infrastructure`에 화면 이름을 쓰지 않는다 | 「월드컵」은 화면 이름이라 `SavedHouse`·`saveHouse`처럼 하는 일로 짓는다(`function-naming.md` 7절) |
| 의존 | `housingapplication` → `notice`(앞 순서 모듈) | `recruitUnitId` ↔ `natural_key` 변환은 `notice`의 조회 계약(`*QueryRepository`)으로 읽는다. 허용 방향이라 `*Port`는 필요 없다(ADR 0017, `DependencyRulesTest`). `natural_key`로 다시 분석한 공고에 붙이는 방식은 -378 `SavedDocumentChecks`에 선례가 있다 |

## 지금 DB에서 확인한 것

매물(단지 × 주택형) 자체는 공고 추출 데이터로 이미 있다. 새로 필요한 것은 「어느 회원이 어느 매물을 찜·저장했는지」다.

```text
공고 데이터 (AI가 추출해 채움, 이미 있음)
notice (공고)
 └ recruitment_unit (모집단위 = 단지)
    ├ supply_allocation (단지 × 주택형 × 신청 구분, 공급 호수)
    └ rental_terms (보증금·월세)

회원 데이터 (backend가 씀, 새로 필요)
member ─┬─ notice_house_like (찜, 저장됨 표시 포함) ─── notice
```

| 확인한 것 | 내용 | 설계에 주는 뜻 |
| --- | --- | --- |
| 추출 모집단위 ID `source_recruit_unit_id` (API의 `recruitUnitId`) | `RU-{해시}-{묶음}-{순번}` 꼴이다. 순번은 LLM이 낸 순서다(`ai/.../extract/convert_data.py`). 재추출하거나 정정공고가 나오면 새 행이 생긴다 | 찜에 그대로 저장하면, 재추출 뒤 같은 ID가 **다른 단지**를 가리킬 수 있다 |
| 내부 모집단위 ID `recruit_unit_id` (BIGINT) | 규칙 차수(`rule_revision`)마다 새로 발급한다 | 재추출하면 찜이 옛 차수 행을 가리킨다 |
| 모집단위 `natural_key` | 「이름\|시·군·구」다(`ai/.../validate/notice_data.py`). DB 설명은 「원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 쓰는 키」다 | 재추출·정정 뒤에도 같은 단지를 다시 찾을 수 있다 |
| `supply_allocation.house_type` | 주택형 원문(예: 36A) | 찜의 두 번째 키 |
| `notice_complex` (A28 단지 좌표·주변 시설) | LH만 있고 SH는 없다 | 매물 키와는 상관없다. 말풍선 재료는 -608 |
| `housing_application_record.current_status` | CHECK 9개 값이다. 테이블 설명은 「실제 공급기관에 신청했다고 기록한」 기록이다. ADR 0008(진행 상태와 완료 분리)이 이 칸을 다룬다 | 신청 전 상태를 넣으면 뜻이 어긋난다 |
| `notice_specific_response.selected_target_json` | 회원·공고당 1행인 공고별 응답의 「검토하려고 선택한 신청 대상」 칸이다. 아직 아무 코드도 쓰지 않는다 | 저장됨을 둘 수는 있다(D1 ③) |
| `housing_application_record.actual_target_json` | 설명은 「회원이 실제 신청했다고 기록한 신청 대상」이다. 아직 아무 코드도 쓰지 않는다 | 신청 기록으로 넘어간 뒤 「주택 바로보기」 키를 둘 곳 |

## 결정할 것 — 선택지와 추천

### D1. 저장됨(담아둠)을 어디에 저장할까

| 선택지 | 좋은 점 | 나쁜 점 |
| --- | --- | --- |
| ① 신청 기록 `current_status`에 `SAVED` 추가 | 신청 관리 목록(B2)에 저절로 섞인다 | CHECK·`ApplicationStatus`·`ApplicationFlowRule`·B1·B2·B3·B4·B17·B18이 모두 바뀐다. 대부분 가은님·석호님 코드다. 「실제 신청한 기록」이라는 테이블 뜻과 어긋난다. ADR 0008을 다시 열어야 한다. 3일 안에는 위험하다 |
| ② 저장됨 전용 테이블(회원·공고당 1행) | 칼럼마다 DB 제약을 걸 수 있다 | 찜 테이블과 같은 주택 키를 두 번 저장한다. 저장한 주택이 찜 목록에 있는지 따로 맞춰야 한다 |
| ③ `notice_specific_response.selected_target_json` | 테이블을 새로 만들지 않는다. 회원·공고당 1행이라 「공고 1개 = 주택 1개」가 보장된다 | JSON이라 DB가 안쪽 모양을 검사하지 않는다. 찜과 다른 곳에 있어 ②와 같은 맞춤 문제가 있다. 저장한 시각을 JSON 안에 둬야 한다 |
| **④ 찜 테이블에 저장 표시 칼럼 `saved_at` (추천)** | 저장됨은 늘 찜 중 하나라는 화면 흐름과 그대로 맞는다. 테이블이 하나라 주택 키도 한 번만 저장한다. 「공고마다 저장됨 1개」는 부분 UNIQUE 인덱스로 DB가 막는다 | 저장한 주택의 찜을 풀면 저장도 같이 풀린다(아래 규칙) |

저장 규칙(④일 때):

- 저장하기(월드컵 우승, 찜 1개 「저장하기」): 그 찜 행에 `saved_at`을 넣는다. 같은 공고의 다른 찜 행은 `saved_at`을 비운다. 한 트랜잭션으로 한다.
- 「다시 고르기」: 월드컵을 다시 한 뒤 같은 방식으로 저장 표시를 옮긴다.
- 저장 취소: `saved_at`만 비운다. 찜은 남는다.
- 찜하지 않은 주택은 저장할 수 없다(화면에도 그런 길이 없다, -538).
- 저장된 주택의 찜을 풀면 행이 지워져 저장도 같이 풀린다. 이때 FE가 확인 문구를 띄울지는 -534·-560에서 정한다.
- 신청 기록으로 넘어갈 때는 주택 키를 `actual_target_json`에 복사한다. 그래야 찜을 풀어도 신청 관리 카드의 「주택 바로보기」가 남는다(-538 가정). 어느 API가 복사할지는 -535에서 정한다. B10(-310, 가은님 코드)을 바꿀지가 걸려 있다.
- `notice_specific_response.selected_target_json`은 이번에 쓰지 않는다.

### D2. 찜한 주택을 무엇으로 가리킬까 (주택 키)

| 선택지 | 좋은 점 | 나쁜 점 |
| --- | --- | --- |
| ⓐ 내부 `recruit_unit_id`(FK) + `house_type` | DB가 단지 존재를 보장한다 | 재추출·정정 때마다 찜을 새 차수 행으로 옮겨야 한다 |
| ⓑ 추출 ID `recruitUnitId` + `house_type` | FE가 A15·A17에서 받은 값을 그대로 쓴다 | 순번이 LLM 출력 순서라, 재추출 뒤 **조용히 다른 단지를 가리킬 수 있다** |
| **ⓒ 공고 `notice_id` + 모집단위 `natural_key` + `house_type` (추천)** | 재추출·정정 뒤에도 같은 단지를 다시 찾는다. 다른 단지로 잘못 이어지지 않는다 | FK가 없다. 재추출에서 단지 이름 표기가 바뀌면 못 찾는다 → 그때는 목록에서 숨긴다(지우지 않음, 다시 나타나면 보인다) |

- API 계약은 바꾸지 않는다. FE는 지금처럼 `recruitUnitId`(A15)와 `houseType`을 보낸다. BE가 현재 공고 버전·차수에서 `natural_key`로 바꿔 저장한다. 읽을 때는 거꾸로 현재 `recruitUnitId`로 바꿔 내린다. FE는 `natural_key`를 보지 않는다.

### D3. 찜 테이블

```text
housing.notice_house_like (공고별 주택 찜, 저장됨 표시 포함)
  notice_house_like_id  bigint identity PK
  member_id             bigint NOT NULL  FK member ON DELETE CASCADE
  notice_id             bigint NOT NULL  FK notice
  recruit_unit_natural_key text NOT NULL  -- recruitment_unit.natural_key 값
  house_type            varchar(64) NOT NULL  -- supply_allocation.house_type 원문
  created_at            timestamptz NOT NULL DEFAULT clock_timestamp()  -- 찜한 시각
  saved_at              timestamptz NULL  -- 저장됨으로 고른 시각. NULL이면 찜만 한 주택
  UNIQUE (member_id, notice_id, recruit_unit_natural_key, house_type)  -- 같은 주택은 한 번만 찜
  UNIQUE INDEX (member_id, notice_id) WHERE saved_at IS NOT NULL  -- 공고마다 저장됨은 1개만
  CHECK  recruit_unit_natural_key·house_type 공백 금지
  GRANT  backend SELECT·INSERT·UPDATE·DELETE (회원 테이블과 같음), AI 계정 없음
```

- 회원 데이터라 회원 테이블과 같이 다룬다. 회원을 지우면 같이 지워지고, AI 계정은 손대지 않는다.
- 공고별 찜 목록은 첫 UNIQUE의 앞 두 칸(`member_id`, `notice_id`)으로 찾으므로 인덱스를 따로 두지 않는다.

### D4. 찜에 신청 구분을 저장할까

| 선택지 | 내용 |
| --- | --- |
| **저장하지 않는다 (추천)** | 찜은 「단지 × 주택형」만 기억한다. 목록·월드컵에는 지금 내 신청 구분에 배정이 있는 찜만 내리고, 값은 내 신청 구분 행으로 채운다. 신청 구분을 바꿔도 찜은 지우지 않는다 |
| 저장한다 | 신청 구분 ID도 차수마다 바뀌어 D2와 같은 문제가 생긴다. 신청 구분을 바꾸면 찜이 따로 논다 |

### D5. 신청 관리 「저장됨」 카드를 어떻게 내릴까 (-535가 넘긴 질문)

| 선택지 | 내용 |
| --- | --- |
| (가) B2 응답에 섞기 | FE 호출은 한 번이다. 하지만 B2·B1(가은님 -252, 석호님 -375)의 카드 모양을 바꿔야 하고, `applicationId` 같은 칸이 비게 된다 |
| **(나) 따로 API로 내리고 FE가 「진행 중」 탭 맨 위에 붙이기 (추천)** | B1·B2를 건드리지 않는다. -535가 저장됨 목록(`saved_at`이 있는 찜)을 혼자 맡는다. 같은 공고에 신청 기록이 이미 있으면 저장됨 카드는 내리지 않는다(그 공고는 신청 기록 카드로 보인다) |

- (나)로 가면 가은님께는 B2를 바꾸지 않는다고 알리기만 하면 된다.

### D6. 코드 위치와 기록

- 찜·저장됨 코드는 `housingapplication` 모듈에 둔다. `domain/README.md`가 「개인 신청의 상태·준비 정보는 housingapplication」이라고 정해 두었기 때문이다. 별도 모듈은 만들지 않는다.
- 저장 방식 선택이라 ADR을 쓴다(`backend/AGENTS.md` 「ADR 작성과 참조」). ADR 0021은 지영님이 확인하면 `Accepted`로 쓴다.

### D7. 용어사전·애그리거트 구조에 찜을 넣을까

`backend/AGENTS.md`는 업무 개념을 용어사전과 애그리거트 구조 기준으로 표현하라고 한다. 지금 두 문서에 찜·저장한 주택이 없다. 「공고마다 저장한 주택은 하나」는 한 회원 × 한 공고의 찜 여러 행에 걸친 규칙이라, 그 묶음이 일관성 경계(애그리거트)가 된다.

| 선택지 | 내용 |
| --- | --- |
| **넣는다 (추천)** | 용어사전 「신청 기록·제출자료·다음 행동·일정」 절에 서비스 용어 두 줄을 넣는다. 찜(House Like, 자체 정의): 회원이 공고 안에서 마음에 드는 모집단위 × 주택형을 표시한 것, 신청 구분과 무관, 신청 기록이 아니다. 저장한 주택(Saved House, 자체 정의, 화면 「저장됨」, 기능 FUT-15 담아둠): 찜 중 이 공고에 신청하려고 고른 하나. 애그리거트 구조에는 「공고별 찜 애그리거트(회원 × 공고)」 상자를 넣고 회원 ID·공고 ID 참조 화살표를 단다 |
| 넣지 않는다 | 문서는 그대로다. 테이블만 생기고 업무 개념의 기준 문서와 어긋난다 |

- 용어사전은 팀 공용 문서다. 넣는 줄은 MR에서 같이 검토받는다.

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V2026110916xx__create_notice_house_like.sql`: D3 찜 테이블·제약·부분 UNIQUE 인덱스·COMMENT·GRANT. 머리 주석(티켓·쓰는 곳·머지 뒤 고치지 않음)과 `SET LOCAL` 두 줄. 버전은 만드는 시각으로 정한다.
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: `expectedPrivileges()`에 `notice_house_like`(backend만 CRUD) 한 줄과 티켓 주석.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/NoticeHouseLikeMigrationTest.java`: 같은 주택 두 번 찜 거부, 한 공고에 저장됨 두 개 거부, 다른 공고는 각각 저장 가능, 공백 키 거부, 회원 삭제 시 함께 삭제, 다른 회원은 같은 주택 찜 가능.
- `backend/src/main/resources/db/migration/README.md`: 「계정과 권한」에 `notice_house_like` 한 줄.
- `backend/docs/adr/0021-house-like-and-saved-house-storage.md`, `backend/docs/adr/README.md`: D1·D2·D3 결정과 버린 대안, 수용한 비용, 재검토 조건.
- `docs/용어사전.md`, `backend/docs/애그리거트구조.mmd`: D7(넣기로 하면).
- `docs/result/backend/S15P31A303-533-like-saved-storage.md`: 결과 문서.
- Jira -534·-535 본문: 결정(주택 키, 저장됨 = 찜의 저장 표시, D4·D5)을 「(11/09 -533 결정)」 절로 덧붙인다.

## 검증 — 단계 → 확인 방법

- 마이그레이션이 처음부터 끝까지 적용된다 → `cd backend && ./gradlew test`의 `FlywayMigrationTest`
- 권한 표가 맞다 → `DbRolePermissionTest`
- 찜·저장 제약이 동작한다 → `NoticeHouseLikeMigrationTest`
- 기존 검사가 깨지지 않는다 → Docker Desktop을 켜고 `cd backend && ./gradlew build`(CI의 checkstyle·assemble·test와 같음). `DependencyRulesTest`·`PackagePlacementRulesTest`도 이 안에서 돈다
- 애그리거트 구조 그림이 깨지지 않는다 → `애그리거트구조.mmd`를 Mermaid로 그려 본다(D7)
- 시연 공고의 키 모양을 확인한다 → 개발 DB에서 SH 행복주택 2026년 2차의 `recruitment_unit.natural_key`·`supply_allocation.house_type` 값을 읽는다(읽기만 한다). 단지마다 키가 겹치지 않는지, 주택형이 매물 단위(단지 × 공급유형)와 맞는지 본다

## 하지 않을 것

- 찜·저장됨 API와 비즈니스 규칙(-534·-535). 이 티켓은 저장 구조·마이그레이션·ADR까지다
- `current_status`·`ApplicationStatus`·B1·B2·B10 변경
- `notice_specific_response.selected_target_json` 사용
- FE-BE API 명세 변경(-534·-535에서 API와 함께 쓴다)
- 재추출 뒤 이름이 바뀐 단지를 비슷한 이름으로 다시 잇는 일(못 찾으면 숨기기만 한다)

## 열린 질문

- D1 ④·D2 ⓒ·D4·D5 (나)·D7 넣기 추천안으로 가도 되는지(지영님)
- DB 승인은 지난 마이그레이션(-447·-402)처럼 이가은님께 받는지. D5 (나)를 가은님께 같이 알린다
