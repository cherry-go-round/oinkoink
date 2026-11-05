# S15P31A303-309 — 추가 질문 조회·답변 저장·재판정 입력 연결 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-309
- 브랜치: `feat/S15P31A303-309-question-answer-api`
  - 기준: `origin/develop` `f4460ef`에서 만들고, 그때 머지 전이던 -456(MR !229, `1cb6931`)을 `--no-ff`로 쌓았다(`3166029`). -456은 11/05 develop에 머지됐다(`00f38a5`). 커밋 뒤 `git rebase origin/develop`으로 -456 머지 커밋을 덜어 내고 develop 기준으로 맞춘다. push하지 않았다.
- 확정: 11/05 지영 「추천안대로 확정」(D1~D10 모두 추천안). `{판정 조건}`은 A3 조건 줄 이름(`sourceLabel`)을 쓰고, 없으면 고정 말 「이 공고의 조건」으로 대신한다.
- 크기: 큼. 새 API 2개(A22·A23), 기존 응답 3곳(A1·A3·A4 `linkAction`) 채우기, 프로필 저장 확장, 공고 전용 답 저장, 판정 요청 연결, 카탈로그 질문 정의 읽기.
- 완료 기준(티켓 본문, 11/05 기준):
  - [ ] 질문 ID·종류·칼럼 키·문구·이유·입력 형식·선택지·넘어가기 허용·대상·확인 방법을 카탈로그 기준으로 준다
  - [ ] 엔진 물을 칸에 나온 칸만 묻는다. 결격·계산·절차·검토 후보 칼럼은 묻지 않고, 카탈로그 질문이 없는 칸은 질문 없이 「정보 필요」로 둔다
  - [ ] 높은 순위부터 묻고 답한 값·UNKNOWN·NOT_APPLICABLE을 반복해 묻지 않는다. 답 뒤 높은 순위가 확정되면 낮은 순위 질문을 뺄 수 있게 다음 질문을 갱신한다
  - [ ] 공고 규칙 모호함·처리 실패·카탈로그에 없는 조건에는 질문을 만들지 않는다
  - [ ] 공통 답은 B1 프로필 표에, 공고 전용 답은 공고 버전·규칙 ID로 저장한다. 허용하지 않은 값은 거부한다. 응답 상태 4종을 구분하고 앞 답이 바뀌면 뒤 칸 상태를 다시 계산한다
  - [ ] 출처 키가 중복 없이 들어가고 값을 지우면 빠진다. 추가 정보·체크리스트 행이 없어도 저장된다
  - [ ] 질문별 저장으로 중간에 닫아도 답이 남고 `MemberInputVersionService`를 쓴다. 판정 기록을 덮어쓰지 않는다
  - [ ] 연속거주 시작일 답 전후 순위 변경, 모름 재질문 방지, 공통 답은 다른 공고에도·공고 전용 답은 그 공고 버전에만 쓰이는지 검증한다
  - [ ] (-402에서 넘어옴) 공고 전용 답은 그 공고 버전 판정 요청(상세·묶음)에만 실린다
  - [ ] (-465 합침) A1 경로에 직접 확인할 사항 건수, A3에 목록. 옛 기록은 0·빈 목록. 칸 모양은 FE -418 타입을 따른다 → D9
  - [ ] 정상·실패·권한·기획 분기 테스트 통과, 명세 갱신
- 관련: -454(질문 정의, 머지), -455(세대원 행·A24~A27, 머지), -456(Q22 저장 칸, 리뷰 대기), -402(판정 입력 출처, 머지), -392(공고별 답 요청 칸 `NoticeAnswers`, 머지), -414·-416(엔진 해당 없음·계산 칼럼), -201·-417(FE 추가 질문, 머지), -418(FE 직접 확인할 사항, 해야 할 일), -244(프로필 수정, 가은님).

## 왜 필요한가

엔진은 판정에 빠진 칸(물을 칸 `fields_to_ask`)을 낸다. 그런데 지금 BE에는 그 칸을 화면 질문으로 바꾸는 API도, 공고 화면에서 받은 답을 저장하는 API도 없다. 그래서 FE -201 시트는 목 데이터로만 돌고, A1·A3·A4의 `linkAction.questionIds`는 늘 빈 목록이며, 공고 전용 답(`NoticeAnswers`)은 늘 빈 값으로 엔진에 간다. 이 티켓이 「물을 칸 → 질문 → 답 저장 → 다음 판정 입력」 고리를 잇는다.

## 명세 재점검

읽은 것: 저장소 `docs/api/notice-analysis-api.md`(-456 브랜치 기준) 「추가 질문 호출 흐름」·「핵심 원칙」·A22·A23·「선행 질문」·「세대원 카드」·A24~A27 BE 구현·「`linkAction.questionIds` 채우기」·「주요 오류」·「구현 전 맞출 것」, 노션 「FE-BE API 명세서(11/02)」 Drive 사본, 카탈로그 1.2.0 `questions[]`(113개)·README 「추가 질문」, -454·-455·-456 결과 문서, FE `features/additionalQuestions`(-201 머지본).

- **저장소 사본이 Drive 사본보다 새것이다.** Drive 사본에는 -456의 묶음 질문(`parents-together`) 내용이 없다. 이 티켓은 저장소 사본을 기준으로 고치고, 노션 반영은 아래 「명세 고칠 곳」을 지영님이 옮긴다.
- **40번은 이미 풀렸다.** 카탈로그 1.2.0에 `residence_start_date`·`sido_residence_start_date`(공고 지역 `EQ_NOTICE_REGION`)·장애 칸(`registered_disabled_relations` 포함 `SELF`) 표시 조건이 있다(-454). 「구현 전 맞출 것」 표의 40번 줄을 지운다.
- **엔진은 모름 칸을 물을 칸으로 내지 않는다.** `fields_to_ask`는 빠진 칸만이고, 모름 칸은 조건의 `unknown_fields`(-414 D4)에 있다. 명세의 「UNKNOWN 칸은 `questionIds`로 부르면 나온다」와 linkAction 규칙 6은 이 `unknown_fields`에서 질문을 만든다.
- **자녀별 질문과 사람별 질문의 ID가 다르다.** 명세는 「사람별 질문은 `{코드}:{memberId}`」인데, 자녀별(Q19-1) 요청 예는 한 질문에 자녀 여럿(`subjects[]`)을 담는다. 대상이 `CHILD`인 질문은 코드 하나(`Q19-1`)에 자녀를 `subjects[]`로, Q22 따로 사는 가족은 `{코드}:{person_id}`로 한 분씩 낸다고 본문에 적는다.
- **A26이 지울 공고 전용 답은 없다.** 공고 전용 사람별 칸은 자녀 칸 `children[].is_enrolled_seoha_elementary` 하나뿐이고, A26은 세대원(MEMBER) 행만 지운다(-455 결과 문서의 「-309가 A26에 넣는다」를 이렇게 닫는다). 자녀 행이 온보딩 4단계로 지워지면 읽을 때 없는 사람의 답을 뺀다.
- **A23 응답에 칸을 더할 수 있다**(D1). FE -201은 「A23은 재판정하지 않는다」로 만들어졌으므로, 칸을 더해도 FE가 무시하면 지금처럼 동작해야 한다.
- 명세가 정하지 않은 것: `{판정 조건}` 자리에 넣을 말, 같은 질문에 칸이 둘(시·도+시·군·구)일 때의 `order`, 공고 전용 답의 저장 모양. 아래 「질문 만들기 규칙」과 D2에서 정한다.

## 정할 것 — 설계 선택

용어: **판정 기록**(`assessment_record`) = 판정 결과를 한 행으로 남긴 것. **재사용 키** = 「같은 입력이면 같은 결과」를 알아보는 지문(회원·입력 버전·공고 버전·엔진 버전·요청 본문의 해시). 키가 같으면 엔진을 다시 부르지 않고 기록을 쓴다.

### D1. 답 저장 뒤 재판정 시점 (「구현 전 맞출 것」 1·39번)

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| A. 초안 그대로: A23은 저장만 | 시트를 닫은 뒤 FE가 A1 → 404 → A2로 재판정 | FE -201이 이미 이렇게 동작한다. A23이 빠르다 | 시트 안에서 낮은 순위 질문이 빠지지 않는다(-270 D28·티켓 완료 기준 「낮은 순위 생략」과 어긋남) |
| **B. A23이 저장 뒤 판정하고 남은 질문을 알려 줌 (추천)** | 저장 → 같은 트랜잭션 밖에서 A2와 같은 판정(재사용 키로 기록 저장) → 응답에 `remainingQuestionIds`(새 판정의 질문 ID 전체, `order` 순) 추가 | D28대로 시트가 다음 질문 전에 낮은 순위를 뺄 수 있다. 판정 기록이 이미 생겨서 시트를 닫은 뒤 A1이 404 없이 바로 200이다(A2 왕복이 준다) | 답마다 엔진을 한 번 부른다(D28 목표 p95 0.5초 안). FE가 새 칸을 읽도록 고쳐야 효과가 난다(읽지 않아도 지금처럼 동작) |
| C. 저장만 하고 A22를 다시 부르면 판정 | A22가 기록이 없으면 판정 | A23은 가볍다 | A22 「판정을 새로 실행하지 않는다」를 깨고, FE도 저장마다 A22를 다시 불러야 한다 |

- 추천 이유: 티켓 완료 기준과 D28을 맞추면서 기존 FE 흐름을 깨지 않는 유일한 안이다. 판정이 실패(엔진 오류·공고 갱신 중)해도 답 저장은 성공으로 두고 `remainingQuestionIds: null`(「모름」)로 준다. FE는 null이면 지금처럼 받은 목록을 이어 묻는다.
- 판정은 저장 트랜잭션이 커밋된 뒤에 한다. 엔진 호출 중 DB 잠금을 잡지 않으려는 것이다.

### D2. 공고 전용 답 저장 모양 (14번)

이미 있는 표 `notice_specific_response`는 회원·공고당 한 행이고 답 칸 `answers_json`(JSON 객체)이 있다. 표 주석도 「공고 한정 질문의 답변을 하나의 현재 응답 묶음으로 저장한다」이다. A6(내 신청 구분)이 같은 행을 쓴다.

| 안 | 모양 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 기존 행의 `answers_json`에 담음 (추천)** | `{"noticeVersionId": 123, "items": [{"fieldKey", "personId", "ruleIds", "answerState", "value", "answeredAt"}]}` | 마이그레이션이 없다. DB 설계 의도와 같다. 공고 전용 칼럼은 10개뿐이고 회원·공고마다 많아야 몇 건이다. 저장은 A6처럼 upsert 한 번 | 칸별 SQL 조회·외래 키가 없다(자녀 행이 지워지면 읽을 때 거른다) |
| B. 새 표(답 한 건 = 한 행) | `member_id`·`notice_version_id`·`field_key`·`person_id`·`rule_ids`·상태·값 | 칸별 조회·`person_id` 외래 키 연쇄 삭제 | 새 표·마이그레이션·권한. 기존 `answers_json`이 영영 비게 돼 설계가 둘로 갈린다 |

- 버전: 정정으로 공고 버전이 바뀌면 이어 쓰지 않는다(명세 초안 「다시 묻는다」). 읽을 때 `noticeVersionId`가 현재 버전과 다르면 빈 답으로 보고, 다음 저장 때 새 버전으로 덮어쓴다.
- 규칙 ID: 저장 시점 판정 기록의 물을 칸·모름 칸에서 그 칼럼을 쓰는 `for_rule_ids`를 넣는다(FE는 보내지 않음). 엔진 요청에는 칼럼 키 하나로 싣는다(-392 댓글: 같은 칼럼을 여러 규칙이 써도 답은 하나).
- 행이 없을 때(A6 지정 전): `notice_version_id`·`answers_json`만 채워 만든다. A6 칸은 비운다. A6 저장은 지금처럼 `answers_json`을 건드리지 않는다.

### D3. 코드 위치 (모듈)

| 안 | 배치 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 질문 정의·프로필 쓰기는 member, A22·A23 조립은 judgment (추천)** | member: 질문 정의 `QuestionCatalog`(domain), 카탈로그 파일 읽기 확장, 공개 쓰기 `ProfileAnswerWriter`(application). judgment: `AdditionalQuestionService`·컨트롤러, 공고 전용 답 저장(`notice_specific_response`는 judgment가 이미 씀) | 의존 순서(member → judgment)를 지킨다. 판정 기록·물을 칸을 아는 곳(judgment)이 질문을 고르고, 프로필 저장 규칙은 주인(member)이 지킨다(-402 `MemberProfileQuery`와 같은 방식) | 공개 쓰기 API가 member에 하나 는다 |
| B. 새 모듈 `question` | 둘 다 참조하는 새 모듈 | 책임이 이름에 드러난다 | 의존 순서·ArchUnit 목록을 바꿔야 하고, 결국 judgment 기록과 member 저장을 다 불러야 해 얇은 중계층이 된다 |

### D4. REGION 값 (15번)

| 안 | A23 `value` | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 5자리 코드로 통일 (추천)** | `"41150"` | 온보딩(-331)이 이미 코드로 저장하고, 판정 요청은 -402가 코드 → 이름으로 바꾼다. 저장 형식이 하나다. `EQ_NOTICE_REGION` 비교도 코드끼리 한다 | FE -201 시트가 이름 대신 코드를 보내도록 고친다(FE 지역 자료에 코드가 있음) |
| B. 이름 문자열(초안) | `"경기도 의정부시"` | FE 그대로 | 같은 칼럼에 코드와 이름이 섞이거나 BE가 이름 → 코드를 바꿔야 한다. 이름 표기 흔들림(「경기 의정부시」) 위험 |

A22 `currentAnswers`도 코드로 준다. 명세 A23 「`value` 모양」 표를 고치고 은진님께 알린다.

### D5. 공고 전용 답의 입력 버전 (37번)

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 올리지 않는다 (추천)** | 공통 답만 「값이 바뀔 때 +1」 | 판정 요청 본문(`notice_answers`)이 바뀌어 재사용 키가 달라지므로 그 공고만 다시 판정된다(-392 댓글과 같은 방향). 다른 공고 기록은 그대로 재사용 | 「입력 버전 = 모든 입력 변경」이라는 말과 다르다(README에 예외로 적음) |
| B. 둘 다 올린다(초안) | 공고 전용도 +1 | 규칙이 하나 | 서하초 답 하나로 그 회원의 모든 공고 판정이 다시 돈다 |

### D6. 뒤 질문이 둘인 선행 (41번, Q12-1·Q15-8p·Q16-6)

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 응답 모양 그대로, 뒤 질문을 저장할 때 다음 형제를 준다 (추천)** | 선행 「네」 → `followUpQuestion` = 첫 뒤 질문. 그 뒤 질문을 저장하면 `followUpQuestion` = 아직 답 없는 다음 뒤 질문 | A23 모양이 그대로다. FE는 「`followUpQuestion`이 있으면 이어 간다」만 하면 된다 | 형제 순서를 BE가 정한다(카탈로그 `dependents` 순서) |
| B. `followUpQuestions[]` 배열로 바꿈 | 한 번에 둘 | 명시적 | 모양 변경. FE를 고쳐야 한다 |

D1 B안의 `remainingQuestionIds`와 겹치지 않는다. `followUpQuestion`은 「방금 답으로 열린 질문」이고 판정과 무관하게 준다.

### D7. 태아의 자녀별 질문 (42번)

**엔진이 물은 사람만 `subjects[]`에 넣는다(추천, 따로 고를 안 없음).** 자녀별 질문의 대상은 물을 칸 `MEMBER_FIELD`의 `member_id`로 정한다. 엔진이 태아 행의 칸을 묻지 않으면 태아는 나오지 않고, 물으면 나온다. BE가 따로 거르지 않는다. 어긋나는 공고가 보이면 엔진·추출에서 고친다.

### D8. 입력값 범위를 A22로 내릴지 (43번)

**이번에는 내리지 않는다(추천).** 카탈로그에 최솟값·최댓값이 없다. 서버는 형식(날짜·정수·코드·목록 항목)과 공통 범위(금액·인원·횟수 0 이상, 순위 1 이상, 과거여야 하는 날짜는 오늘 이전, 기간은 시작 ≤ 끝)만 검사하고 `VALIDATION_FAILED`로 막는다. 칸별 범위가 필요하면 카탈로그에 먼저 넣는다.

### D9. 직접 확인할 사항(-465 합침분)의 시기

FE -418(김예원)은 아직 「해야 할 일」이고 FE 코드에 타입·목 데이터가 없다. 티켓은 「칸 모양은 -418 타입에 맞춘다(BE가 정하지 않는다)」이다.

| 안 | 동작 | 장점 | 단점 |
| --- | --- | --- | --- |
| **A. 이 MR에서 빼고 -418 타입이 생기면 같은 티켓의 다음 MR로 (추천)** | 추가 질문 MR을 먼저 리뷰받는다 | 티켓 결정(모양은 FE가 정함)을 지킨다. 이번 MR이 이미 크다 | 티켓이 MR 두 개로 끝난다 |
| B. BE가 모양을 정해 지금 넣음 | `directCheckCount`·`directChecks[]` 등 | 한 번에 끝난다 | 티켓 결정과 어긋나고 -418이 오면 바꿔야 할 수 있다 |

### D10. 작업 나누기

이 티켓은 1~2일을 넘는다. **한 브랜치에서 커밋을 단계별로 나누고 MR은 D9를 뺀 하나로 낸다(추천).** 단계: ① 질문 정의 읽기 → ② A22 + `linkAction.questionIds` → ③ A23 저장(공통·선행·출처·입력 버전) → ④ 공고 전용 저장 + `NoticeAnswers` 연결 → ⑤ A23 재판정(D1) → ⑥ 명세·README. 따로 MR을 원하면 ①②와 ③~⑤로 나눌 수 있다(②만으로는 FE가 답을 저장할 수 없어 화면 확인은 ③ 뒤에 된다).

## 정해진 것 (티켓·명세 그대로 따름)

- 질문은 엔진 물을 칸 `FIELD`·`MEMBER_FIELD`만. `SELECTED`·`HISTORY`는 질문이 아니다.
- 카탈로그 질문이 없는 칸, 검토 후보 7개 칸은 질문을 만들지 않고 로그(칼럼 키만)를 남긴다. 화면은 「정보 필요」, `questionIds`가 다 빠지면 `{"type": "INPUT", "questionIds": []}`.
- 표시 조건(`shown_when`)으로 걸러진 칸은 질문만 빠지고 값은 저장하지 않는다(6번 초안 수용).
- 칼럼 없는 선행 `…p` 12개는 저장하지 않고 뒤 칸 상태만 남긴다(4번 초안 수용).
- 민감한 답의 값은 로그에 남기지 않는다. 질문 ID·칼럼 키만(18번).
- 이유 문구는 카탈로그 고정 문구에서 자리만 바꾼다(20번).
- 온보딩 후속 규칙(`OnboardingProfile.FOLLOW_UPS`)은 바꾸지 않는다(「하지 않을 것」).

## 질문 만들기 규칙 (A22·linkAction 공용)

`QuestionResolver`(judgment/application) 하나가 판정 기록 + 프로필 상태 + 질문 정의로 질문 인스턴스를 만든다. A22·A1·A3·A4가 같은 것을 써서 `questionId`가 어디서나 같다.

1. **기록 찾기**: A1과 같은 「현재 기준 판정 기록」을 찾는다(`AssessmentRecordReuse.findReusable`). 없으면 404 `ASSESSMENT_NOT_FOUND`, 온보딩 전·판정 미지원은 200에 빈 목록.
2. **칸 모으기**: 기록의 공고 단위 물을 칸(`fieldsToAsk`) 중 `FIELD`·`MEMBER_FIELD`. `questionIds`를 줬으면 기록의 조건 `unknown_fields`(모름 칸)도 후보에 넣는다.
3. **칸 → 질문**
   - `FIELD` 키가 질문의 `field_keys`에 있으면 본인 질문, `questionId` = 코드(`Q06-1`).
   - `FIELD` 키가 질문의 `together.field_keys`에 있으면 묶음 질문, `questionId` = `{코드}:{together.subject_id}`(`Q22-1:parents-together`).
   - `MEMBER_FIELD`(`{person_id}.{칸}`)는 그 사람이 자녀면 `children[].{칸}`, 세대원이면 `household_members[].{칸}`으로 질문을 찾는다. 대상이 `CHILD`인 질문은 `questionId` = 코드이고 자녀를 `subjects[]`에 모은다. 그 밖(Q22 따로 사는 가족)은 `{코드}:{person_id}`.
   - 한 질문에 칸이 여럿이면(시·도+시·군·구) 한 건으로 합치고 `order`·`purpose`는 가장 앞 칸의 값, `applyTrackIds`는 합집합.
4. **거르기**: 칼럼이 이미 `ANSWERED`·`NOT_APPLICABLE`이면 뺀다(기록이 현재 기준이라 보통 없음). `UNKNOWN`은 기본 목록에서 빼고 `questionIds`로 부르면 넣는다. `shown_when`이 거짓이면 뺀다(`EQ_NOTICE_REGION`은 회원 지역 코드와 공고 지역 코드를 비교).
5. **선행 바꾸기**: 뒤 질문(`gate_of`)의 선행이 칼럼 있는 질문이고 답이 없으면, 또는 `…p`이면(저장하지 않으므로 뒤 칸이 비어 있으면 늘), 뒤 질문 대신 선행을 낸다. 사람별이면 같은 사람의 선행 인스턴스(`Q22-3p:parents-together`). 겹치면 하나로.
6. **자리 바꾸기**: `{시·도}`·`{공고 시·군}`·`{공고 지역}` = 공고 지역 이름, `{부모}`·`{세대원}` = 세대원 카드 `label`(`HouseholdMemberService` 재사용), `{판정 조건}` = 그 칸을 부른 첫 규칙의 조건 이름(A3 조건 줄 `sourceLabel`과 같은 출처). 따로 사는 가족은 `separate_title`을 쓴다.
7. **나머지 칸**: `saveScope`·`allowUnknown`·`checkGuide`·`termHelp`·`inputType`·`fields[]`(선택지는 칼럼 `options`·`option_labels` + `special_answers`)는 카탈로그, `flow`는 `gate`·`gate_of`, `currentAnswers`는 프로필·공고 전용 답, `list`는 `LIST`(기간)·Q05-1(세대원 카드)만.

`linkAction.questionIds`: 조건의 `missingFields`(빠진 칸)·`unknownFields`(모름 칸)를 위 2~5로 바꿔 `order` 순으로 넣는다. A3 `checkGuide`는 첫 질문의 `checkGuide`.

## 답 저장 규칙 (A23)

1. **질문 풀기**: URL `questionId`를 코드·대상으로 나눈다. 없는 코드, 남의 세대원·없는 `person_id`, 묶음인데 그 묶음에 든 행이 없음 → 404 `QUESTION_NOT_FOUND`. `NOTICE_ONLY`인데 현재 기록의 물을 칸·모름 칸에 그 칼럼이 없음 → 409 `QUESTION_NOT_AVAILABLE`(규칙 ID를 채울 수 없음).
2. **검사**: `answers[]`의 `fieldKey`·`subjectId`가 그 질문의 칸·대상인지, 값이 입력 형식·칼럼 타입·선택지에 맞는지(D8), `UNKNOWN`은 `allowUnknown`일 때만, `NOT_APPLICABLE`은 그 칸에 해당 없음 선택지가 있을 때만, `NOT_ANSWERED`는 거부(400 `ANSWER_STATE_NOT_ALLOWED`). 칼럼 있는 선행이 「네」가 아닌데 뒤 질문을 저장 → 409 `GATE_NOT_ANSWERED`.
3. **저장(PROFILE)**: 본인 칼럼은 그 표(`member_profile_basic`·`_extra`·`_checklist`, 행 없으면 upsert), 묶음은 본인 표 묶음 칼럼, 자녀·세대원은 그 행 칸. 금액은 입력일(`_as_of`)도 오늘로.
4. **뒤 칸 다시 계산**: 선행(칼럼 있음·`…p`)의 답에 따라 같은 사람의 뒤 칸을 덮어쓴다. 「아니요」·`opens_on` 밖 → `NOT_APPLICABLE`(값 지움), 「모름」 → `UNKNOWN`, 「네」인데 뒤 칸이 `NOT_APPLICABLE`·`UNKNOWN`이었음 → `NOT_ANSWERED`(다시 묻기), 「네」를 다시 「네」 → 그대로. 칼럼의 `shown_when`이 이 답으로 거짓이 되는 칸도 `NOT_APPLICABLE`, 다시 참이 되면 `NOT_ANSWERED`(B1 인계서 4.5와 같은 규칙).
5. **출처 키**: 공고 화면에서 `ANSWERED`·`UNKNOWN`·`NOT_APPLICABLE`로 저장한 칼럼은 그 표(행)의 `notice_answered_keys`에 중복 없이 넣고, 뒤 칸 계산으로 `NOT_ANSWERED`가 된 칼럼은 뺀다.
6. **입력 버전**: PROFILE 저장에서 값·상태가 하나라도 바뀌면 +1 한 번(D5: 공고 전용은 올리지 않음).
7. **저장(NOTICE_ONLY)**: D2 모양으로 `answers_json`의 같은 `fieldKey`·`personId` 항목을 바꾼다.
8. **응답**: `savedQuestionId`, `followUpQuestion`(D6), `remainingQuestionIds`(D1).

## 할 일 — 파일 단위 (추천안 기준)

member

- `backend/src/main/java/.../member/domain/profile/question/`(새로): `QuestionDefinition`(코드·칼럼·묶음·대상·저장 범위·모름 허용·입력 형식·칸·선행·표시 조건·문구), `QuestionCatalog`(코드·칼럼 키로 찾기), `ShownWhen`(조건 계산: `EQ`·`GT`·`CONTAINS_ANY`·`all`·`EQ_NOTICE_REGION`), `GateFollowUps`(4번 뒤 칸 상태 계산, 순수 규칙).
- `.../member/infrastructure/catalog/ColumnCatalogFileReader.java`: `questions[]`와 칼럼 `options`·`option_labels`·`special_answers`·`shown_when`을 읽어 `QuestionCatalog`를 만든다. 질문이 가리키는 칼럼이 없으면 서버 시작을 멈춘다.
- `.../member/infrastructure/config/ProfileCatalogConfig.java`: `QuestionCatalog` 빈.
- `.../member/application/ProfileAnswerWriter.java`(새로): 다른 모듈용 공개 쓰기. 본인 칸·묶음 칸·자녀·세대원 칸 저장, 뒤 칸 계산, 출처 키, 입력 버전(`MemberInputVersionService`). 바뀌었는지를 돌려준다.
- `.../member/infrastructure/persistence/MemberProfileRepository.java`: 칸 몇 개만 바꾸는 저장(`saveAnswers`: upsert, 출처 키 넣고 빼기), 사람 행 칸 저장. 지금 `saveSection`(표 통째)은 그대로 둔다.
- `.../member/application/MemberProfileQuery.java`: 질문 거르기에 쓸 프로필 상태 조회(이미 `findCompletedProfile`이 있으면 재사용).

judgment

- `.../judgment/application/QuestionResolver.java`(새로): 「질문 만들기 규칙」.
- `.../judgment/application/AdditionalQuestionService.java`(새로): A22·A23 흐름. A23의 재판정은 `NoticeAssessmentService`의 A2 경로를 재사용(커밋 뒤 호출).
- `.../judgment/application/dto/request/AnswerSaveRequest.java`, `dto/response/AdditionalQuestionsResponse.java`·`AdditionalQuestion.java`·`AnswerSaveResponse.java`(새로): 명세 A22·A23 모양.
- `.../judgment/presentation/AdditionalQuestionController.java`(새로): `GET /api/me/notices/{noticeId}/additional-questions`, `PUT .../{questionId}/answer`. 오류 코드는 `JudgmentExceptionHandler`에 더한다.
- `.../judgment/infrastructure/persistence/NoticeAnswerRepository.java`(새로): `answers_json` 읽기·쓰기(D2). A6의 `MyTrackWriter`는 그대로.
- `.../judgment/infrastructure/client/JudgmentRequestFactory.java`: `createNoticeContext`가 공고 전용 답을 받아 `NoticeAnswers`로 바꾼다(상태별 칸, 자녀 답은 `members[]`, 키에서 `children[].` 뗌). 상세·묶음 둘 다.
- `.../judgment/application/NoticeAssessmentService.java`·`NoticeJudgmentService.java`: `NoticeAnswers.empty()` 대신 그 공고 현재 버전의 답을 읽어 넘긴다(묶음은 공고별).
- `.../judgment/application/AssessmentAssembler.java`·`ConditionAssembler.java`·`PointsAssembler.java`·`dto/response/LinkAction.java`: `questionIds`·A3 `checkGuide` 채우기.
- `.../judgment/README.md`: A22·A23, 공고 전용 답 저장·요청 연결, 입력 버전 예외(D5).

DB·문서

- DB 마이그레이션: 없음(D2 A안). `notice_specific_response` 주석에 `answers_json` 모양만 더할지는 구현 때 판단(주석만 바꾸는 마이그레이션은 만들지 않는 쪽).
- `docs/api/notice-analysis-api.md`: 변경 이력 「11/05 추가 질문 구현(-309)」, A22(자녀별 ID, 모름 칸 출처, `{판정 조건}`), A23(REGION 코드, `remainingQuestionIds`, 형제 뒤 질문, 범위 검사, 공고 전용 입력 버전), 「BE 구현(-309)」 절, 「구현 전 맞출 것」 1·15·39·40~43번 지움, -455 절의 「A26 공고 전용 답」 문장.
- `backend/src/main/java/com/oinkoink/domain/README.md`: member·judgment 행에 새 클래스.

테스트

- `QuestionCatalog`·`ShownWhen`·`GateFollowUps` 단위 테스트(카탈로그 파일 전체를 읽어 질문 113개가 모두 칼럼에 이어지는지 포함).
- `QuestionResolver` 단위 테스트: 본인·묶음·따로 사는 가족·자녀별 ID, 선행 바꾸기, 표시 조건 거르기, 카탈로그 없는 칸 빠짐, 모름 칸은 `questionIds`일 때만.
- `AdditionalQuestionIntegrationTest`(Testcontainers): A22 상태별(200·404·NOT_EVALUATED·NOT_SUPPORTED), A23 정상·400·404·409·401, 선행 「아니요」→ 뒤 칸 NOT_APPLICABLE, 「네」로 고침 → NOT_ANSWERED, 출처 키 넣고 빼기, 행 없을 때 upsert, 같은 답 두 번 → 입력 버전 그대로, 공고 전용 답이 그 공고 요청에만 실림·입력 버전 그대로, 버전이 바뀌면 빈 답.
- 티켓 시나리오: 판정 API 대역으로 `residence_start_date` 답 전후 순위·`remainingQuestionIds` 변화, 모름 재질문 방지, 공통 답이 다른 공고 판정 요청에도 실림.
- 기존 A1·A3·A4 테스트에 `questionIds` 기대값.

## 검증 — 단계 → 확인 방법

- 단위·통합 → `./gradlew test --tests "com.oinkoink.domain.member.*" --tests "com.oinkoink.domain.judgment.*"` 성공
- 전체 → `./gradlew build` 성공(checkstyle·ArchUnit·OpenAPI 경로 수 포함)
- 카탈로그 → 서버 시작 시 질문 113개 읽기 성공(통합 테스트 컨텍스트 기동으로 확인)
- 실제 엔진 → 로컬 compose로 ai 서버를 띄울 수 있으면 공고 1건에 A2 → A22 → A23 → A1을 불러 질문·저장·재판정을 본다. 띄우지 못하면 실행하지 못한 이유를 결과 문서에 적는다.
- 명세 → A22·A23 예시 JSON이 실제 응답 DTO와 같은지 직접 대조

## 하지 않을 것

- 직접 확인할 사항(-465 합침분) — D9 A안이면 다음 MR.
- 온보딩 후속 규칙(`OnboardingProfile.FOLLOW_UPS`)을 카탈로그 노출 조건으로 바꾸기. 온보딩 저장 동작을 바꾸는 일이라 이 티켓의 2절 질문과 따로 본다. 필요하면 후속 티켓.
- 2-4 검토 후보 7개 묻기·저장.
- 프로필 수정 화면에서 고친 값의 출처 구분(-244와 함께).
- FE 수정(REGION 코드, `remainingQuestionIds` 읽기) — 은진님께 알린다.
- 엔진·카탈로그 변경. 어긋남은 로그로 남기고 해당 티켓에 알린다.
- 입력값 칸별 범위(D8).

## 열린 질문

- D1~D10을 추천안대로 할지. 특히 D1(A23 안 재판정)과 D4(REGION 코드)는 FE -201 수정이 따르고, D9는 티켓을 MR 두 개로 나눈다.
- `{판정 조건}` 자리에 A3 조건 줄 이름(`sourceLabel`, 공고 원문 표현)을 넣는 것으로 충분한지. 원문 표현이 길거나 어색하면 「이 공고의 조건」 같은 고정 말로 대신하는 안도 있다.
