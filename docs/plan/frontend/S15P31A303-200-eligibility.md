# S15P31A303-200 — [FE][ELG] ELG-02·03·07 자격 판정 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-200](https://ssafy.atlassian.net/browse/S15P31A303-200)
- 브랜치: `feat/S15P31A303-200-eligibility` (-199 브랜치 9815e06 위에서 분리. -197·-199 머지 후 develop으로 rebase)
- 이번 범위: 공고 상세 「내 분석」 선정 과정의 **1단계 신청 자격**과 **계약까지 지켜야 할 조건**을 A3 목 데이터로 구현한다. -197의 신청 자격 임시 자리를 바꾼다.
- 완료 기준(Jira):
  - [ ] 4.5 와이어프레임이 완성됨 → Figma 확정 화면(아래 표)으로 충족, 결과 문서에 링크
  - [ ] 자격 판정 화면이 실제 프론트 코드로 구현됨
  - [ ] API 명세(A1·A2·A3) 기반 TypeScript 타입이 작성됨
  - [ ] 종합 판정 4종·조건별 판정 5종·판정 상태 5종의 목데이터가 작성됨(판정 상태 5종은 -197에서 작성)
  - [ ] 목데이터를 바꾸면 각 상태 화면을 확인할 수 있음 (`지원 가능 3순위 · 부모 소득을 입력하면 2순위 가능 여부 확인` 포함)
  - [ ] 정보 부족·확인 필요·분석 실패·판정 미지원 상태에 지원 불가처럼 보이는 표시가 없음
  - [ ] `입력하기`·`원문 보기` 버튼 등 화면 내 상호작용이 동작함
  - [ ] 공고 상세 화면 안에서 선택한 신청 경로의 자격 판정이 연결되어 보임
  - [ ] 실제 API 요청이 발생하지 않음
  - [ ] mock 데이터 제공 부분을 같은 타입의 실제 API 호출로 교체할 수 있는 구조임
  - [ ] 이번 범위 밖 기능이 본문에 표시됨
- 추가로 지킬 것: lint(기존 `PdfViewer.tsx` 1건 제외)·typecheck·format:check, 웹·iOS 시뮬레이터 확인.

크기: 보통.

## Figma 기준 (`06 최종 Wireframes` › `721:755`)

| 화면 | 프레임 |
| --- | --- |
| 기본 · 1단계 신청 자격(확인 필요 1개 + 충족 4개), 계약까지 지켜야 해요 | `760:1116` |
| 입력 저장 후 · 남은 할 일 없으면 ✓ | `784:1166` |
| 신청 불가(빨강 ✕) | `760:1597` |
| 조건 줄 상태 모음(충족·확인 필요·정보 입력 필요·모름·미충족·해당 없음, 펼친 모양) | `746:1306` |
| 판정 상태별 「내 분석」 | `773:1103` (-197에서 구현) |

## 화면 규칙

- **선정 과정 단계 틀**: 번호 점 + 세로선 + 단계 이름·결과·설명·목록. -202도 같은 틀을 쓰도록 `JourneyStep`으로 만든다.
  - 점: 할 일 없음 = 남색 ✓, 할 일 있음(입력 필요·확인 필요) = 연파랑 숫자, 탈락 = 빨강 ✕, 내 정보와 무관 = 회색 숫자.
- **1단계에 보여 줄 조건**: A3 `conditions` 중 `scope.kind`가 COMMON인 것. 순위 조건(RANK)은 2단계(-202)에서 보여 준다.
- **1단계 결과 줄**: 경로 `result`로 정한다. ELIGIBLE "신청할 수 있어요", INELIGIBLE "이 유형으로는 신청할 수 없어요"(빨강), NEEDS_INPUT "정보를 더 입력하면 알 수 있어요", NEEDS_REVIEW "공고문 확인이 필요해요". 설명 줄은 남은 할 일 수("확인할 조건이 n개 있어요"), 없으면 "모든 조건을 충족했어요".
- **더 높은 순위 안내**: `rankGroups`에서 대표(`isBest`)보다 높은 순위 묶음이 NEEDS_INPUT이면, 그 순위 조건의 `missingFields`로 "부모 소득을 입력하면 2순위 가능 여부를 알 수 있어요"를 설명 줄에 붙인다.
- **조건 줄**: 할 일 먼저(확인 필요 → 정보 입력 필요), 그다음 미충족, 해당 없음, 마지막에 충족 조건을 "충족한 조건 n개"로 접는다.
  - 오른쪽: 확인 필요 = 배지 '확인 필요', 정보 입력 필요 = 흰 [입력하기] 버튼(-199 컴포넌트와 같은 모양), 미충족 = 배지 '미충족', 해당 없음 = 배지 '해당 없음', 충족 = 배지 '충족'.
  - 줄을 누르면 그 자리에서 펼친다: 공고 기준·내 정보(미충족이면 차이)·사유 한 줄·'공고문에서 보기 ›'. [입력하기] 줄은 펼치지 않고 바로 4.4 연결 지점을 부른다.
  - 공고 기준·내 정보 문구는 -199의 비교 재료 문구 함수를 넓혀 쓴다(`ref.sourceLabel`이 있으면 "기준표 이름 이하 (n만 원)").
- **계약까지 지켜야 해요**: `postApplyConditions`의 원문(`sourceLabel`)을 그대로 목록으로 보여 준다(Figma `760:1116` 아래 섹션).
- **해당 여부가 MATCH가 아닌 경로**: -199의 `TrackIdentificationBlock`을 그대로 쓴다.
- '공고문에서 보기'는 원문 뷰어로 이동만 한다(4.8 근거 시트 연결은 범위 밖).

## 할 일 — 파일 단위

- `features/announcementDetail/types.ts`: A3 응답(`ConditionsResponse`: `basis`·`rankGroups`·`conditions`·`postApplyConditions`), `EligibilityCondition`(scope·itemCode·result·reasonCode·comparison·parts·causeMembers·missingFields·tags·nextAction·checkGuide·evidenceCount), 조건 결과 5값.
- `features/announcementDetail/labels.ts`: 항목 코드(`itemCode`) 표기, 빠진 정보 문장, 조건 결과 배지, 1단계 결과·설명 문구, 기준표 기준 문구.
- `features/announcementDetail/mocks.ts`: 경로별 A3 목 데이터. 우선공급 청년(확인 필요 1 + 충족 4 + 해당 없음 1), 일반공급 청년(3순위 확정 · 2순위는 부모 소득 입력 필요), 시나리오 '소득 초과'(해당 유형인데 소득 미충족 → 신청 불가).
- `features/announcementDetail/api.ts`: `getConditions(evaluationId, scenario)`(A3 목).
- `features/announcementDetail/hooks/useConditions.ts`: 보는 경로의 `evaluationId`로 A3를 불러온다. 경로를 바꾸면 다시 부른다.
- `features/announcementDetail/components/journey/JourneyStep.tsx`: 단계 틀(점·선·이름·결과·설명·목록 자리).
- `features/announcementDetail/components/eligibility/EligibilityStep.tsx`: 1단계 신청 자격.
- `features/announcementDetail/components/eligibility/ConditionRow.tsx`: 조건 줄과 펼친 내용.
- `features/announcementDetail/components/eligibility/PostApplyConditions.tsx`: 계약까지 지켜야 해요.
- `features/announcementDetail/components/InputButton.tsx`: 흰 [입력하기] 버튼(-199 `TrackIdentificationBlock`의 버튼도 이걸로 바꾼다).
- `features/announcementDetail/components/JourneyAreaPlaceholder.tsx`: 신청 자격 자리를 `EligibilityStep`으로, 순위 자리는 -202용 임시로 남긴다.
- `components/Badge.tsx`: 손대지 않는다. 확인 필요는 `info` 톤(남색 글자·하늘색 바탕)으로 쓴다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`
- 웹·iOS 시뮬레이터에서
  - 우선공급 청년: 1단계 연파랑 1, "신청할 수 있어요 / 확인할 조건이 1개 있어요", 공공임대 계약 이력 [확인 필요] → 펼치면 사유·공고문에서 보기, 충족한 조건 4개 [충족] → 펼치면 조건 4개, 해당 없음 줄.
  - 일반공급 청년: "신청할 수 있어요" 설명에 "부모 소득을 입력하면 2순위 가능 여부를 알 수 있어요".
  - '소득 초과' 시나리오: 빨강 ✕, "이 유형으로는 신청할 수 없어요", 소득 [미충족] 펼치면 공고 기준·내 정보·차이.
  - [입력하기]를 누르면 연결 지점이 불린다(지금은 아무 화면도 열지 않음).
  - 계약까지 지켜야 해요 목록.
  - 판정 상태(분석 중·실패 등)에서 "신청 불가"·"미충족" 문구가 흐린 이전 결과 밖에 없다.
- API 요청 없음 → 브라우저 네트워크 탭.

## 하지 않을 것

- A1·A2·A3 실제 호출(-179), FE에서 자격을 다시 계산하는 것
- 4.4 추가 질문 화면(`입력하기`는 연결 지점만), 4.8 근거 시트·PDF 위치 이동·여러 근거 선택(원문 뷰어 이동만)
- 공통 오류·빈 화면(-204)
- 중복신청 줄(Figma `760:1116` 1단계 맨 위) → DUP 티켓(-213)
- 2~4단계 순위·가점·추첨 → -202

## 열린 질문

1. **`reasonCode` 값 목록(백엔드 질문)**: 명세에 `FIELD_MISSING` 외 값이 없다. 지금은 사유 한 줄을 결과·비교 재료로 만들고, 코드 목록이 오면 문구 틀을 붙인다.
2. **`missingFields.field` 이름**: U1 확정 전이라 아는 칸만 표기하고 모르는 칸은 "필요한 정보"로 쓴다.
3. **확인 필요 배지 색**: 공통 `Badge`에 Help 톤이 없어 `info`(남색 글자·하늘색 바탕)로 쓴다. Figma Help와 같아 보이지만 다르면 공통 컴포넌트에 톤을 더한다.
