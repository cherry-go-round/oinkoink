# S15P31A303-822 — 원문 대조에서 찾은 화면 표시 문제 고치기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-822
- 브랜치: `fix/S15P31A303-822-screen-display-fixes` (`origin/develop` 3e4ea3b8에서 땄다)
- 완료 기준:
  - [ ] 항목마다 원인(추출·BE 응답·FE 표시)을 가르고, 고칠 것과 두는 것을 정한다
  - [ ] 고친 항목은 해당 공고 화면에서 원문과 같게 나오는지 확인한다
  - [ ] FE·BE 검사, 리뷰와 develop Merge

## 왜 필요한가

-817 원문 대조에서 추출은 맞는데 화면이 틀리거나 빠진 곳이 나왔다. 11/19 배포 사이트 API(로그인 상태, 읽기만)로 항목마다 응답을 보고 원인을 갈랐다.

## 원인 가르기

| 항목 | 응답에서 본 것 | 원인 | 이번 처리 |
| --- | --- | --- | --- |
| 「공고 기준 null 이하」(GH 839·843·845·850, LH 932) | A3 `comparison.threshold.value = null`, `ref.sourceLabel`은 있음(예: 「2025년 도시근로자 가구원수별 월평균 소득 (70%)」) | FE: `formatThreshold`가 `null`을 글자로 찍음 | **고침** |
| 「부모 소득」 이름(같은 공고들, SH 「부모 자산·자동차」) | `missingFields`가 `co_registered_parents_monthly_income`: 내 정보의 같은 등본 부모 칸이 비어 있음 | 의도된 표시(빈 칸 이름을 줄 이름으로 씀) | 둠 |
| 932 「소득 월 0만 원 이상」 | 규칙 `applicant_monthly_income >= 0`(소득 요건 완화, 판정 불가 규칙) | 추출 | 둠(재추출 후보) |
| 마감일만 있는 일정 「날짜 미확인」(839 예비입주 적격자 발표) | A16 `start: null`, `end: 2027-02-24`, `FIXED` | FE: `getScheduleDateText`가 시작일만 봄 | **고침** |
| 845 서류제출 기간 「날짜 미확인」 | 지금은 `2026-11-23 ~ 11-27`로 옴 | 재추출로 풀림 | 해당 없음 |
| 일정 줄 중복(SH 311965, LH 20900·20918) | 원문 한 줄(「신청접수 및 서류제출」·「계약 및 입주」·「계약체결」)이 코드 둘(APPLY+DOC_SUBMIT, CONTRACT+MOVE_IN)로 옴. 이름·날짜·대상이 같음 | 추출이 한 줄을 둘로 냄. 화면에서 합칠 수 있음 | **고침**(FE에서 합침) |
| 청년매입 20900 김포 주택에 포천 주소 | A28 단지가 포천 하나뿐(이름 없음), 모집단위 `complexIndex: null` | FE: `findComplexForUnit`이 이름이 하나도 안 맞아도 단지가 하나뿐이면 그 단지를 씀 | **고침** |
| 「주택 정보」·주소 없음(LH 932·992) | A15 모집단위 `name: ""`, `complexIndex: 0`으로 단지와 이어져 있음 | FE: 이름이 비면 단지를 찾지 않고 「주택 정보」로 씀 | **고침** |
| 839 다산역 A2 주소 없음 | 지금은 `complexIndex: 1`로 이어짐 | -785로 풀린 것으로 보임 | 화면에서 확인만 |
| 904 「본 단지」 | A14가 404(지금 비공개) | 확인 불가 | 둠 |
| 주거급여수급자 「기타 유형」(839, 904) | A1 `tracks[]`에 `applicantType: OTHER`뿐, 유형 이름 칸 없음 | BE·명세: 응답 계약에 이름이 없음 | 둠(A1에 원문 이름 칸을 더하는 BE 후속) |
| 보증금 전환 영역 없음(평택안성 61206, SH 311962·311965, 청년매입 20900) | A18 `RULE_INCOMPLETE`(61206·SH) 또는 `NO_BASE_AMOUNT`(20900: 월임대료 없음). SH는 비율 규칙(월 임대료 60%, 연 6.7%)이 추출돼 있음 | BE: 규칙을 하나로 못 고르거나 전환 단위가 비면 방향을 계산하지 않음. 규칙 데이터를 봐야 정할 수 있음 | 둠(BE 후속, 규칙 행 확인부터) |
| 모집호수에 건설호수(밀양 21041 447호, 안성공도 843 1,039호) | A15 `houseCount`가 447·1,039 | 추출(건설호수를 공급호수 칸에) | 둠(재추출 후보) |
| 감액 최소값 자리에 증액 한도(843) | `maxConversion.deposit = 5,000,000`(원문 증액분), `minConversion = null`, 감액 한도는 메모 글에만 | 추출(끝점 칸에 증감액을 넣음) | 둠(재추출 후보) |
| 992 31A 「공통」 탭 | 31A 임대조건 행 `houseType` 빈 칸 | 추출 | 둠 |
| 992 「우선공급으로 5%를 먼저 뽑아요」 | 우선공급 경로에도 `priorityRatio: 5`(원문의 5%는 2세 미만 자녀 우선 선정) | 추출 | 둠 |
| SH 311962 「가점」 단계 | A5 `stepCodes`에 `POINTS` | 추출 | 둠 |

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/labels.ts`
  - `formatThreshold`: 값이 `null`이면 기준표 이름이 있을 때 「{기준 이름} 이하」(금액 없이), 없으면 원문 조건(`sourceLabel`)을 쓴다. 호출부에서 원문 조건을 넘길 수 있게 맞춘다.
  - `getScheduleDateText`: 시작일 없이 끝 날짜만 있으면 「{끝 날짜}까지」로 쓴다.
  - 일정 목록에서 원문 이름·날짜·상태·대상(`appliesIf`·`trackId`·모집 구분)이 모두 같은 줄을 하나로 합치는 함수를 더하고, 일정 단계를 만드는 `listScheduleSteps`에서 적용한다.
- `frontend/src/features/noticeDetail/types.ts`: `Comparison.threshold.value`에 `null`을 더한다(실서버가 보냄).
- `frontend/src/features/noticeDetail/complexMap.ts`
  - `findComplexForUnit`: 「단지가 하나뿐이면 그 단지」로 넘어갈 때 모집단위 지역(시·군·구)이 단지 주소에 없으면 `null`이다. 지역을 받는 인자를 더한다.
  - 이름이 빈 모집단위는 이어진 단지(`complexIndex`)가 있으면 그 단지 이름을 화면 이름으로 쓴다.
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`·`components/housing/HousingTab.tsx`·`housingTabList.ts`: 이름이 비어도 이어진 단지를 찾고, 지역을 넘긴다.
- 각 함수의 테스트(`labels.test.ts`·`complexMap.test.ts` 등)에 위 경우를 더한다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → null 기준, 끝 날짜만 있는 일정, 같은 줄 합치기, 다른 지역 단지 하나, 빈 이름 모집단위
- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 화면 → 로컬 웹은 실 API를 못 불러, develop 배포 뒤 배포 사이트에서 839·845·932(조건), 839(일정), 311965·20900(일정 중복), 20900 김포(주소 없음), 932·992(주택 이름·주소), 839 다산역 A2를 본다

## 하지 않을 것

- BE·명세 변경(유형 이름 칸, 보증금 전환 계산) — 후속으로 남긴다
- 추출·재추출(호수, 전환 한도 칸, 31A 주택형, 우선공급 비율, 가점 단계, 소득 ≥0 규칙)
- 「부모 소득」 줄 이름 바꾸기(의도된 표시)
- 홈·일정 탭(`features/schedule`)의 날짜 문구

## 열린 질문

- 「부모 소득」 이름은 내 정보의 같은 등본 부모 소득이 비어 있어서 붙는다. 그대로 두는 것을 추천한다.
- BE 후속 2건(A1 유형 이름, A18 `RULE_INCOMPLETE` 원인 확인)은 티켓으로만 남기고 이번에는 하지 않는 것을 추천한다.
