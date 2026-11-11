# S15P31A303-672 — 같은 순위 선정순위 선택지 이름이 겹치는 문제

## 티켓·완료 기준

- 티켓: [S15P31A303-672](https://ssafy.atlassian.net/browse/S15P31A303-672)
- 브랜치: `fix/S15P31A303-672-priority-region-label`
- 완료 기준:
  - [ ] B9 `priorityCategoryOptions[]`에 거주지 조건 요약 칸을 더한다(거주지 조건이 없으면 null).
  - [ ] FE 신청 기록: 같은 순위 선택지는 원문 이름 대신 지역 요약으로 구분한다(예: 「2순위 · 대전광역시 유성구 거주」).
  - [ ] API 명세 B9를 고치고 BE·FE 테스트를 통과한다.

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
- -642 「내 신청 유형」 묶음 정하기(순위 이름 단어로 정함)는 바꾸지 않는다.
- AI 원문 이름(`source_label`) 수정 요청.

## 열린 질문

- 문구: 「2순위 · 대전광역시 유성구 거주」, 「2순위 · 천안시·아산시 외 4곳 거주」, 「3순위 · 그 밖의 지역 거주」로 괜찮은지.
