# S15P31A303-638 — 서류 목록을 판정 대신 공고 서류 묶음으로 나누기

## 티켓·완료 기준

- 티켓: [S15P31A303-638](https://ssafy.atlassian.net/browse/S15P31A303-638)
- 브랜치: `feat/S15P31A303-638-document-requirement-group`
- 완료 기준:
  - [ ] B20: `COMMON`·`ELIGIBILITY`·`POST_SELECTION`은 필수, `EXTRA`는 「해당하면 내는 서류」로 내린다. 해당자 서류에는 원문 조건 글(`reason_text`)을 함께 내린다. 판정 기록은 읽지 않는다.
  - [ ] B20: 세대원별 서류는 「세대원 수만큼」 한 항목이다.
  - [ ] B22·화면 진행률: 필수 서류는 늘 세고, 해당자 서류는 체크한 것만 더한다.
  - [ ] FE 서류 체크 화면: 필수 서류(출처별 묶음)와 「해당하면 내는 서류」 칸을 나눠 보여 준다.
  - [ ] API 명세 B20·B22를 고치고, BE·FE 테스트를 통과한다.
  - [ ] (11/10 범위 추가) B20·B21 서류 근거(`evidenceClauseIds`)를 `evidence_link`에서 읽는다. 추출이 근거를 `payload_json`에 두지 않아 모든 공고에서 비어 있었다(-187부터의 버그). 사용자 결정으로 이 MR에 넣는다.

## 왜 필요한가

B20은 「회원·공고 현재 버전·규칙 차수의 가장 최근 판정 기록」에서 서류마다 필요·확인 필요·불필요를 읽는다. 그래서 세 가지 문제가 있다.

- 판정 기록이 없는 신청 기록(공고 상세를 열지 않고 등록)은 서류가 전부 「확인 필요」다. 평택송화는 49건이 모두 확인 필요로 나오고 진행률이 0/49다.
- 신청한 날이 아니라 공고 상세를 마지막으로 연 날의 판정을 쓴다. 내 정보를 고친 뒤 상세를 열기만 해도 신청 기록의 서류가 바뀐다.
- 내 정보가 틀리면 필요한 서류가 「불필요」로 빠진다. 내 정보를 고쳐도 상세를 다시 열기 전까지 반영되지 않는다.

추출은 서류마다 묶음(`payload_json.requirement_group`: `COMMON`·`ELIGIBILITY`·`EXTRA`·`POST_SELECTION`)과 원문 조건 글(`reason_text`)을 이미 저장한다. 평택송화 실데이터는 `COMMON` 6건·`EXTRA` 44건이고, `EXTRA`에는 모두 누가 내는지가 적혀 있다(「기타 대리인이 대리 신청할 때」, 「배우자가 외국인인 경우」 등). 이 값으로 나누면 판정 없이도 언제 열어도 같은 목록이 나온다.

## 결정

| 항목 | 결정 |
| --- | --- |
| 필수 | `COMMON`·`ELIGIBILITY`·`POST_SELECTION`. `ELIGIBILITY`는 신청 구분으로 이미 걸렀으므로 그 구분이면 모두 낸다고 본다 |
| 해당하면 내는 서류 | `EXTRA`, 묶음이 없는 요건 |
| 서류 결정 값 | `decision`을 `REQUIRED`·`CONDITIONAL` 두 값으로 바꾼다. `CHECK_NEEDED`·`NOT_REQUIRED`는 더 나오지 않는다 |
| 대상 | 세대원별 서류(`per_member`)는 `HOUSEHOLD`(「세대원 수만큼」) 한 항목, 아니면 `SELF` 한 항목. 판정·프로필 세대원으로 펼치지 않는다 |
| 진행률 | 필수 서류의 대상은 늘 센다. 해당자 서류의 대상은 저장 상태가 준비 전(`UNPREPARED`)이 아닐 때만 분모·분자에 넣는다 |
| 판정 관련 필드 | B20 `judged`·`targets[].decision`·`targets[].reason`·`targets[].missingFields`, B22 `judged`를 뺀다. `includeNotRequired` 쿼리는 받되 무시한다(불필요 서류가 없다) |
| 신청 구분·단계 | 지금 규칙 그대로(신청 구분 필터, 신청 상태로 정한 단계, `trackNeeded`) |
| 필요 이유 문구 | `reason_text`가 있으면 그것. 없으면 필수는 「공고에서 제출하도록 한 서류예요.」, 해당자 서류는 「해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.」 |

## 할 일 — 파일 단위

BE (`backend/src/main/java/com/oinkoink/domain/preparation/`)

- `domain/DocumentDecision.java`: 값을 `REQUIRED`·`CONDITIONAL`로 바꾼다.
- `domain/DocumentListRule.java`: 묶음 → 결정 규칙(`decide(requirementGroup)`), 필요 이유 문구를 결정별로 고친다. 판정 사유 문구·`NOT_JUDGED`·`mergeDecisions`·`toTargetKey`를 지운다.
- `domain/DocumentProgress.java`: 대상에 결정을 더하고, 해당자 서류는 준비 전이면 세지 않는다.
- `application/DocumentListQueryRepository.java`, `infrastructure/JdbcDocumentListQueryRepository.java`: `Requirement`에 `requirementGroup`을 더해 읽는다. `findJudgedDocuments`·`JudgedDocument`를 지운다.
- `application/DocumentListService.java`: 판정 조회를 빼고, 요건마다 결정과 대상 한 항목을 만든다.
- `application/DocumentProgressService.java`: 대상에 결정을 넘기고 `judged`를 뺀다.
- `application/dto/response/DocumentListResponse.java`, `DocumentProgressResponse.java`: 위 「판정 관련 필드」를 뺀다.
- `presentation/api/DocumentListApi.java`, `DocumentListExamples.java`, B22 Api·Examples: 설명·예시를 새 계약에 맞춘다.
- 테스트(`backend/src/test/java/com/oinkoink/domain/preparation/`): `DocumentListRuleTest`, `DocumentProgressTest`, `DocumentListIntegrationTest`, `DocumentProgressIntegrationTest`, `DocumentListControllerTest`, `DocumentProgressControllerTest`, `DocumentCheckReconcileIntegrationTest` 중 판정 기록을 깔던 부분을 묶음 기준으로 바꾼다. 평택송화 꼴(`COMMON`·`EXTRA` 섞임, 세대원별 서류) 경우를 더한다.

FE (`frontend/src/features/documentCheck/`)

- `types.ts`: `DocumentDecision`을 `REQUIRED`·`CONDITIONAL`로, 빠지는 필드를 지운다.
- `checklist.ts`: `splitDocumentsByNeed`를 필수 묶음·해당자 목록으로 나누게 고친다. `countProgress`를 위 진행률 규칙으로 고친다. 판정 사유 문구(`getTargetReasonText`·`getDocumentReasonText`)를 지운다.
- `checklist.test.ts`: 위에 맞춰 고친다.
- `screens/DocumentChecklistScreen.tsx`: 필수 서류는 지금처럼 출처별 묶음으로, 그 아래 「해당하면 내는 서류 n」 칸(조건 글 + 「해당 시」 칩, 4건 넘으면 접기)을 그린다. 「내게 필요 없는 서류도 보기」와 확인 필요 칩·빨간 사유 줄을 뺀다. 요약 카드에 「모두 내는 서류만 세요. 해당하는 서류는 체크하면 더해져요.」 한 줄을 더한다.
- `api.ts`, `queryKeys.ts`, `mocks.ts`: `includeNotRequired` 인자를 빼고 mock을 새 계약(평택송화 꼴)으로 바꾼다.

문서

- `docs/api/notice-analysis-api.md`: B20 응답·필드 표·「BE 구현」, B22 필드 표, 맨 앞 변경 이력에 11/10 항목을 고친다.
- `docs/result/backend/S15P31A303-638-document-requirement-group.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- BE 규칙·진행률 → `DocumentListRuleTest`, `DocumentProgressTest`: 묶음 4종과 없음 → 결정, 해당자 서류는 준비 전이면 세지 않음
- BE B20·B22 → 통합 테스트: 판정 기록이 없어도 필수·해당자로 나뉨, 판정 기록이 있어도 결과가 같음, 세대원별 서류는 `HOUSEHOLD` 한 항목, B22 수가 B20과 같음
- BE 전체 → `./gradlew build` (checkstyle·assemble·test)
- FE → `npm run typecheck`, `npm run lint`, `npm test`
- 화면 → Expo 웹 mock 모드로 서류 체크 화면을 열어 필수 묶음·해당자 칸·진행률을 확인하고 스크린샷을 남긴다
- 실서버 데이터는 배포 전이라 확인하지 않는다. 결과 문서에 남긴다

## 하지 않을 것

- 추출 쪽 수정(단계 분류, 계약 서류 누락, 근거 연결, 서류 중복·쪼개짐). AI 쪽에 따로 전달한다.
- 판정 엔진·A1·A2·판정 기록 저장 방식 변경, 신청일 기준 판정.
- 체크 저장(B16) 계약 변경. 이미 `PERSON:`·`SPOUSE` 키로 저장한 세대원별 서류 체크는 `HOUSEHOLD`로 옮기지 않는다(아래 열린 질문).
- 해당자 서류를 조건별로 다시 묶는 것(추출에 그 구분이 없다).
- B21 발급 기준 상세.

## 열린 질문

- 판정 관련 필드를 지우는 대신 고정값(`judged: false`, `reason: null`, `missingFields: []`)으로 남길지. 계획은 지운다. 같은 티켓에서 FE도 함께 고치고, B20·B22 말고 이 응답을 쓰는 곳이 없다.
- 세대원별 서류를 이미 사람별(`PERSON:{id}`·`SPOUSE`)로 체크한 기록은 `HOUSEHOLD` 한 항목으로 바뀌어 체크가 안 보인다. 실서버에는 테스트 기록(평택송화 등)만 있어서 옮기지 않는 것으로 계획했다.
