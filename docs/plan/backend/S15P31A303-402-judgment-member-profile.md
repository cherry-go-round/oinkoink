# S15P31A303-402 — 판정 요청 입력을 개발용 프로필 파일에서 회원 저장 데이터로 전환

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-402
- 브랜치: `feat/S15P31A303-402-judgment-member-profile` (origin/develop `8218b2b`)
- 크기: 큼. judgment·member 두 모듈, 판정 요청 계약 DTO, 테스트 픽스처, 개발 서버 데이터를 바꾼다.
- 확정: 11/05 지영 「추천안대로 확정」(D1~D6 모두 A). D6 마이그레이션은 머지 전 가은님 승인을 받는다.
- 완료 기준(티켓 본문):
  - [ ] A1·A2·다건 판정이 `DevProfileStore`를 읽지 않고 회원 프로필 표(B1)로 판정 요청을 만든다
  - [ ] 온보딩을 마친 회원은 `NOT_EVALUATED`가 풀리고, 마치지 않은 회원은 판정 API를 부르지 않고 `NOT_EVALUATED`를 받는다
  - [ ] 응답 상태 4종(ANSWERED·UNKNOWN·NOT_APPLICABLE·NOT_ANSWERED)이 섞이지 않고 아래 표대로 판정 요청에 전달된다
  - [ ] 공고 전용 답은 그 공고 버전 요청(상세·다건 모두)에만 실린다 → **D4: 저장소가 없어 이 티켓에서 확인할 수 없다. -309로 옮기는 안**
  - [ ] 프로필·답·신청 기록이 바뀌어 입력 버전이 오르면 다음 A1은 이전 기록을 재사용하지 않고, A2가 새 입력으로 판정한다
  - [ ] 기존 판정 기록 재사용·이전 결과·A3·A4·A7 응답이 바뀌지 않는다(회귀 테스트)
  - [ ] 개발용 파일에 기대던 테스트·개발 서버 데이터가 DB 기반으로 옮겨진다
  - [ ] (공통) 정상·실패·권한 및 기획 분기 테스트 통과, API 문서·모듈 README 갱신, 코드 리뷰 및 병합
- 선행: S15P31A303-281(B1 표, develop `3278a1a`), S15P31A303-414(엔진 카탈로그 입력, develop `0a36091`, Jira 완료).
- 아직 안 된 관련 티켓: -416(계산 칼럼, 지영), -455(세대원 MEMBER 행, 지영), -309(추가 질문·공고 전용 답 저장, 지영), -392(다건 요청의 공고별 답 칸, 지영), -310·-186·-242(신청 기록, 가은님), -456(사람별 소득·자산 칸, 지영).

## 왜 필요한가

판정 요청의 사용자 입력은 아직 개발용 파일(`classpath:dev/profiles/<kakao_subject>.json`)에서 온다. 파일은 `minsu.json` 하나뿐이다.

- 개발 서버에서 판정을 받는 회원은 qx12 한 명이다. -405가 개발 DB에서만 qx12의 `kakao_subject`를 `minsu`로 바꿔 두었다(member 16).
- 온보딩을 마친 실제 회원(개발 서버 2명, `member_profile_basic` 2행)은 파일이 없어 계속 `NOT_EVALUATED`다.
- 파일 값은 옛 칸 이름이라 엔진의 옛 이름 요청 변환(-414 D2, `legacy_fields.py` `replace_legacy_request_fields`)에 기대고 있다.

지금 흐름:

1. `NoticeAssessmentService.prepare`(A1·A2): 토큰의 회원 → `kakao_subject` → 파일이 없으면 `NOT_EVALUATED`.
2. `createRequest`: 파일의 `person` → `ProfileSnapshot`(프로필 버전만 `member.input_version`), 파일의 `notices[버전]` → `NoticeContext`·`NoticeAnswers`. 내 신청 구분은 A6 값이 있으면 그것을 쓴다.
3. `JudgmentRequestFactory`가 둘을 합친다. 이 클래스는 저장소를 읽지 않는다(-270 D27).
4. `NoticeJudgmentService`: 목록·Home 다건(`findNoticeJudgmentSummaries`)은 회원 id → `kakao_subject` 문자열 → 파일 순서로 읽는다. 단건 `getNoticeJudgment(String userId, …)`는 -355가 컨트롤러를 지워 부르는 곳이 없다. 다만 판정 기록 재사용 회귀 테스트 20개(`NoticeJudgmentRecordTest`)가 이 경로를 쓴다.

## 이미 정해진 것 — 판정 요청 칸별 출처

티켓 본문과 -414(D3·D6)에서 정했다. 이 표대로 만든다.

| 판정 요청 칸 | 새 출처 |
| --- | --- |
| 「판정 전」 판단 | 회원이 없거나 `member.profile_completed_at`이 비었으면 판정 API를 부르지 않고 `NOT_EVALUATED` |
| `person.facts` | 프로필 표 3개(`member_profile_basic`·`_extra`·`_checklist`)에서 `_state = ANSWERED`인 칸. 키 = 칼럼 이름 = 카탈로그 키. `co_registered_counts`는 저장소가 이미 인원 4칸을 관계 코드 MAP으로 묶어 준다 |
| 지역 칸 | 이름이 `_sido`·`_sigungu`로 끝나는 칸의 5자리 코드는 `housing.region.full_name`으로 바꿔 보낸다(-414 D6). 예: `11000` → `서울특별시`, `11680` → `서울특별시 강남구`. 엔진·평가셋이 이 이름으로 비교한다. 표에 없는 값은 그대로 보낸다 |
| `person.unknown_fields` | `_state = UNKNOWN`인 칸 |
| `person.not_applicable_fields` | `_state = NOT_APPLICABLE`인 칸. 목록 칸의 빈 목록도 여기다 |
| (키 없음) | `NOT_ANSWERED`, 또는 추가 정보·체크리스트 표에 행이 없음 |
| `members[]` | `member_household_person` 행(CHILD·MEMBER). `member_id` = `person_id` 문자열, `relation` = CHILD 행은 `CHILD`, MEMBER 행은 `relation` 칼럼 값 그대로(카탈로그 코드, -414 D3). 행의 6칸(`birth_date`·`is_resident_together`·입양 등)은 위와 같은 규칙으로 facts·unknown·해당 없음에 나눈다. MEMBER 행은 -455 전까지 없다 |
| 배우자 | 행을 만들지 않는다. 본인 칸 `spouse_*`가 `person.facts`로 가고, `is_married_or_engaged`가 true면 엔진이 배우자(`member_id` `SPOUSE`)를 만든다 |
| `person.profile_version` | `member.input_version`(지금과 같음) |
| `person.history` | `member.history_awareness`: `NOT_SET`·`NONE`·`UNKNOWN`은 그대로, `HAS_HISTORY` → `HAS`. `records`는 빈 목록(종료된 신청 기록 -242 전). 개발 서버는 16명 모두 `NOT_SET` |
| 계산 칼럼(카탈로그 5-1 36개 등) | 보내지 않는다. 엔진이 계산한다(-416). 그 사이 영향은 D2 |
| `my_apply_track_id` | `notice_specific_response.apply_track_id`(A6), 지금과 같음 |
| 그 밖의 공고별 칸 | D4 |

같이 바꾸는 것:

- Java DTO에 -414 계약을 더한다: `Person`·`Member.notApplicableFields`, `Condition.unknownFields`(모름 때문에 확인 필요가 된 칸). 관계 코드는 Java가 문자열로 받아서 바꿀 것이 없다.
- A3·A4 조건 조립(`ConditionAssembler.findRelations`)은 요청의 세대원 id로 관계를 찾는다. 배우자는 요청 `members`에 없으므로 `SPOUSE` → `SPOUSE`를 더한다.
- 엔진의 옛 이름 요청 변환(`replace_legacy_request_fields`)을 지운다(-414 D2). 이 티켓 뒤에는 옛 이름 요청을 보내는 곳이 없다. 규칙 쪽 변환은 -415 재추출 뒤에 지운다. 판정 결과가 바뀔 수 있는 엔진 변경이라 `ENGINE_VERSION`과 BE `oinkoink.judgment.engine-version`을 `0.5.1`로 같이 올린다(카탈로그 README 4번).

## 정할 것 — 설계 선택

### D1. judgment가 프로필을 읽는 길 (-426 규칙 변경 반영)

-426(MR !201) 뒤 `backend/AGENTS.md`에서 「다른 모듈의 내부 Entity·Repository에 직접 의존하지 않는다」는 빠졌다. 지금 테스트(`DependencyRulesTest`)로 막는 것은 네 가지다. presentation을 다른 계층·모듈에서 참조하는 것, domain이 다른 계층을 참조하는 것, global이 업무 모듈을 참조하는 것, 모듈 순서를 거꾸로 참조하는 것이다. 모듈 순서는 `member`·`notice` → `judgment` → … 이라 judgment → member는 어느 안이든 허용된다.

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. member에 공개 조회를 하나 두기 (추천)** | `member/application/MemberProfileQuery`가 온보딩 완료 회원의 저장 프로필(표 3개 칸의 값·상태, 자녀·세대원 행, 입력 버전, 이력 인지)을 member 모델(`ProfileAnswer` 등)로 돌려준다. judgment는 이것만 불러 판정 요청 모양으로 바꾼다 | 표가 3개로 나뉜 것, 자녀 행, 인원 4칸 같은 저장 방식은 member 안에만 남는다. judgment가 이미 `notice`를 `NoticeTrackQuery`(notice application)로 읽는 방식과 같다 | 클래스가 하나 는다 |
| B. judgment가 `MemberProfileRepository`를 바로 쓰기 | judgment가 member의 저장소를 직접 불러 표마다 읽는다. `ProfileQueryService`는 화면(U3)용 응답이라 판정에는 맞지 않는다 | 코드가 가장 적다 | judgment가 member의 표 나눔·행 구조를 알게 된다. 저장 방식이 바뀌면 judgment도 고쳐야 한다 |
| C. judgment가 SQL로 직접 읽기 | `JudgmentTargetReader`처럼 판정 쪽 SQL로 표를 읽는다 | member 코드를 건드리지 않는다 | 카탈로그 키 → 칼럼 읽기(값·상태·인원 4칸)를 한 번 더 만든다. ADR 0009가 막으려던 이중 목록이다 |

용어: 여기서 「공개 조회」는 다른 모듈이 부르라고 application 계층에 둔 읽기 전용 서비스다. 저장소(Repository)는 DB를 읽고 쓰는 infrastructure 클래스다. 저장소를 바로 부르면 그 모듈의 DB 구조에 묶인다.

추천 이유: 판정 요청 모양(`ProfileSnapshot`)은 judgment에, 프로필 저장 규칙은 member에 둔다(-426 후속 메모: member는 judgment를 몰라야 한다). 돌려주는 값은 member의 도메인 값(`ProfileAnswer`·`AnswerState`)이고 엔티티가 아니다. 그래서 ADR 0009의 재검토 조건(「다른 모듈이 프로필을 엔티티로 다뤄야 할 때」)에 걸리지 않는다.

### D2. 계산 칼럼을 엔진이 아직 계산하지 않는 동안 (-416 전)

계산 칼럼(카탈로그 5-1 36개)은 저장하지 않고 엔진이 재료 칸으로 계산한다(-416, 해야 할 일). 지금 엔진은 아직 계산하지 않는다. 평가셋 6개 상품은 모두 `is_basic_livelihood_recipient`·`is_near_poor`·`is_single_parent_support_target`(일부는 `is_single_parent`)을 사실값으로 넣고 판정한다. 실제 요청에는 이 칸이 없으므로, 그 칸을 읽는 조건은 「입력 필요」(물을 칸 = 계산 칼럼 이름)가 된다. 빠진 칸은 충족으로 보지 않아서 잘못된 「지원 가능」은 생기지 않는다.

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 저장 칸만 보내고 -416을 바로 다음에 (추천)** | 티켓·B1 결정대로 저장 칸만 보낸다. 머지 순서는 -402 → -416 | 임시 코드가 없다. 온보딩 회원의 `NOT_EVALUATED`가 바로 풀린다 | -416 전까지 수급자·차상위·한부모 조건은 입력 필요다. qx12의 판정도 지금보다 「정보 필요」가 는다. 평가셋은 계산 칸을 직접 넣으므로 실제 요청과 차이가 난다 |
| B. -402 머지를 -416 뒤로 | 구현은 지금 하고 머지만 기다린다(Blocks 링크) | 처음 열릴 때부터 결과가 깔끔하다 | 그동안 온보딩 회원은 계속 `NOT_EVALUATED`다 |
| C. BE가 몇 개를 임시로 계산 | 예: `welfare_qualifications`에서 수급자·차상위 여부를 Java로 만들어 보낸다 | 지금 결과가 가장 좋다 | 계산 규칙이 Java·Python 두 벌이 된다. -416 때 지워야 하고, 둘이 다르면 판정이 틀린다 |

### D3. 개발용 파일에 기대던 데이터 옮기기 (해야 할 일 6)

| 무엇 | 지금 | 옮길 곳 |
| --- | --- | --- |
| 테스트 | `minsu.json`을 classpath로 읽음(`NoticeAssessmentServiceTest`·`NoticeJudgmentServiceTest`·`NoticeJudgmentRecordTest`·`AssessmentConditionServiceTest` 등). 픽스처 SQL이 `kakao_subject = 'minsu'` 회원을 만듦 | 테스트 픽스처 SQL에 B1 행을 넣는다(민수 값을 카탈로그 키로, B1 인계서 6절 + 지금 파일 값). 고를 것 없음 |
| 개발 서버 qx12 | -405 임시 조치(개발 DB만 `kakao_subject = 'minsu'`, 온보딩 완료 시각). B1 행은 없음 | 아래 표 |

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 개발 서버 DB에만 SQL로 넣기 (추천)** | -405처럼 개발 DB에서 qx12(member 16)의 B1 행을 넣고, SQL·되돌리기 방법을 결과 문서에 남긴다. -402 배포 직후에 넣는다 | 운영 DB에 영향이 없다. -405와 같은 방식이다 | 저장소 파일이 아니라 기록이 결과 문서뿐이다. 서버 DB를 다시 만들면 다시 넣어야 한다 |
| B. Flyway 마이그레이션으로 넣기 | QA 계정을 넣은 -399처럼 마이그레이션 파일로 qx12 프로필을 넣는다 | 모든 환경에서 같다 | 운영 DB에도 테스트 프로필이 들어간다. 머지한 뒤에는 고칠 수 없다 |
| C. 넣지 않기 | QA가 앱에서 qx12 프로필을 다시 입력한다 | 데이터 작업이 없다 | qx12은 이미 온보딩 완료라 온보딩 화면이 뜨지 않는다. 그 전까지 qx12 판정은 모든 칸이 입력 필요다 |

부모 소득·자산·생존 같은 사람별 값은 넣을 칸이 없어(-456) 옮기지 않는다. 그래서 qx12 결과는 지금(파일)과 달라진다. `kakao_subject = 'minsu'`는 판정이 더는 쓰지 않으므로 그대로 둔다.

### D4. 공고별 값 (해야 할 일 3·4, 완료 기준 4)

티켓은 「저장소가 생긴 범위에서 연결하고, 없는 칸은 빈 값으로 보낸다」고 했다. 지금 저장소 상태:

| 판정 요청 칸 | 저장 위치 | 지금 | 이 티켓 |
| --- | --- | --- | --- |
| `my_apply_track_id` | `notice_specific_response.apply_track_id` | A6가 씀 | 그대로 싣는다 |
| 공고 `facts`·`unknown_fields`(공고 전용 답) | `notice_specific_response.answers_json` | 쓰는 API가 없다(개발 서버 0행). 모양(규칙 ID별 답 → 사실 칸)은 -309에서 정한다. 다건 요청에는 칸 자체가 없다(-392) | 빈 값 |
| `application_status`·`submitted_doc_stages` | `housing_application_record` | 쓰기 API가 없다(-310·-186, 개발 서버 0행) | 빈 값(`null`·`[]`) |
| `selected`·`points_selected` | `notice_specific_response.selected_target_json`·`selected_score_rule_ids_json` | 쓰는 곳 없음. 7번 후보 「rank = B9 선정순위」는 B9가 조회 API라 저장값이 없다 | 빈 값 |
| `self_check_answers` | 없음 | 자가 확인 폐지(-392) | 빈 값 |

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 빈 값으로 보내고 완료 기준 4를 -309로 옮기기 (추천)** | 위 표대로 보낸다. 공고 전용 답을 싣는 일과 그 테스트는 답을 저장하는 -309에서 한다(다건 칸은 -392). -402·-309 Jira 본문에 적는다 | 추측해서 만드는 코드가 없다 | -402 완료 기준 하나를 다른 티켓으로 옮겨야 한다 |
| B. `answers_json` 읽기를 미리 만들기 | 모양을 가정해 읽는 코드와 테스트를 넣는다 | 완료 기준을 이 티켓에서 닫을 수 있다 | -309가 모양을 다르게 정하면 다시 고친다 |

신청 기록 연결(신청 상태·제출 단계)도 쓰기 API가 생기는 -186·-310 뒤에 붙인다. judgment는 `housingapplication`보다 앞 순서 모듈이라, 그때는 judgment가 인터페이스를 두고 `housingapplication`이 구현해야 한다(AGENTS 「의존과 계약」).

### D5. 부르는 곳 없는 옛 단건 판정 경로 (해야 할 일 3 「kakao_subject 진입점 정리」)

다건 판정의 `findNoticeJudgmentSummaries(String userId, …)`는 회원 id 하나로 합친다(고를 것 없음). 단건 `getNoticeJudgment(String userId, …)`는 아래에서 고른다.

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 회원 id로 바꿔 남기기 (추천)** | 인자를 `long memberId`로, 출처를 새 프로필로 바꾼다 | 재사용 회귀 테스트 20개를 그대로 완료 기준 6 검증에 쓴다. 바뀌는 양이 적다 | 부르는 화면이 없는 코드(`TrackJudgmentAssembler`·`AskFieldLabeler` 포함)가 남는다 |
| B. 지우기 | 단건 경로와 그 경로만 쓰는 클래스를 지우고, 재사용 테스트를 A1·A2 테스트로 옮긴다 | 코드가 깔끔해진다 | 이 티켓이 커지고, 회귀 테스트를 옮기다 빠뜨릴 수 있다 |

A안이면 Jira 25번(`AskFieldLabeler` 칸 이름을 카탈로그 이름으로)은 이번에 하지 않는다. 이 이름표는 옛 단건 경로에서만 쓰고, A1·A2·A3 응답에는 나가지 않는다(A3 빠진 칸은 `field`·`relation` 코드로 내려가고 FE가 이름을 붙인다). Jira에 그 이유를 적는다.

### D6. `member.profile_json` 제거 (해야 할 일 7)

읽는 코드는 Java·Python 모두 없다(마이그레이션 파일에만 있음). ADR 0009는 「제거는 -402와 순서를 맞춰 새 마이그레이션으로」라고 했다. 누가 할지는 -281 담당 가은님과 정하기로 했다.

| 안 | 하는 일 |
| --- | --- |
| **A. 이 티켓 MR에 새 마이그레이션으로 넣기 (추천, 가은님 동의 조건)** | 트리거 함수를 `profile_json` 없이 바꾸고 CHECK 4개(`ck_member__profile_object` 등, 처음에 5개로 잘못 셈)와 칼럼을 지운다. 커밋을 따로 나눈다. DB 변경이라 머지 전 가은님 승인을 받는다 |
| B. 가은님께 넘기기 | -281 후속으로 가은님이 한다. 이 티켓은 「읽지 않음」만 확인한다 |

## 명세 재점검 (FE-BE API 명세서)

- Drive 사본은 11/04 12:43(UTC 03:43)에서 멈춰 있어 노션 공개 페이지로 확인했다(11/05).
- `NOT_EVALUATED` = 「프로필이 없어 판정 전」. 저장소 사본 `docs/api/notice-analysis-api.md`도 「NOT_EVALUATED 해제는 -402에서 온보딩 완료 시각을 본다」고 적었다. 이 계획의 「온보딩 미완료 = 프로필 없음」과 같다.
- A1·A2·A11·A13·A20 응답 JSON은 바뀌지 않는다. 바뀌는 것은 판정 요청(BE → 판정 API)뿐이다.

## 할 일 — 파일 단위 (D1~D6 추천안 기준)

member

- `member/application/MemberProfileQuery.java`(새로): `findCompletedProfile(long memberId)`. 온보딩을 마친 회원만 결과가 있다. 표 3개 칸의 `ProfileAnswer`(카탈로그 순서), 자녀·세대원 행, 입력 버전, `history_awareness`를 하나의 읽기 전용 트랜잭션으로 읽는다. 결과 레코드도 같은 패키지에 둔다.
- `member/infrastructure/persistence/MemberProfileRepository.java`: 자녀·세대원 행 전부(관계·6칸 값·상태)를 읽는 메서드와, 회원 행의 완료 시각·입력 버전·이력 인지를 함께 읽는 메서드를 더한다. 기존 `findChildren`(U3)은 그대로 둔다.

judgment

- `judgment/infrastructure/profile/DevProfileStore.java`, `src/main/resources/dev/profiles/minsu.json`: 지운다.
- `judgment/infrastructure/profile/MemberProfileSnapshotReader.java`(새로): `MemberProfileQuery` 결과를 `ProfileSnapshot`으로 바꾼다. 상태별 나누기, 지역 코드 → 이름(`housing.region` 한 번 조회), 자녀·세대원 행 → `Member`, 이력 인지 → `History`.
- `judgment/infrastructure/client/ProfileSnapshot.java`·`JudgmentRequestFactory.java`: `notApplicableFields`를 더한다. 이 공고에서 답한 칸은 해당 없음에서도 뺀다(모름과 같은 규칙).
- `judgment/infrastructure/client/dto/Person.java`·`Member.java`·`Condition.java`: 위 「같이 바꾸는 것」의 계약 칸.
- `judgment/application/NoticeAssessmentService.java`·`NoticeJudgmentService.java`·`AssessmentRecordReuse.java`: 파일 대신 새 리더를 쓴다. 공고별 값은 D4 표대로. `kakao_subject` 경로를 지우고 회원 id 하나로 합친다(D5).
- `judgment/infrastructure/persistence/JudgmentTargetReader.java`: `findMember(String)`을 지우고 `findMemberById`에서 `kakao_subject`를 뺀다.
- `judgment/application/ConditionAssembler.java`: `findRelations`에 `SPOUSE`.
- `src/main/resources/application.yml`: `engine-version` 기본값 `0.5.1`.

ai

- `ai/src/oinkoink_ai/judgment/legacy_fields.py`·`engine.py`: 요청 변환과 그 테스트(`tests/judgment/test_legacy_fields.py` 요청 절)를 지우고 `ENGINE_VERSION = "0.5.1"`.

테스트·데이터

- `src/test/resources/judgment/*.sql`: 테스트 회원에 온보딩 완료 시각과 B1 행(민수 카탈로그 값)을 넣는다.
- judgment 테스트(`NoticeAssessmentServiceTest`·`NoticeJudgmentServiceTest`·`NoticeJudgmentRecordTest`·`AssessmentConditionServiceTest` 등): 파일 대신 픽스처를 쓴다.
- 새 테스트: `MemberProfileQuery`(완료·미완료·행 없음), 스냅샷 리더(상태 4종 나누기, 목록 칸 해당 없음, 인원 MAP, 지역 이름, 자녀 행, `history`), 서비스(온보딩 미완료 → 판정 API 없이 `NOT_EVALUATED`, 프로필을 고쳐 입력 버전이 오르면 A1 404 → A2 새 판정), `ConditionAssembler`의 `SPOUSE`.
- D6 A안이면 `src/main/resources/db/migration/V2026110x____drop_member_profile_json.sql`과 마이그레이션 테스트.

문서

- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: 「요청 스냅샷」·A1·A2 절의 프로필 출처.
- `backend/src/main/java/com/oinkoink/domain/README.md`: member 줄에 `MemberProfileQuery`, judgment 줄의 `DevProfileStore` 정리(member 모듈 README는 따로 없다).
- `docs/api/notice-analysis-api.md`: BE 구현 기록(`NOT_EVALUATED` = 온보딩 미완료).
- `ai/eval/README.md`: 개발 서버 판정 닫기 기록(11/05, 이미 적음).
- Jira -402·-309: D4 완료 기준 이동, 25번을 하지 않은 이유.

## 검증 — 단계 → 확인 방법

- BE → `backend/`에서 `./gradlew build`(checkstyle·assemble·test, `DependencyRulesTest` 포함). 동결 목록(`config/archunit/`)에 새 줄이 생기지 않는다.
- AI → `ai/`에서 pytest 전체. 판정 정답(182)·판정 API 픽스처가 그대로 통과한다(이미 카탈로그 이름).
- 상태 4종 → 리더 단위 테스트에서 칸 하나씩 ANSWERED·UNKNOWN·NOT_APPLICABLE·NOT_ANSWERED가 facts·unknown·해당 없음·키 없음으로 나뉘는지 본다.
- 회귀(완료 기준 6) → 기존 `NoticeJudgmentRecordTest`·A3·A4·A7 테스트가 픽스처만 바꾸고 기대값은 그대로 통과한다.
- 개발 서버(배포 뒤, D3 A안) → qx12과 온보딩 완료 회원 1명으로 A2를 불러 `JUDGED`가 나오는지, 온보딩 미완료 계정(qx15)이 `NOT_EVALUATED`인지 본다. 이 확인은 배포 뒤라 MR 전에는 할 수 없다.

## 하지 않을 것

- 계산 칼럼 계산과 재료 칸 물을 칸(-416), 세대원 MEMBER 행 만들기(-455), 사람별 소득·자산 칸(-456)
- 공고 전용 답 저장·추가 질문(-309), 다건 요청의 공고별 답 칸(-392), 신청 기록 연결(-310·-186·-242)
- 규칙 쪽 옛 이름 변환 삭제(-415 재추출 뒤)
- `AskFieldLabeler` 이름표(D5 A안일 때)
- 개발 서버 청년매입·일반매입 판정 다시 열기(-415 재추출 뒤 재평가)

## 열린 질문

- D1~D6 선택. 추천은 모두 A.
- D6 A안이면 가은님께 「`profile_json` 제거를 -402 MR에 넣어도 되는지」를 누가 물을지.
