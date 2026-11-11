# S15P31A303-672 — 같은 순위 선정순위 선택지 이름이 겹치는 문제

## 1. 머리말

- 티켓: [S15P31A303-672](https://ssafy.atlassian.net/browse/S15P31A303-672)
- 브랜치: `fix/S15P31A303-672-priority-region-label`
- 계획서: [S15P31A303-672 계획서](../../plan/backend/S15P31A303-672-priority-region-label.md)
- 한 줄 요약: B9 선정순위 선택지에 순위 규칙 거주지 조건의 지역 요약(`regionLabel`)을 붙이고, 화면은 같은 순위의 원문 표기가 같으면 이 요약으로 나눈다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| BE `notice/application/NoticeQueryRepository` | `RankRule`에 `residenceRegions`(지역 이름)·`residenceExcluded`(`not` 안의 거주지 조건) |
| BE `notice/infrastructure/JdbcNoticeQueryRepository` | `findRankRules`가 `condition_json`을 읽어 거주지 지역을 모은다 |
| BE `housingapplication/domain/PriorityRegionRule`(새 파일) | 지역 목록 → 「대전광역시 유성구 거주」·「천안시·아산시 외 4곳 거주」·「그 밖의 지역 거주」 |
| BE `housingapplication/application` | `HousingApplicationFormService`가 선택지에 `regionLabel`을 담는다. `PriorityCategoryOption.regionLabel` |
| BE 예시·README | `HousingApplicationFormExamples`, 모듈 README에 `PriorityRegionRule` |
| BE 테스트 | `PriorityRegionRuleTest`(새 파일), `HousingApplicationFormRulesTest`(공주시 모양 순위 규칙), `JdbcNoticeQueryRepositoryTest`(샘플 SH 행복 1순위·3순위 조건식), `RankRule`·`PriorityCategoryOption` 생성자 |
| FE `applicationRecord/` | `types.ts`에 `regionLabel`, `labels.ts`의 이름 순서, `mocks.ts`, `flow.test.ts` |
| 문서 | API 명세 B9 예시·칸 설명·표기 규칙·변경 이력 |

## 3. 코드

- 원인: 같은 순위 선택지는 항목 이름 표(수급자·한부모가족·차상위계층)에 없으면 원문 표기를 붙였다. 공주시 국민임대의 2순위 규칙 두 개는 원문 표기가 모두 「선정방법 2순위」였다.
- 조건식 읽기(infrastructure): `all`·`any`는 안으로 내려가고, `not` 안은 제외로 본다. `residence_sido`·`residence_sigungu`의 `in`(`set`)·`eq`(`value`) 값을 원문 순서대로 중복 없이 모은다. JSON 읽기는 저장소에 두고, `RankRule`에는 지역 목록과 제외 여부만 담는다.
- 문장 규칙(domain): 1곳이면 이름 그대로, 여러 곳이면 앞 두 곳(시군구는 시도를 뗀다)과 「외 n곳」. 지역 없이 `not` 안에만 있으면 「그 밖의 지역 거주」, 거주지 조건이 없으면 `null`.
- 화면: 같은 순위일 때 항목 이름 → `regionLabel` → `sourceLabel` 순서로 붙인다. 순위가 하나면 지금처럼 「2순위」만이다.

가독성 검토: 조건식을 읽으며 채우는 값은 저장소 안 작은 클래스(`ResidenceCondition`)에 모아 재귀 함수의 인자를 하나로 줄였다. 문장 규칙은 도메인 클래스 하나라 표기를 바꿀 때 한 곳만 고친다. 남은 한계: 같은 이름 `regionLabel`이 다른 API(A15 등)에서는 모집단위 주소라 뜻이 다르다(응답이 달라 섞이지는 않는다).

### 범위 추가: 대상 이름(`subjectLabel`, 두 번째 커밋)

광주오치1·여수미평1 영구임대는 원문 표기가 「일반공급 1순위 나.」, 「1순위 나목」뿐이라 같은 순위 선택지를 알아볼 수 없었고, 같은 원문 이름으로 정하던 서류 「내 신청 유형」도 잡히지 않았다.

| 위치 | 바뀐 것 |
| --- | --- |
| BE `RankRule`·`findRankRules` | `subjectLabel`(`payload_json.subject_label`) |
| BE `housingapplication/domain/PrioritySubjectRule`(새 파일) | 앞의 「n순위 」·끝의 괄호 설명을 떼고, 순위만 말하는 이름(「일반공급 1순위」, 「2순위 신청자」)은 `null` |
| BE `HousingApplicationFormService`·`PriorityCategoryOption` | 선택지에 다듬은 `subjectLabel` |
| BE `DocumentListService.findPriorityName` | 「내 신청 유형」 단어 찾기에 다듬은 대상 이름 + 원문 이름을 넘긴다 |
| FE `applicationRecord/` | 이름 순서 항목 이름 → `regionLabel` → `subjectLabel` → `sourceLabel` |
| 테스트 | `PrioritySubjectRuleTest`(새 파일), `HousingApplicationFormRulesTest`(오치1 모양), `DocumentListRuleTest`(오치1 국가유공자·부양자), FE `flow.test.ts` |

- 서류 묶음 단어 찾기도 다듬은 대상 이름을 쓴다. 다듬지 않으면 「65세 이상 직계존속 부양자(수급자 선정기준 소득인정액 이하)」의 괄호 속 「수급자」로 「수급자」 묶음이 먼저 잡혔다(테스트에서 확인).
- 샘플 데이터의 대상 이름에는 「일반공급 1순위」, 「2순위 신청자」, 「1순위」처럼 뜻 없는 값도 있어 이런 값은 쓰지 않고 원문 이름으로 돌아간다. 묶음 단어 찾기는 대상 이름과 원문 이름을 이어 어느 쪽에 단어가 있어도 잡히게 했다.
- 서류는 지금처럼 모두 보이고 내 유형만 펼친다. 걸러 숨기지 않는다(11/11 결정).

가독성 검토: 다듬기 규칙은 정규식 두 개와 뜻 없는 이름 목록을 이름 있는 상수로 둔 도메인 클래스 하나다. 서비스는 `findPriorityName` 한 함수로 묶음 단어 찾기에 넘기는 이름을 정한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (backend, 첫 커밋) | 성공. 1612개 테스트, 실패 0 |
| `./gradlew build` (backend, 범위 추가 후) | 성공. 1619개 테스트, 실패 0 |
| 범위 추가 관련 테스트(`PrioritySubjectRuleTest`, `DocumentListRuleTest`, `DocumentListIntegrationTest`, `HousingApplicationForm*` 등) | 통과 |
| FE 범위 추가 후 `npm run typecheck`·eslint·`format:check`·`npm test -- --ci` | 성공. 64개 묶음, 807개 테스트 통과 |
| `./gradlew test` 관련 테스트(`JdbcNoticeQueryRepositoryTest`, `PriorityRegionRuleTest`, `HousingApplicationForm*`, `NoticeSelectionRulesTest`, `HousingApplicationRecordRulesTest`) | 통과 |
| `npm run typecheck` | 성공(낡은 `.expo/types/router.d.ts`를 잠시 옮기고 실행, 끝난 뒤 되돌림) |
| `npx eslint` (바꾼 FE 파일) | 오류 없음 |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 64개 묶음, 806개 테스트 통과 |

- 생략·실행 불가 항목과 이유: mock 데이터에 같은 순위 거주지 선택지가 없어 화면에서는 보지 못했다. 표기는 FE 단위 테스트(공주시 모양 선택지)로 확인했다. 실제 공주시 공고로는 배포 뒤 신청 기록 ② 단계에서 확인이 필요하다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(13bc59d2)에서 브랜치를 만들고, 첫 push 전에 c8d28afd 위로 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 공고 상세 선정 방식(A5 `rankLevels`)은 원문 표기를 그대로 보여 같은 문제가 남는다. 대상 이름이 비었거나 뜻이 없고 원문 표기도 번호뿐인 공고는 여전히 구분되지 않는다(AI에 `subject_label`을 늘 채워 달라고 요청할 일).
- 전달 상태: 첫 커밋은 MR !449로 push했다. 범위 추가 커밋은 허락 전이다.
