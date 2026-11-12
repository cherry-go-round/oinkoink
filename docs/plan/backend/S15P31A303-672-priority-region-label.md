# S15P31A303-672 — 같은 순위 선정순위 선택지 이름이 겹치는 문제

## 티켓·완료 기준

- 티켓: [S15P31A303-672](https://ssafy.atlassian.net/browse/S15P31A303-672)
- 브랜치: `fix/S15P31A303-672-priority-region-label`
- 완료 기준:
  - [ ] B9 `priorityCategoryOptions[]`에 거주지 조건 요약 칸을 더한다(거주지 조건이 없으면 null).
  - [ ] FE 신청 기록: 같은 순위 선택지는 원문 이름 대신 지역 요약으로 구분한다(예: 「2순위 · 대전광역시 유성구 거주」).
  - [ ] API 명세 B9를 고치고 BE·FE 테스트를 통과한다.
  - [ ] (범위 추가) B9 선택지에 순위 규칙의 대상 이름(`subjectLabel`)을 더하고, 같은 순위 표기와 서류 「내 신청 유형」 묶음이 원문 이름 대신 이 값을 쓴다.

## 범위 추가 (MR !449 머지 전, 11/11)

광주오치1(LH 020978)·여수미평1 영구임대는 1순위 규칙이 9개인데 원문 이름이 「일반공급 1순위 나.」, 「1순위 나목」처럼 번호뿐이다. 항목 이름 표에 없는 6개(`OTHER_NATIONAL_MERIT`·`DISABLED` 등)는 「1순위 · 일반공급 1순위 나.」로 보여 무엇인지 알 수 없다. 창원 매입은 원문 이름이 「1순위 주거지원 시급가구」라 「1순위 · 1순위 주거지원 시급가구」로 순위가 두 번 보인다.

순위 규칙의 `payload_json.subject_label`에는 「국가유공자 등 또는 그 유족(소득·자산 충족)」, 「장애인(소득·자산 충족)」처럼 대상이 들어 있다(개발 DB에서 같은 순위 선택지 전체를 확인). 공고 상세 조건 화면도 `OTHER_…` 항목에 이 값을 쓴다.

같은 순위를 고른 사용자의 서류 「내 신청 유형」(-642)도 원문 이름의 단어로 정해서, 오치1에서 국가유공자 순위를 골라도 「국가유공자 등」 묶음이 펼쳐지지 않는다.

| 항목 | 결정 |
| --- | --- |
| B9 새 칸 | `priorityCategoryOptions[].subjectLabel`: 순위 규칙 대상 이름을 짧게 다듬은 값. 비어 있으면 `null` |
| 다듬기 | 앞의 「n순위 」를 뗀다. 끝의 괄호 설명(「(소득·자산 충족)」)을 뗀다. 남은 글자가 없으면 `null`. 예: 「2순위 충남 인근 시·군 및 세종시 거주자」 → 「충남 인근 시·군 및 세종시 거주자」, 「장애인(소득 70%·자산 충족)」 → 「장애인」 |
| 화면 이름 순서 | 항목 이름 표(수급자 등) → `regionLabel` → `subjectLabel` → `sourceLabel` |
| 서류 「내 신청 유형」 | `DocumentListService`가 `findMyConditionGroups`에 원문 이름 대신 대상 이름(비면 원문 이름)을 넘긴다. 묶음 단어표는 그대로 |
| 코드 위치 | `subject_label` 읽기는 `findRankRules` SQL, 다듬기는 `housingapplication/domain`의 규칙(지역 요약과 같은 클래스에 둘지, 이름 규칙 클래스로 합칠지는 구현 때 읽기 쉬운 쪽) |

추가 할 일: `RankRule.subjectLabel`, `findRankRules` SQL, 다듬기 규칙·단위 테스트, `PriorityCategoryOption.subjectLabel`, `DocumentListService` 한 줄과 테스트(오치1 모양 → 「국가유공자 등」), FE `types.ts`·`labels.ts`·테스트, 명세 B9·B20 「내 신청 유형」 설명·변경 이력, 결과 문서.

서류를 내 유형에 맞게 걸러 숨기는 것은 하지 않는다(지금처럼 모두 보이고 내 유형만 펼친다, 11/11 결정).

## 왜 필요한가

B9 선정순위 선택지는 같은 순위가 여럿이면 뒤에 항목 이름을 붙인다(`applicationRecord/labels.ts`의 `getPriorityOptionLabel`). 이름 표에는 수급자·한부모가족·차상위계층만 있고, 없으면 순위 규칙의 원문 이름(`sourceLabel`)을 쓴다.

공주시(덕성그린시티빌·신한1차) 국민임대(`NV-LH-2015122300020962-1`)는 2순위 규칙이 두 개다.

| 규칙 | 순위 | 항목 | 조건(`condition_json`) | 원문 이름 |
| --- | --- | --- | --- | --- |
| B09-02 | 2 | `RESIDENCE` | `residence_sigungu` ∈ 대전광역시 유성구 | 선정방법 2순위 |
| B09-03 | 2 | `OTHER_NEARBY` | `residence_sigungu` ∈ 천안·아산·계룡·논산·부여 등 | 선정방법 2순위 |

원문 이름이 같아 「2순위 · 선정방법 2순위」가 두 번 보여 고를 수 없다. 조건식에는 지역 이름이 있으므로 BE가 그것을 읽어 붙인다.

## 결정

| 항목 | 결정 |
| --- | --- |
| B9 새 칸 | `priorityCategoryOptions[].regionLabel`: 순위 규칙의 거주지 조건 요약. 거주지 조건이 없으면 `null` |
| 읽는 조건 | `condition_json`에서 `residence_sido`·`residence_sigungu`의 `in`(`set`)·`eq`(`value`) 지역 이름. `all`·`any` 안도 찾는다 |
| 지역 1곳 | 이름 그대로 + 「 거주」. 예: 「대전광역시 유성구 거주」 |
| 지역 여러 곳 | 앞 2곳 + 「 외 n곳 거주」. 시군구는 앞의 시도를 뗀다. 예: 「천안시·아산시 외 4곳 거주」 |
| `not` 안의 거주지 조건 | 「그 밖의 지역 거주」(3순위 같은 나머지 규칙) |
| 화면(`getPriorityOptionLabel`) | 같은 순위가 여럿일 때 이름 순서: 항목 이름 표(수급자 등) → `regionLabel` → `sourceLabel`. 순위가 하나면 지금처럼 「2순위」만 |
| 코드 위치 | JSON 읽기는 `notice/infrastructure`(`JdbcNoticeQueryRepository`)가 지역 목록·제외 여부로 바꿔 `RankRule`에 담는다. 문장은 `housingapplication/domain`의 규칙 클래스가 만든다 |

## 할 일 — 파일 단위

BE

- `notice/application/NoticeQueryRepository.java`: `RankRule`에 거주 지역 목록과 제외 여부.
- `notice/infrastructure/JdbcNoticeQueryRepository.java`: `findRankRules`가 `condition_json`을 읽어 지역을 뽑는다.
- `housingapplication/domain/`: 지역 요약 문장 규칙(새 클래스 1개)과 단위 테스트.
- `housingapplication/application/HousingApplicationFormService.java`, `dto/response/HousingApplicationFormResponse.java`: `regionLabel`.
- `housingapplication/presentation/api/HousingApplicationFormExamples.java`: 예시.
- 테스트: `RankRule`을 만드는 기존 테스트(`HousingApplicationFormRulesTest`, `NoticeSelectionRulesTest`) 생성자, B9 통합 테스트에 거주지 조건 경우.

FE (`frontend/src/features/applicationRecord/`)

- `types.ts`: `PriorityCategoryOption.regionLabel`.
- `labels.ts`: 이름 순서에 `regionLabel`.
- 테스트(`labels`·`flow` 쪽)와 `mocks.ts`.

문서

- `docs/api/notice-analysis-api.md`: B9 예시·필드 표·이름 규칙·변경 이력.
- `docs/result/backend/S15P31A303-672-priority-region-label.md`.

## 검증 — 단계 → 확인 방법

- BE → `./gradlew build`. 지역 요약 단위 테스트(1곳·여러 곳·`not`·거주지 조건 없음), B9 통합 테스트
- FE → `npm run typecheck`, 바꾼 파일 eslint, `npm run format:check`, `npm test -- --ci`
- 화면 → Expo 웹 mock 모드로 같은 순위가 둘인 선택지가 지역 이름으로 나뉘는지

## 하지 않을 것

- 공고 상세 선정 방식(A5 `rankLevels`)의 원문 이름 표시. 같은 원문 이름이 보이는 문제는 남는다.
- -642 「내 신청 유형」 묶음의 단어표는 바꾸지 않는다(넘기는 이름만 대상 이름으로 바꾼다, 범위 추가).
- AI 원문 이름(`source_label`) 수정 요청.

## 열린 질문

- 문구: 「2순위 · 대전광역시 유성구 거주」, 「2순위 · 천안시·아산시 외 4곳 거주」, 「3순위 · 그 밖의 지역 거주」로 괜찮은지.
