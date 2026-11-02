# S15P31A303-361 — [FE][NTC·APP·CHG] Home 화면 API 초안·계약 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-361](https://ssafy.atlassian.net/browse/S15P31A303-361)
- 브랜치: `docs/S15P31A303-361-home-api-contract` (origin/develop `93128e0`에서 분리)
- 크기: 큼(공통 API 계약 추가, 명세 문서 구조 변경, 홈 코드 이름 변경)
- 완료 기준(Jira):
  - [ ] Home 화면 요소별 필요한 데이터와 응답 필드가 정리된다.
  - [ ] 정상/빈 값/판정 상태/오류 상태가 구분된다.
  - [ ] S15P31A303-247과 중복되지 않게 누락 계약만 보완한다.
  - [ ] BE 담당자와 합의한 계약이 팀 참조 문서에 반영된다.

## 지금까지 정한 것

Notion 「FE-BE API 명세서(11/02)」에 홈 API를 반영했다(11/02). 구현된 홈(-195) 기준이고, 다른 화면처럼 컴포넌트별로 나눴다.

| 컴포넌트 | API |
| --- | --- |
| 「내게 맞는 공고」 접수 전·접수 중 | A20 `GET /me/home/notice-counts?region=` |
| 「공고 일정」 주간 달력 | A21 `GET /me/home/schedules?from=&to=&region=` |
| 「내 공고」 | A22 `GET /me/home/applications` |

- 관심 지역은 기기에 저장하고 `region`으로 보낸다(-351 저장 API 안 씀)
- 공급계획 칸·스크랩만 보기는 넣지 않는다
- 이름은 용어사전에 맞췄다: 중복신청 `multipleApplicationNotice`, 신청 상태 `status`(DB `current_status` 코드), 신청 상태 구성 `statusFlow`(`STANDARD`·`HOUSING_SEARCH`·`WAITLIST`), 공급구분 `supplyClass`

BE 담당자(-247 홍석호님) 합의는 사용자가 진행한다. 합의로 바뀌는 내용은 Notion과 저장소 문서를 같이 고친다.

## 왜 필요한가

- 저장소 `docs/api/notice-analysis-api.md`는 Notion 구조 변경(화면·기능별 탐색, A번호 섹션, Reference 분리) 전 모양이고, Notion에 있는 A17~A19(임대조건·계산)와 이번 A20~A22(홈)가 없다
- 홈 코드(-195)가 목 데이터 단계에서 정한 이름이 용어사전·계약과 다르다(`duplicateNotice`, `supplyType`, `progressKey`). API 연결(-332) 전에 맞춰 둔다
- 홈에 계약에서 뺀 공급계획 칸·스크랩만 보기가 남아 있다

## 할 일 — 파일 단위

### 1. API 명세 구조를 Notion에 맞춤

- `docs/api/notice-analysis-api.md`: Notion 최신본 순서로 재배치하고 빠진 섹션을 옮긴다.
  - 순서: 제목·사용 원칙 → 변경 이력 → 담당 표기 → 용어 → 빠른 탐색(영역 표, 전체 Endpoint 목록, 내 분석 호출 흐름·핵심 원칙, 홈 호출 구성) → A3/A4 조회 단위 → Reference · 공통 비교 모델 → 내 분석 A1~A6 → 근거·원문 A7~A10 → Reference · 상태 코드 → Reference · 오류 코드 → 공고 탐색 A11~A13 → 공고 상세 A14~A16 → 임대조건·계산 A17~A19 → 홈 A20~A22 → Reference · 결정 기록
  - 장 번호(`## 4.` 등)를 없애고 A번호 제목으로 바꾼다. 문서 안 「4장」 같은 참조는 A번호로 고친다
  - Notion 전용 블록 바꾸기: 영역 callout → 인용문(`> **내 분석** · …`), 「추가 확인」 토글 → 일반 소제목
  - 새로 옮김: A17 임대조건·A18 보증금 전환·A19 전세임대 예상 금액, 홈 호출 구성, A20~A22
  - 결정 기록: 저장소 16장 표가 Notion 맨 위 토글보다 자세하므로 내용을 그대로 두고 「Reference · 결정 기록」으로 옮긴다
  - A1~A16 본문은 Notion과 대조한다. 내용이 다른 곳은 고치지 않고 결과 문서에 목록으로 남겨 어느 쪽을 따를지 확인받는다
  - 파일 이름은 그대로 둔다(링크가 코드 주석·문서 여러 곳에 있음)
- `docs/README.md`: API 명세 설명을 「공고 상세·공고 목록·임대조건·홈 FE-BE 계약(A1~A22)과 결정 기록」으로
- `AGENTS.md`: 「먼저 읽을 문서」 표의 행 이름을 「FE-BE API 화면·연동 구현」처럼 범위에 맞게
- 장 번호(「명세 4장」 등)를 가리키는 코드 주석·README를 A번호나 섹션 이름으로 바꾼다(주석만, 동작 변화 없음). 일부는 이미 밀려서 틀려 있다(예: 「13장 `idStatus`」)
  - FE: `features/announcementDetail/`(`types.ts`·`api.ts`·`labels.ts`·`components/TrackIdentificationBlock.tsx`), `features/announcements/types.ts`, `features/evidence/types.ts`
  - BE: `backend/src/main/java/com/oinkoink/domain/judgment/` 아래 주석·`README.md`, `backend/src/test/java/com/oinkoink/domain/judgment/` 테스트 주석
  - 대상은 `grep -rn -E '명세[^.]*[0-9]+장|notice-analysis-api[^ ]* [0-9]+장|[0-9]+장 `'`로 찾은 것 전부

지난 계획서·결과 문서의 장 번호는 당시 기록이라 고치지 않는다.

### 2. 홈 코드 이름·화면 정리 (`frontend/src/features/home/`)

- `types.ts`
  - `SupplyType`(`complex`·`search`·`waitlist`) → `StatusFlow`(`STANDARD`·`HOUSING_SEARCH`·`WAITLIST`), 필드 `supplyType` → `statusFlow`
  - `progressKey: string` → `status: HousingApplicationStatus`(`SUBMITTED`·`DOCUMENT_TARGET`·`SELECTED`·`RESERVE`·`HOUSING_SELECTED`·`AWAITING_OCCUPANCY`·`CONTRACTED`·`UNKNOWN`). `CONTRACT_COMPLETED_KEY` 삭제
  - `ProgressEndKey`(`notSelected`·`canceled`) → 종료 사유 `TerminationReason`(`NOT_SELECTED`·`WITHDRAWN`)
  - `DuplicateApplicationNotice`·`duplicateNotice` → `MultipleApplicationNotice`·`multipleApplicationNotice`
  - `steps`·`progressOptions`를 카드 데이터에서 빼고 `statusFlow`로 찾는다(계약: FE 고정 표)
  - `AnnouncementSummary`: 공급계획 칸 삭제, `beforeReceiptCount`·`receivingCount` → `upcomingCount`·`openCount`
  - `ScheduleEvent.isScrapped` 삭제
- `statusFlow.ts`(새 파일): `statusFlow`별 진행 막대 이름·선택지(`status`·화면 이름·막대 위치) 고정 표. 지금 `mocks.ts`의 `COMPLEX_STEPS`·`*_PROGRESS_OPTIONS`를 옮긴다
- `mocks.ts`: 새 이름·코드로, 공급계획·스크랩 값 삭제
- `components/AnnouncementSummaryStats.tsx`: 공급계획 칸 삭제, 두 칸
- `components/MyApplicationCard.tsx`: `status`·`statusFlow` 고정 표 사용, 계약 완료 판단을 `CONTRACTED`로, `multipleApplicationNotice`
- `components/ProgressEditMenu.tsx`: 선택지·종료 선택지를 새 코드로
- `screens/HomeScreen.tsx`: 「스크랩만 보기」 토글·상태 삭제, 신청 상태 변경 처리를 새 코드로
- 화면 문구(「진행 단계 수정」, 「중복신청 안내」 등)는 그대로 둔다. 함수 이름을 바꾸면 [프런트엔드 함수 네이밍](../../conventions/frontend/function-naming.md)을 따른다

### 3. 문서

- `docs/plan/frontend/S15P31A303-361-home-api-contract.md`: 이 계획서
- `docs/result/frontend/S15P31A303-361-home-api-contract.md`: 결과 문서. Notion과 내용이 다른 곳 목록, Jira 본문 수정 요청 목록(-247·-332·-195·-351·-354)을 넣는다

## 검증 — 단계 → 확인 방법

- 명세 구조 → `grep -n '^#' docs/api/notice-analysis-api.md`의 제목 순서가 Notion 제목 순서와 같은지 대조
- 장 번호 잔재 → `grep -n -E '[0-9]+장|^## [0-9]+\.' docs/api/notice-analysis-api.md`가 변경 이력 외에는 없음
- 빠진 내용 → 바꾸기 전·후 파일의 표 행 수·코드 블록 수 비교, A1~A22 제목이 모두 있음
- 링크 → 문서 안 앵커 링크가 실제 제목을 가리키는지, `AGENTS.md`·`docs/README.md` 상대 경로
- FE → `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`
- 홈 화면 → `npx expo start --web`을 Browser 패널(375×812)로 열어 확인: 건수 두 칸, 스크랩 토글 없음, 목 시나리오 5개, 진행 단계 수정(단계 변경·계약 완료 → 축하 안내 → 옮기기 → 빈 상태, 취소·포기 → 빈 상태), 콘솔 오류 없음
- `git diff --check`

## 하지 않을 것

- 홈 API 연결·mock 응답 경로(-332), 카드 요약 문자열(`summary`)을 `applicantType`·`supplyClass`로 나누는 일(-332)
- 공고 목록 탭 키(`beforeReceipt`·`receiving`) 이름 변경. 공고 목록(-327) 쪽 이름이다
- 관심 지역 기기 저장(-354)
- A1~A16 내용 수정(대조 결과만 남김), Notion 수정
- BE·AI 구현

## 열린 질문

없음. 정한 것:

1. 장 번호 주석은 FE·BE 모두 고친다. 주석만이라 동작에 영향이 없고, 다른 브랜치와 충돌하면 그때 해결한다. MR 본문에 BE 파일을 건드렸다고 적는다
2. Jira 본문 수정(-247·-332·-351·-354 본문, 완료된 -195는 댓글)은 결과 문서에 수정안을 쓰고 허락을 받은 뒤 반영한다. 본문 앞에 「(11/02 -361)」로 바뀐 이유를 붙인다
3. 브랜치는 그대로 둔다. 커밋은 목적별로 나눈다: `docs:` 명세 구조·홈 API·장 번호 주석, `refactor:` 홈 이름·화면 정리, `docs:` 계획서·결과 문서
