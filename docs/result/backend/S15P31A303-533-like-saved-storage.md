# S15P31A303-533 — 찜·담아둠 저장 구조 설계

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-533
- 브랜치: `feat/S15P31A303-533-like-saved-storage` (develop 61eec0d에서 분기, 11/09 develop 857ea9b로 rebase)
- 계획서: [S15P31A303-533-like-saved-storage.md](../../plan/backend/S15P31A303-533-like-saved-storage.md)
- 한 줄 요약: 찜과 저장한 주택(화면 「저장됨」)을 새 표 `housing.notice_house_like` 하나에 두는 마이그레이션을 만들었다. 저장한 주택은 그 표의 `saved_at`이다. 주택은 모집단위 `natural_key` + 주택형으로 가리킨다. 결정은 ADR 0021에 남겼다.

## 2. 구조

| 파일 | 무엇 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611091422__create_notice_house_like.sql` | 새 표·제약·부분 유일 인덱스·COMMENT·GRANT |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/NoticeHouseLikeMigrationTest.java` | 제약 테스트 7개 |
| `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java` | `notice_house_like` 권한(backend만 CRUD) 한 줄 |
| `backend/src/main/resources/db/migration/README.md` | 「계정과 권한」에 한 줄 |
| `backend/docs/adr/0021-house-like-and-saved-house-storage.md`, `backend/docs/adr/README.md` | 결정·버린 대안·비용·재검토 조건 |
| `docs/용어사전.md` | 서비스 용어 「찜」「저장한 주택」 |
| `backend/docs/애그리거트구조.mmd` | 「공고별 찜 애그리거트(회원 × 공고)」 상자와 참조 두 개 |
| Jira -534·-535 본문 | 「(11/09 S15P31A303-533 결정)」 절 |

표 모양:

```text
housing.notice_house_like
  notice_house_like_id (PK) · member_id (FK member, CASCADE) · notice_id (FK notice)
  recruit_unit_natural_key · house_type · created_at · saved_at(NULL = 찜만)
  UNIQUE (member_id, notice_id, recruit_unit_natural_key, house_type)   같은 주택은 한 번만 찜
  UNIQUE INDEX (member_id, notice_id) WHERE saved_at IS NOT NULL        공고마다 저장한 주택 하나
```

Java 제품 코드는 없다. 찜·저장 API는 -534·-535에서 만든다.

## 3. 코드

### 결정(계획서 D1~D7, 11/09 지영 확인)

- D1 ④ 저장됨은 찜 표의 저장 표시 칼럼이다. 처음 추천은 ③(`notice_specific_response.selected_target_json`)이었다. 「저장됨도 결국 찜 중 하나」라는 지영님 지적으로 바꿨다. 표 하나라 주택 키를 한 번만 저장하고, 「공고마다 하나」를 DB가 막는다.
- D2 ⓒ 주택 키는 `natural_key` + 주택형이다. 개발 DB에서 추출 id가 재추출 때 다른 단지로 바뀐 실제 사례를 확인했다(4절).
- D3 표 하나, D4 신청 구분 저장 안 함, D5 저장됨 카드는 B2와 따로, D6 `housingapplication` 모듈, D7 용어사전·애그리거트 구조 반영.

### 계획과 달라진 것

- 칼럼 이름 `recruit_unit_key` → `recruit_unit_natural_key`. 모집단위 행 id(`recruit_unit_id`)가 아니라 `natural_key` 값이라는 것이 이름에서 보이게 했다. 계획서 D3도 같이 고쳤다.
- 용어사전 새 줄에는 출처 표기를 달지 않았다. 다른 서비스 자체 정의 줄(신청 기록 등)도 출처가 없다.
- ADR 번호 0017 → **0021**. 작업 중 develop에 ADR 0017(모듈 순서 위반 처리, -443)·0018·0019(푸시)·0020(프로필 이력, -578)이 차례로 먼저 머지됐다. 마이그레이션·Jira -534·-535·계획서의 번호도 함께 고쳤다.
- -578이 `V202611091420__create_member_profile_fact_history.sql`과 `DbRolePermissionTest`·마이그레이션 README 줄을 먼저 더했다. 이 티켓의 `V202611091422`가 더 늦은 버전이라 버전은 올리지 않았다. 겹친 줄은 rebase에서 양쪽을 모두 남겼다(ADR 목록만 손으로 풀었다).
- develop의 새 ADR 0017 규칙(다른 모듈이 구현하는 계약은 `*Port`)을 확인했다. 찜 코드는 `housingapplication` → `notice`(앞 순서) 방향이라 Port가 필요 없다. ADR 0021에 이 점과 같은 방식의 선례(-378 `SavedDocumentChecks`가 `natural_key`로 재분석된 공고의 같은 서류에 체크를 붙임)를 적었다.

### 마이그레이션

- 형식은 최근 파일(`V202611071330__create_notice_complex.sql`, `V202611051542__add_household_person_origin.sql`)을 따랐다. 머리 주석, `SET LOCAL` 두 줄, `nn_`·`pk_`·`fk_`·`uq_`·`ck_` + `<표>__<뜻>`, 표·칼럼·제약·인덱스마다 `COMMENT ON`.
- 회원 FK는 회원 프로필 표(-281)와 같이 `ON DELETE CASCADE NOT DEFERRABLE`이다. 공고 FK는 지우지 않는 공고를 가리키므로 CASCADE가 없다.
- 공고별 찜 목록 조회는 첫 UNIQUE의 앞 두 칸을 쓰므로 인덱스를 따로 두지 않았다.
- GRANT는 같은 파일에 쓴다(README 규칙). backend만 SELECT·INSERT·UPDATE·DELETE, AI 계정은 없다.

### 테스트

`NoticeHouseLikeMigrationTest`는 `MemberProfileMigrationTest`처럼 트랜잭션 없이 돌고, 회원·공고를 UUID 키로 새로 만든다. PostgreSQL은 한 트랜잭션 안에서 제약 위반이 나면 그 뒤 문장이 모두 실패한다. 그래서 위반을 확인하는 문장마다 따로 커밋되게 했다.

| 테스트 | 확인하는 것 |
| --- | --- |
| `sameHouseIsLikedOnlyOnce` | 같은 회원·공고·단지·주택형은 두 번 못 넣는다. 같은 단지의 다른 주택형은 된다 |
| `otherMemberCanLikeSameHouse` | 다른 회원은 같은 주택을 찜할 수 있다 |
| `onlyOneSavedHousePerNotice` | 한 공고에서 두 번째 저장은 거부된다 |
| `savedHouseMovesWhenPreviousIsCleared` | 앞 저장을 비우면 다른 찜을 저장할 수 있다(「다시 고르기」 순서) |
| `eachNoticeKeepsItsOwnSavedHouse` | 공고가 다르면 각각 저장할 수 있다 |
| `blankHouseKeysAreRejected` | 공백 단지 키·빈 주택형은 거부된다 |
| `likesAreDeletedWithMember` | 회원을 지우면 찜(저장 포함)이 함께 지워진다 |

### 가독성 검토

- 테스트의 반복 SQL은 `like`·`save`·`countLikes`·`countSaved`로 묶어, 시나리오(누가 어느 공고의 어느 주택을)를 인자로 읽을 수 있게 했다. 같은 타입 `long` 인자 두 개(`likerId`, `likedNoticeId`)는 순서가 바뀔 수 있다. 호출부가 모두 `memberId, noticeId` 순이라 이름으로 대조할 수 있지만, 타입으로 막지는 않는다.
- 단지 키는 `BANGHWA`·`GANGDONG` 상수로 두고, 개발 DB의 실제 모양(「이름|구」)을 그대로 썼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew checkstyleMain checkstyleTest assemble compileTestJava -q` | 성공. 새 테스트 컴파일과 Checkstyle(줄 길이 120 포함) 통과 |
| `cd backend && ./gradlew build` (develop 857ea9b로 rebase·ADR 0021로 고친 뒤, Docker 29.6.1) | `BUILD SUCCESSFUL in 3m 39s`. 테스트 1364개, 실패·오류·건너뜀 0. `NoticeHouseLikeMigrationTest` 7개, `DbRolePermissionTest` 5개(-578 표와 함께), `FlywayMigrationTest` 1개(-578 `V202611091420` 뒤에 이 티켓 `V202611091422` 적용), `DependencyRulesTest` 5개, `PackagePlacementRulesTest` 11개 모두 통과. 앞서 9c261c3(1349개)·1e8ee49(1352개)에서도 통과했다 |
| `git diff --check` | 공백 오류 없음 |
| 애그리거트 구조 그림의 연결선 순서 대조 | 연결선 0~23 중 새 줄은 21(애그리거트 안)·22·23(회원·공고 참조)이다. `linkStyle 16,17,18,19,20,22,23`이 참조 화살표만 파랗게 칠한다 |
| 개발 DB 읽기(`ssh oinkoink-dev`, `psql -U backend`, SELECT만) | 아래 |

개발 DB에서 시연 공고 N-SH428(2026년 2차 행복주택, 공고 버전 3)을 확인했다.

- 규칙 차수가 0~4 다섯 개다. 차수 2·3·4는 모두 11/08에 적재됐다. 재추출이 실제로 자주 일어난다.
- 최신 차수 4: 모집단위 31개, `natural_key` 31개로 겹치지 않는다. 형식은 「이름|구」다(예: `강동리엔파크 14단지|강동구`). 주택형은 `29`·`29S`·`36`·`39S`처럼 원문 그대로다. 공급 배정이 없는 단지 3개(서초선포레·정릉 하늘마루·금호파크힐스)는 찜할 주택형이 없다.
- 차수 3 → 4 사이 `natural_key`는 생기거나 사라진 것이 없다.
- 같은 추출 id가 차수마다 다른 단지를 가리켰다. 예: `RU-c8036b71-B08-4-01`은 차수 0에서 북한산두산위브, 1에서 DMC에코자이, 2에서 다시 북한산두산위브였다. 차수 0→1, 1→2에서 이런 id가 5개씩 있었다. 추출 id를 찜 키로 쓰면 찜이 조용히 다른 단지로 바뀌었을 것이다(D2 ⓑ를 버린 근거).

- 생략·실행 불가 항목과 이유: 애그리거트 구조 Mermaid 그림은 렌더링해 보지 못했다. 미리보기 창이 프로젝트 밖 HTML을 정적 화면으로만 열어 Mermaid 스크립트가 돌지 않았고, 외부 렌더링 서비스에는 보내지 않았다. 문법은 기존 줄과 같은 형식이고 연결선 번호만 위처럼 대조했다.
- 최신 기준 브랜치 반영 여부: 11/09 `git fetch` 뒤 develop 857ea9b로 rebase했다. 9c261c3 → 1e8ee49(-311) → 857ea9b(-578)로 develop이 움직일 때마다 다시 맞췄다. -578과 겹친 파일은 `backend/docs/adr/README.md`(손으로 풂), `DbRolePermissionTest`·마이그레이션 README(자동으로 양쪽 줄 유지)다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「마이그레이션 초안과 DB 담당 확인」 중 **DB 담당(이가은님) 확인**이 남았다. MR에서 받는다.
- 남은 작업·위험:
  - 테스트 실행(위).
  - 개발 DB의 `natural_key`에 추출 오류로 보이는 구가 있다. 예: `사가정센트럴 아이파크|은평구`(사가정은 중랑구), `우디안4단지 중랑구|은평구`. 재추출에서 구가 고쳐지면 그 단지의 찜은 숨겨진다(ADR 0021 「결과」). 시연 전에 재추출이 또 있으면 시연 계정의 찜을 다시 확인해야 한다. 추출 품질은 이 티켓 범위 밖이다.
  - 주택형에 `29`와 `29S`가 따로 있다. 매물 단위(단지 × 공급유형)와 주택형이 1:1인지는 -534에서 공고문과 대조한다.
  - 신청 기록으로 넘어갈 때 `actual_target_json`에 복사하는 곳(B10 확장 여부)은 -535에서 정한다. B10은 이가은님 코드다.
  - 저장한 주택의 찜을 풀면 저장도 풀린다. 확인 문구가 필요한지는 FE -560과 정한다.
- 전달 상태: 커밋 4개(feat 마이그레이션·권한 테스트, test 찜 제약, docs ADR·용어사전·애그리거트 구조, docs 계획서·결과 문서)로 커밋했다. develop 857ea9b 위로 다시 만든 뒤 push·MR은 다시 허락을 받는다. MR에는 DB 담당 승인이 필요하다(Git 컨벤션 「DB(스키마·마이그레이션) 변경은 담당자 승인 뒤 머지」).
