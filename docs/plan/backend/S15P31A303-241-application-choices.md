# S15P31A303-241 — 신청 기록 입력 정보 조회 API(B9)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-241 (S2-A, APP-01). 11/04 본문을 명세 B9 기준으로 고쳤다
- 브랜치: `feat/S15P31A303-241-application-choices` (develop `8f78795`, -375 머지 뒤로 맞춤)
- 완료 기준:
  - [ ] B9 API가 명세 응답 모양대로 동작한다(신청 구분·선정순위 선택지·칸별 표시 방식·추천값·`statusFlow`)
  - [ ] 단지형·호별형·물색형 공고와 추천·`statusFlow` 분기 테스트 작성·통과
  - [ ] 저장소 명세(B9)·모듈 README 갱신, 리뷰와 develop Merge
  - [ ] 07-3 ②가 실 API로 동작(FE -205 연동 때 확인)

### 명세 재점검

- 기준: 사용자가 11/04에 준 노션 「FE-BE API 명세서」 본문. 이전 계획서(옛 기획 「단지·주택형 조합」·`scheduleVariesBy`·`WAITLIST`)는 버렸다.
- B9에서 받을 칸은 **신청자 유형 → 공급구분 → 선정순위** 세 칸이다. 신청 대상(모집단위·주택형)과 일정 분기 표시는 1차 범위가 아니다.
- ③ 현재 상태 선택지는 서버가 주지 않는다. FE가 `statusFlow`로 고정 표에서 고른다.
- `statusFlow`는 `STANDARD`·`STANDARD_NO_DOC_TARGET`·`HOUSING_SEARCH`·`null`이고, 정하는 규칙은 명세 「Reference · 신청 관리 코드」에 있다.
- 저장소 명세(`docs/api/notice-analysis-api.md`)에는 B1~B13이 아직 없다(A22로 남아 있음). 이 티켓은 B9와 B9가 쓰는 `statusFlow` 규칙만 옮긴다.

## 왜 필요한가

07-3 ②에서 회원이 공고에 없는 신청 구분·순위를 고르지 못하게 하고, 아는 값(내 신청 구분·판정 결과)은 미리 채워 주기 위해서다. B10 등록(-310)과 B12 수정(-242)이 이 응답의 `optionId`·선택지를 그대로 쓴다.

## 설계

### API

`GET /api/me/notices/{noticeId}/housing-application-form` (로그인 필요). 응답은 명세 B9와 같다.

```text
notice                    공고 카드 {noticeId, title, agency, region, noticeDate}
statusFlow                STANDARD · STANDARD_NO_DOC_TARGET · HOUSING_SEARCH · null
tracks[]                  {trackId, applicantType, supplyClass}  (A1과 같은 순서·코드)
fields.{applicantType, supplyClass, priorityCategory}
                          {inputMode, suggested, suggestedBasis}
priorityCategoryOptions[] {optionId, trackId, rank, conditionId, itemCode, sourceLabel}
```

- 없는 공고는 `404 NOTICE_NOT_FOUND`다. 공고는 있는데 공개한 분석 결과가 없으면 `tracks`·`priorityCategoryOptions`가 빈 배열이고 칸 셋은 모두 `HIDDEN`이다.
- Python 판정을 부르지 않는다.

### 선정순위 선택지

- 신청 구분별 순위 규칙(`ASSIGN_RANK`)마다 한 줄이다. A5 `rankLevels`와 같은 규칙을 읽고, 순위 오름차순·같은 순위 안은 공고 기재 순서다.
- `conditionId` = 규칙 id(`source_rule_id`, A3 `conditionId`와 같은 값), `optionId` = `"{trackId}:{conditionId}"`다.
- `itemCode` = 규칙 `topic_code`다. 없으면 `natural_key`의 마지막 조각을 쓴다(A3와 같은 규칙, 예: `WELFARE_BASIC`).
- 신청 구분이 없는 공고 공통 순위 규칙은 A5처럼 뺀다.

### `inputMode`·추천값

| 칸 | `HIDDEN` 조건 | 추천(`suggested`) |
| --- | --- | --- |
| 신청자 유형 | 공고 신청 구분의 신청자 유형이 0~1개 | ① 내 신청 구분(A6)이 지금 버전에 있으면 그 유형(`MY_TRACK`) ② 현재 판정 기록(A1, `JUDGED`)에서 `MATCH`인 유형이 하나면 그 유형(`ASSESSMENT`) ③ 그 밖은 `null` |
| 공급구분 | 공고 신청 구분의 공급구분이 0~1개 | ①일 때만 그 신청 구분의 공급구분(`MY_TRACK`) |
| 선정순위 | 모든 신청 구분에서 선택지가 1개 이하 | 늘 `null` |

- `HIDDEN`이 아니면 추천이 있을 때 `PREFILLED`, 없을 때 `SELECT`다. `HIDDEN` 칸은 추천도 `null`이다(FE가 하나뿐인 값을 자동 선택).
- A1은 `NoticeAssessmentService.getAssessment`로 읽는다(-375 홈 카드와 같은 방식). `404 ASSESSMENT_NOT_FOUND`면 추천 없음이다. 판정 입력은 아직 개발용 프로필이라(-402) 실제 회원은 ③으로 나온다.

### `statusFlow` 규칙

명세 순서대로 정한다.

1. 공급 틀(`supplyFrame`) 미매핑 → `null`
2. `SEARCH` → `HOUSING_SEARCH`
3. 일정이 하나도 없음 → `STANDARD`
4. `DOC_TARGET_ANNOUNCE`가 있음 → `STANDARD`
5. `DOC_SUBMIT`이 `WINNER_ANNOUNCE`보다 앞 → `STANDARD`. 둘 다 시작 날짜가 있으면 날짜로, 없으면 공고 기재 순서로 비교한다
6. 그 밖 → `STANDARD_NO_DOC_TARGET`

- 일정은 신청 구분과 상관없이 공고 전체 일정을 본다.
- 규칙은 -375가 만든 `housingapplication/domain/ApplicationFlow`에 둔다. `STANDARD_NO_DOC_TARGET` 값(선택지 `UNKNOWN`·`SUBMITTED`·`SELECTED`·`RESERVE`·`CONTRACTED`)을 더하고, 정하는 메서드를 하나 둔다. domain 계층이 notice 모듈 DTO를 모르도록 공급 틀과 순서대로 정렬한 이벤트 코드만 받는다.
- 11/04 rebase 때 바꿈: -252가 같은 값과 같은 규칙(`ApplicationFlowRule.decide`, 일정 한 건은 `ScheduleEntry`)을 먼저 develop에 넣었다. 규칙을 두 번 두지 않도록 B9도 그 규칙을 쓰고, 이 티켓의 정하는 메서드와 테스트는 뺐다. 5번은 -252 규칙대로 두 일정이 모두 확정 날짜면 시작 날짜로, 아니면 기재 순서로 비교한다.
- 샘플 공고: 제주 청년매입(호별형)·SH428(단지형)은 `DOC_TARGET_ANNOUNCE`가 있어 `STANDARD`, 청년 전세임대(물색형)는 `HOUSING_SEARCH`다. `STANDARD_NO_DOC_TARGET`은 샘플에 없어 단위 테스트로 본다.

### 모듈 간 협력

| 필요한 값 | 가져오는 곳 |
| --- | --- |
| 공고 버전·공급 틀·일정·순위 규칙 | notice `NoticeQuery`(공개 계약). `RankRule`에 `conditionId`·`itemCode` 칸을 더한다 |
| 신청 구분 | notice `NoticeTrackQuery.findTracks` |
| 공고 카드(제목·기관·지역) | notice에 공개 메서드를 하나 더한다. A11 카드 계산(`NoticeListService.findCard`, 지역 요약)을 그대로 쓴다. B8도 나중에 같은 모양을 쓴다 |
| 내 신청 구분 | judgment `MyTrackService`에 읽기 메서드 `findMyTrackId`를 더한다. 지금은 infrastructure(`JudgmentTargetReader`)에만 있다 |
| 현재 판정 | judgment `NoticeAssessmentService.getAssessment` |

공고 카드를 가져오는 다른 방법도 있었다.

| 방법 | 장점 | 단점 |
| --- | --- | --- |
| notice 공개 메서드 재사용(추천) | 제목(「[정정공고]」 떼기)·지역 요약이 A11과 늘 같다 | notice 모듈에 메서드 하나·응답 record 하나가 생긴다 |
| housingapplication이 SQL로 직접 읽기 | notice를 안 건드린다 | 제목·지역 요약 규칙을 복사해야 해서 A11과 어긋날 수 있다. 다른 모듈 테이블을 직접 읽는다 |

## 할 일 — 파일 단위

- `housingapplication/domain/ApplicationFlow`: `STANDARD_NO_DOC_TARGET` 값, `statusFlow` 정하는 메서드(11/04 rebase 후 -252 `ApplicationFlowRule` 사용으로 바꿈)
- `housingapplication/application/HousingApplicationFormService`·`HousingApplicationFormResponse`: B9 조립(선택지·`inputMode`·추천·`statusFlow`)
- `housingapplication/presentation/HousingApplicationFormController`·`HousingApplicationFormApi`(OpenAPI)·`HousingApplicationFormExamples`·예외 처리(없는 공고 404)
- `notice/application/NoticeQuery`(`RankRule` 칸 추가)·`notice/infrastructure/JdbcNoticeQuery.findRankRules`(규칙 id·`topic_code`·`natural_key` 읽기)
- `notice/application`: 공고 카드 공개 메서드와 응답 record(지역 요약은 `NoticePageAssembler`의 계산을 재사용)
- `judgment/application/MyTrackService.findMyTrackId`
- 테스트
  - 샘플 DB(`sample-notices.sql`): 세 공고의 `tracks`·선정순위 선택지(`optionId`·`itemCode`)·칸별 `inputMode`·`statusFlow`, 내 신청 구분 지정 시 `MY_TRACK` 추천, 없는 공고 404
  - 단위(mock): 판정 `MATCH` 유형 하나·여럿·판정 기록 없음·판정 전, `statusFlow` 규칙 6단계(`STANDARD_NO_DOC_TARGET` 포함)
  - 컨트롤러: JSON 필드 이름·404 응답
  - 기존 테스트 수정: `RankRule` 생성자를 쓰는 A5 테스트, `ApplicationFlowTest`
- `docs/api/notice-analysis-api.md`: B9 절과 「BE 구현(-241)」, `statusFlow` 정하는 규칙, Endpoint 목록 한 줄, 변경 이력
- `backend/src/main/java/com/oinkoink/domain/README.md`: housingapplication 줄에 B9
- 결과 문서 `docs/result/backend/S15P31A303-241-application-choices.md`

## 검증 — 단계 → 확인 방법

- 구현 후 → `backend/`에서 `./gradlew clean build`(Docker Desktop 켬). 새 테스트와 기존 A5·홈 카드 테스트가 통과하는지 본다
- 응답 모양 → 컨트롤러 테스트로 명세 B9 예시와 필드 이름을 대조한다
- FE 07-3 ② 실 API 표시 → FE(-205)가 아직 연동하지 않았으면 못 한 이유를 결과 문서에 적는다

## 하지 않을 것

- 공고 검색(B8), 신청 기록 저장(B10·B11, -310), 입력 내용 수정(B12·B13)
- 신청 대상(모집단위·주택형) 칸, 일정 분기 표시(명세 1차 범위 밖)
- 저장소 명세의 B1~B8·B10~B13 옮기기
- 대기자 모집 흐름(추출에 판별 칸 없음), 예비입주자만 뽑는 공고에서 「당첨」 숨기기(명세 `검토 필요`)
- 홈 카드 B1(-375)의 `statusFlow` 계산 변경(열린 질문 1에서 정함)

## 열린 질문

없음. 11/04 결정: 홈 카드 B1(-375)의 `statusFlow` 계산은 건드리지 않고 B9만 새 규칙을 쓴다. B1이 아직 `STANDARD_NO_DOC_TARGET`을 내지 않는다는 점은 결과 문서에 적고 석호님께 알린다.

- 11/04 rebase 후: -252가 B1도 `ApplicationFlowRule`로 바꿔, B1과 B9의 `statusFlow`가 같아졌다. 석호님께 알릴 일이 없어졌다.
