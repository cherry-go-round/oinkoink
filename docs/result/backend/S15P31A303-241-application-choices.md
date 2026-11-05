# S15P31A303-241 — 신청 기록 입력 정보 조회 API(B9)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-241 (11/04 본문을 명세 B9 기준으로 고침)
- 브랜치: `feat/S15P31A303-241-application-choices` (develop `b66f9df` 위로 rebase, MR 충돌 정리)
- 계획서: [S15P31A303-241-application-choices.md](../../plan/backend/S15P31A303-241-application-choices.md)
- 한 줄 요약: 07-3 ②에 쓸 `GET /api/me/notices/{noticeId}/housing-application-form`(B9)를 만들었다. 신청 구분·선정순위 선택지, 칸별 표시 방식·추천값, `statusFlow`(`STANDARD_NO_DOC_TARGET` 포함)를 내린다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `housingapplication/presentation/HousingApplicationFormApi`·`Controller`·`Examples` | B9 HTTP 계약·문서·실행 |
| `housingapplication/presentation/HousingApplicationExceptionHandler` | 없는 공고 → `404 NOTICE_NOT_FOUND` |
| `housingapplication/application/HousingApplicationFormService`·`Response` | B9 조립(선택지·`inputMode`·추천·`statusFlow`) |
| `housingapplication/domain` | 바꾼 것 없음. `statusFlow`는 -252가 만든 `ApplicationFlowRule.decide`(일정 한 건 `ScheduleEntry`)를 쓴다 |
| `notice/application/NoticeQuery.RankRule`·`notice/infrastructure/JdbcNoticeQuery.findRankRules` | 순위 규칙에 `conditionId`(`source_rule_id`)·`itemCode` 칸 추가 |
| `notice/application/NoticeDetailService.getNoticeCard`·`NoticeCardResponse` | 공고 카드(제목·기관·지역·공고일). 지역 요약은 -406이 만든 `NoticePageAssembler.summarizeRegions`를 쓴다(B8과 같은 계산) |
| `judgment/application/MyTrackService.findMyTrackId` | 내 신청 구분(A6) 읽기 |
| 테스트 | `HousingApplicationFormServiceTest`(샘플 DB)·`HousingApplicationFormRulesTest`(mock)·`HousingApplicationFormControllerTest`, `ApplicationFlowTest`에 `STANDARD_NO_DOC_TARGET` 선택지 단언 추가, `NoticeSelectionRulesTest`·`OpenApiDocumentationTest` 수정 |
| 문서 | `docs/api/notice-analysis-api.md`: -317이 옮긴 B9 절에 「BE 구현(-241)」을 붙이고, 「B2~B13 구현 전 맞출 것」의 `STANDARD_NO_DOC_TARGET` 줄과 변경 이력을 고쳤다. domain·notice·judgment README |

## 3. 코드

### 응답 조립 순서

`getHousingApplicationForm`은 공고 버전 → 공고 카드 → 공고 데이터(신청 구분·순위 규칙·일정) → `statusFlow` → 선정순위 선택지 → 추천 → 칸별 표시 방식 순서로 읽힌다. 공개한 규칙 차수가 없으면 공고 데이터를 읽지 않고 빈 목록으로 둔다. 그래서 칸 셋이 모두 `HIDDEN`이고, `statusFlow`는 「일정 없음 → `STANDARD`」 규칙을 따른다.

### 선정순위 선택지

- A5가 읽는 순위 규칙(`ASSIGN_RANK`)을 그대로 쓰고, `RankRule`에 칸 두 개만 더했다. 순위 규칙을 두 번 정의하지 않으려는 것이다.
- `itemCode`는 판정 엔진 `display._find_topic_code`와 같은 규칙이다: `topic_code` → `UNSUPPORTED|…`면 `OTHER_UNSUPPORTED` → `natural_key` 마지막 조각. 이렇게 해야 A3 `itemCode`와 같은 값이 나온다. 샘플은 `topic_code`가 없어 `natural_key`에서 나온다(예: `WELFARE_BASIC`, 2·3순위는 `INCOME_ASSET`).
- 순서는 신청 구분 순서 → 순위 오름차순(정렬이 안정적이라 같은 순위는 공고 기재 순서)이다.

### 추천

- 내 신청 구분이 지금 버전 신청 구분에 없으면(정정으로 없어짐) A6 추천을 버리고 판정 추천으로 넘어간다.
- 판정은 `NoticeAssessmentService.getAssessment`(A1)로만 읽는다. -375 홈 카드와 같은 방식이다. `JUDGED`이고 `CURRENT`일 때만 쓰고, `ASSESSMENT_NOT_FOUND`는 추천 없음으로 바꾼다. A2(판정 실행)는 부르지 않는다.

### `statusFlow`

- 처음에는 규칙을 `ApplicationFlow.decide`(일정 `ScheduleMark`)로 직접 만들었다. MR 뒤 -252가 같은 값과 같은 규칙(`ApplicationFlowRule.decide`)을 먼저 develop에 넣어 충돌이 났다.
- rebase 때 규칙을 두 벌 두지 않으려고 내 `decide`·`ScheduleMark`와 그 테스트 3건을 빼고, B9도 `ApplicationFlowRule`을 쓰게 했다. 공고 일정을 `ScheduleEntry`로 바꾸는 줄은 -252 `ApplicationCardParts`와 같다.
- 달라진 점: 「`DOC_SUBMIT`이 `WINNER_ANNOUNCE`보다 앞」은 -252 규칙대로 두 일정이 모두 확정 날짜(`FIXED`)면 시작 날짜로, 아니면 기재 순서로 본다. 내 규칙은 날짜가 같으면 기재 순서로 봤는데, -252 규칙은 「앞이 아님」으로 본다.
- 홈 카드 B1도 -252에서 같은 규칙으로 바뀌어 B1·B2·B3·B9의 `statusFlow`가 같다.

### 가독성 검토

- 응답 record는 명세 칸 이름을 그대로 쓰고, 칸 셋은 `Fields`·`Field`로 묶었다. `inputMode`·`suggestedBasis`는 문자열이 아니라 enum이라 값이 뒤바뀌지 않는다.
- 서비스 안의 `NoticeData`(신청 구분·순위 규칙·일정)와 `Suggestion`(유형·공급구분·근거)은 함께 만들어지고 함께 쓰이는 값만 묶은 private record다. 대신 타입이 두 개 늘었다.
- 남은 한계: `RankRule`은 위치 인자 5개이고, 그중 `String`이 4개다. 생성 위치는 `JdbcNoticeQuery` 한 곳과 테스트 두 곳뿐이라 묶지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava compileTestJava -q` (NullAway 포함) | 성공 |
| `./gradlew test --tests` housingapplication 전체·`NoticeSelection*`·`OpenApiDocumentationTest`·`MyTrackServiceTest` | 성공. 새 테스트 18건(규칙 6·샘플 DB 5·컨트롤러 3·`ApplicationFlow` 4)과 수정한 테스트 모두 통과 |
| `./gradlew clean build` (Docker Desktop 켬, rebase 전 `8f78795` 위) | 성공(2분 15초). checkstyle·NullAway·테스트 423건, 실패 0건 |
| `./gradlew clean build` (rebase 후 `ff4871c` 위, 충돌 정리 반영) | 성공(1분 48초). checkstyle·NullAway·테스트 437건, 실패 0건(-406 B8 테스트 포함) |
| `./gradlew clean build` (2차 rebase 후 `b66f9df` 위, `ApplicationFlowRule` 사용으로 바꿈) | 성공(2분 15초). checkstyle·NullAway·테스트 462건, 실패 0건(-252 B2·B3·`ApplicationFlowRuleTest` 포함) |

- 샘플 DB로 확인한 값: 제주 청년매입(호별형)은 신청자 유형·공급구분 `HIDDEN`, 선정순위 `SELECT`(5개), `STANDARD`. SH428(단지형)은 세 칸 모두 `SELECT`, 선택지는 순위 규칙이 있는 신청 구분 둘의 6개, `STANDARD`. A6을 청년 우선으로 지정하면 신청자 유형 `YOUTH`·공급구분 `PRIORITY`가 `PREFILLED`(`MY_TRACK`)다. 청년 전세임대(물색형)는 `HOUSING_SEARCH`다.
- 생략·실행 불가: FE 07-3 ②의 실 API 표시는 FE(-205)가 아직 연동하지 않아 확인하지 못했다. `STANDARD_NO_DOC_TARGET`은 샘플 공고에 없어 -252의 `ApplicationFlowRuleTest`(단위)로만 확인된다. 판정 추천(`ASSESSMENT`)도 개발용 프로필 판정 기록이 필요해 mock 테스트로만 확인했다.
- 최신 기준 브랜치 반영(1차): `origin/develop` `ff4871c`(-317 신청 기록 API 명세, -406 B8 공고 검색, -396)로 rebase했다. 충돌 5곳 정리: `NoticePageAssembler`는 -406 쪽(`summarizeRegions`)을 쓰고, `OpenApiDocumentationTest`는 경로 30개(B8·B9)로 맞췄다. 명세는 -317의 B9 절에 「BE 구현(-241)」만 붙였고, domain·notice README는 양쪽 줄을 합쳤다.
- 최신 기준 브랜치 반영(2차, MR 충돌): `origin/develop` `b66f9df`(-252 내 신청 B2·B3, -408)로 rebase했다. 충돌 5곳 정리:
  - `ApplicationFlow`: develop 쪽을 쓰고 내 `decide`·`ScheduleMark`를 뺐다. 서비스는 `ApplicationFlowRule`을 쓰게 고쳤고, `ApplicationFlowTest`의 규칙 테스트 3건을 뺐다(위 `statusFlow` 참고).
  - `OpenApiDocumentationTest`: 경로 32개(B2·B3·B8·B9)로 맞추고, B9도 「신청 기록」 태그 단언에 넣었다.
  - domain README: -252 줄에 B9를 붙였다.
  - 명세 변경 이력: 양쪽을 남겼다. 「B2~B13 구현 전 맞출 것」의 `STANDARD_NO_DOC_TARGET` 줄은 B1이 같은 규칙을 쓰게 되어 지웠다. B9 「BE 구현(-241)」의 `statusFlow` 줄은 `ApplicationFlowRule`로 고쳤다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 리뷰와 develop Merge(커밋·push·MR 전)
  - 07-3 ②가 실 API로 동작(FE -205 연동 때 확인)
- 남은 작업·위험:
  - 판정 입력이 개발용 프로필이라(-402) 실제 회원은 판정 추천이 나오지 않는다.
  - `housingapplication`의 계층 패키지에 -375 때부터 남은 `.gitkeep`이 있다. 이 티켓에서 지우지 않았다.
- 전달 상태: 커밋 2개(기능·문서) 완료, push·MR 전
