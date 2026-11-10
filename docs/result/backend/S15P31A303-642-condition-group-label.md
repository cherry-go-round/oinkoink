# S15P31A303-642 — 해당하면 내는 서류를 대상 유형별로 묶어 보이기

## 1. 머리말

- 티켓: [S15P31A303-642](https://ssafy.atlassian.net/browse/S15P31A303-642)
- 브랜치: `feat/S15P31A303-642-condition-group-label` (-638 브랜치 위에서 시작해 -638 머지 뒤 develop으로 rebase)
- 계획서: [S15P31A303-642-condition-group-label.md](../../plan/backend/S15P31A303-642-condition-group-label.md)
- 한 줄 요약: B20이 해당자 서류마다 대상 유형(`conditionGroup`)과 기록에 맞는 묶음(`myConditionGroups`)을 내리고, 서류 체크 화면은 「해당하면 내는 서류」 안을 유형별 소제목으로 묶어 내 신청 유형 묶음을 맨 위에 펼친다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| BE `housingapplication/domain/DocumentListRule` (-610에서 `preparation` 모듈이 `housingapplication`으로 합쳐짐) | 대상 유형 단어 표(22개)와 `findConditionGroup(name, reasonText)`, `OTHER_CONDITION_GROUP`(「그 밖의 경우」) |
| BE `DocumentListService`·`DocumentListResponse` | `Document.conditionGroup`. `CONDITIONAL`일 때만 값, `REQUIRED`면 `null` |
| BE `DocumentListRule.findMyConditionGroups`·`DocumentListService` | (11/10 범위 추가) `myConditionGroups`. 기록의 선정순위 규칙 id → 지금 차수 순위 규칙의 항목 코드(없으면 원문 이름의 단어 규칙), 그다음 신청자 유형 → 묶음. 신청자 유형은 등록 때 고른 답을 먼저, 없으면 신청 구분의 유형. `DocumentListService`가 `NoticeQueryRepository.findRankRules`를 쓴다 |
| BE `DocumentListExamples` | 예시에 값 |
| FE `documentCheck/checklist.ts` | `groupConditionalDocuments`(사람 유형 → 신청 방법 → 그 밖의 경우), `OTHER_CONDITION_GROUP` |
| FE 서류 체크 화면 | 유형별 소제목(이름·건수, 눌러서 펼치기·접기). 내 묶음을 맨 위에 「내 신청 유형」 칩과 함께 펼치고 나머지는 접음. 내 묶음이 없으면 앞의 두 묶음만 펼침. 「해당 시」 칩 삭제 |
| FE `types.ts`·`mocks.ts` | `conditionGroup`. mock에 임신진단서·입양관계증명서·기타서류를 더해 여러 묶음이 보이게 함 |
| 문서 | API 명세 B20(필드 표·예시·BE 구현)·변경 이력 11/10 -642 |

## 3. 코드

- **단어 규칙**: 서류 이름과 `reason_text`를 이은 글에 표의 단어가 들어 있으면 그 유형이다. 표의 위에서부터 먼저 맞는 하나라서 「배우자가 대리 신청할 때」는 「대리 신청」, 「배우자가 외국인인 경우」는 「외국인」(외국인이 배우자보다 위)이다. 단어는 개발 서버 공고 36개의 해당자 서류 613건과 「기타」로 떨어진 서류 목록을 보고 모았다.
- **화면 순서**: 매칭 우선순위(BE 표 순서)와 보여 주는 순서를 나눴다. 화면은 사람 유형 묶음을 먼저(B20에서 처음 나온 순), 신청 방법 묶음(대리 신청·현장 접수·마이데이터 이용·신분증 보완·주소 변동)을 그 뒤, 「그 밖의 경우」를 맨 뒤에 둔다. 처음 나온 순만 쓰면 위임장이 공고문 양식이라 「대리 신청」이 맨 위에 왔다. 신청 방법 이름 목록은 FE에 따로 있어 BE 이름을 바꾸면 함께 바꿔야 한다(`checklist.ts` 주석).
- **내 묶음(11/10 범위 추가)**: 사용자가 신청 기록에서 고른 선정순위와 신청자 유형으로 「내가 볼 묶음」을 정한다. B3에는 선정순위의 규칙 id와 순위 숫자만 있고 「수급자」 같은 이름이 없어 FE만으로는 못 정하므로 BE가 정한다. 순위 규칙의 항목 코드(`WELFARE_BASIC` 등)를 먼저 본다. 신청 기록 화면이 「1순위 · 수급자」의 「수급자」를 이 코드로 만들어서, 회원이 본 그대로 묶음이 정해진다. 코드가 없거나 표에 없으면 규칙 원문 이름(`source_label`)에 같은 단어 규칙을 적용한다. 항목 코드 → 묶음 표는 FE `applicationRecord/labels.ts`의 이름표와 맞춰야 한다. 순위를 「기억나지 않아요」로 골랐거나 정하지 못하면 빈 목록이고 화면은 이전처럼 앞의 두 묶음만 펼친다.
- **칩**: 소제목이 대상을 말하므로 줄마다 붙던 「해당 시」 칩을 빼고 준비 상태 칩(준비 전 등)을 보인다.

가독성 검토: 유형 표는 `DocumentListRule` 안의 이름 있는 레코드 목록이라 한눈에 읽고 고칠 수 있다. 화면의 펼침 상태는 「사용자가 바꾼 묶음」 집합 하나로 두고, 기본(앞의 두 묶음)과 XOR로 계산해 묶음이 바뀌어도 상태가 꼬이지 않는다. 남은 한계: 신청 방법 묶음 이름이 BE와 FE 두 곳에 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (checkstyle·assemble·전체 test) | 성공. 처음엔 예시 JSON 줄 길이(120자 초과)로 checkstyle이 실패해 줄을 나눴다. 서류 모듈 테스트 155개 실패 0 |
| `DocumentListRuleTest` | 실제 공고 문장 13개(임신진단서·입양·위임장·외국인·배우자·차상위·수급자·추천서·사업자등록·예술인·청약·여권·기타서류)와 겹침·이유 없음 |
| `DocumentListIntegrationTest` | fixture 04 → 가점, 05 → 장애인, 필수 01 → null. 990301(청년 신청 구분) `myConditionGroups` = [청년·대학생], 직접 입력 기록 = []. 같은 기록에 등록 답으로 신혼부부를 넣으면 [신혼부부·신생아](고른 답이 신청 구분보다 먼저) |
| `DocumentListRuleTest` 내 묶음 | 신혼부부 + `WELFARE_BASIC` → [수급자, 신혼부부·신생아], 한부모 + `WELFARE_SINGLE_PARENT` → [한부모가족](겹치면 한 번), 일반 + `INCOME_ASSET` → [], 항목 코드가 원문 이름보다 먼저, 표에 없는 코드면 원문 이름의 단어 |
| `npm run typecheck` | 성공(낡은 로컬 `.expo/types/router.d.ts`를 잠시 치우고 실행, CI와 같은 조건) |
| `npx eslint src/features/documentCheck`, `npm run format:check` | 성공 |
| `npm test -- --ci` | 성공. 57개 묶음 719개 |
| Expo 웹 mock 모드 서류 체크(내 묶음 = 수급자·신혼부부·신생아) | 수급자·신혼부부·신생아가 「내 신청 유형」 칩과 함께 맨 위에 펼쳐지고, 배우자 관련·외국인·한부모가족·가점 → 대리 신청 → 그 밖의 경우는 접힘. 접힌 묶음을 누르면 펼쳐짐 |

- 생략·실행 불가 항목과 이유: 실서버 데이터 적용률은 아래 SQL을 개발 서버에서 돌려야 확인된다. 아직 돌리지 않았다.
- 최신 기준 브랜치 반영 여부: -638 머지(`8113322c`) 뒤 `git rebase --onto origin/develop 3db9680e`로 -642 커밋만 develop(`0da083d3`) 위에 옮겼다. -610 모듈 정리로 서류 코드가 `preparation`에서 `housingapplication`으로 옮겨져 `DocumentListService` import가 충돌해 새 패키지로 맞췄고, -211(서류 상세 화면)과 서류 체크 화면·mock이 충돌해 둘 다 남겼다(해당자 서류 줄에도 상세 열기 연결). 반영 뒤 `./gradlew build` 성공, `npm run typecheck`·바꾼 파일 eslint·`format:check` 성공, `npm test -- --ci` 58개 묶음 754개 통과.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 실데이터 적용률 미확인. 개발 서버에서 아래 쿼리로 「그 밖의 경우」 비율을 본다(BE 표와 같은 단어·순서).
  - 단어 규칙이라 새 공고의 표현이 다르면 「그 밖의 경우」로 떨어진다. 길게는 추출이 공고문 소제목을 담는 칸을 만들어 그 값을 쓰는 게 정확하다(AI 문의).
  - 「기타서류」·「해당증빙서류」·「신청자격 증명서」처럼 이름만으로 알 수 없는 서류와, 조건 글이 비어 있는 등본·초본은 「그 밖의 경우」로 남는다.
  - 신청 방법 묶음 이름이 BE·FE 두 곳에 있다.
- 전달 상태: 커밋 완료, push·MR 전. push·MR 승인이 필요하다. 머지는 사람이 한다.

### 적용률 확인 SQL (개발 서버, 읽기만)

```sql
with cur as (
  select nv.notice_version_id, nv.rule_revision
  from housing.notice n
  join housing.notice_version nv on nv.notice_version_id = n.current_notice_version_id
  where nv.rule_revision is not null
), extra as (
  select coalesce(r.payload_json->>'source_label', r.name) || ' ' || coalesce(r.payload_json->>'reason_text', '') as t
  from cur c
  join housing.document_requirement r on r.notice_version_id = c.notice_version_id and r.rule_revision = c.rule_revision
  where r.payload_json->>'requirement_group' is distinct from 'COMMON'
    and r.payload_json->>'requirement_group' is distinct from 'ELIGIBILITY'
    and r.payload_json->>'requirement_group' is distinct from 'POST_SELECTION'
)
select case
  when t ~ '대리|위임|인감|본인서명' then '대리 신청'
  when t ~ '현장' then '현장 접수'
  when t ~ '마이데이터|행정정보 제공' then '마이데이터 이용'
  when t ~ '미성년' then '미성년 계약자'
  when t ~ '신혼|신생아|예비신혼|혼인|임신|입양|출산|출생|태아' then '신혼부부·신생아'
  when t ~ '한부모' then '한부모가족'
  when t ~ '차상위' then '차상위계층'
  when t ~ '수급자|생계|의료급여' then '수급자'
  when t ~ '장애' then '장애인'
  when t ~ '국가유공|보훈|참전|위안부|북한이탈|군경' then '국가유공자 등'
  when t ~ '아동복지시설|퇴소' then '아동복지시설 퇴소자'
  when t ~ '다자녀' then '다자녀'
  when t ~ '고령|65세|노부모|부양' then '고령자·부양'
  when t ~ '청년|대학생|재학|휴학|취업' then '청년·대학생'
  when t ~ '예술|산업단지|중소기업|제조업|건설근로자|병역' then '직업별 자격'
  when t ~ '사업자등록|재직|근로계약|국민연금|소득 근거지|직장' then '소득·직장 확인'
  when t ~ '외국인' then '외국인'
  when t ~ '배우자' then '배우자 관련'
  when t ~ '가점|배점|청약|통장' then '가점'
  when t ~ '감점|사망' then '감점 배제'
  when t ~ '세대주 변동|주소 변동|주소 또는 세대주' then '주소 변동'
  when t ~ '여권' then '신분증 보완'
  else '그 밖의 경우' end as grp, count(*)
from extra group by 1 order by 2 desc;
```
