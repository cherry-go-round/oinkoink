# S15P31A303-208 — [FE][APP·PRE·CHG] APP-02 신청 상세·상태 변경 (07-6·07-1)

## 티켓·완료 기준

- 티켓: [S15P31A303-208](https://ssafy.atlassian.net/browse/S15P31A303-208)
- 브랜치: `feat/S15P31A303-208-application-detail` (`origin/develop` 6b0b1e8에서 분리)
- 완료 기준(Jira):
  - [ ] 민수가 '서류제출 대상'으로 바꾸고 '제출했어요'를 누름
  - [ ] 상태를 바꾸면 할 일·서류 카드가 바뀜
  - [ ] '제출 취소' 동작
- 연결 API(BE 완료): -186 B4 상태 변경·B5 제출 기록·B6 제출 취소, -243 B17 다음 할 일

크기: 큼. 새 화면, 쓰기 API 3개, -206 목록의 캐시 수정을 실제 저장으로 바꾼다.

## 왜 필요한가

- -206 목록 카드를 눌러도 갈 곳이 없다(TODO -208). 진행 단계 수정도 지금은 캐시·mock만 고친다.
- 기준 Figma: 07 신청 관리 `982:1590`
  - `985:1826` 상세 · 서류제출 대상 · 제출 전
  - `985:1883` 상세 · 서류제출 대상 · 제출 후
  - `985:1931` 물색형 · 입주대상자 선정, `985:1975` 예비입주자, `985:2020` 현재 상태 모름
  - `1052:3218` 상세 · 직접 입력, `1046:3180` 상세 · 계약 완료
  - `986:1914` 등 진행 단계 수정 팝오버, `1586:2651` 계약 완료 축하 시트

## 할 일 — 파일 단위

### API·타입 (`src/features/application/`)

- `types.ts`: B3 응답(`HousingApplicationDetailResponse`), B17 응답(`NextTasksResponse`) 타입.
- `api.ts`
  - `getHousingApplicationDetail(id)` — B3
  - `getNextTasks(id)` — B17
  - `changeApplicationStatus(id, body)` — B4
  - `recordSubmission(id)` / `cancelSubmission(id)` — B5·B6, `stage`는 `REVIEW`만(명세 B5)
- `nextTaskGuide.ts`: B17 `guide` 코드 → 화면 문장(「다음 할 일 · 서류 제출」, 「서류 제출 완료 · 결과 발표 대기」 등). 기한 줄은 -206의 `getDueText` 재사용.
- `queryKeys.ts`: `detail(id)`, `nextTasks(id)` 추가.
- `hooks/useApplicationDetail.ts`: B3·B17·A14 조회(A14는 `noticeId`가 있을 때만, 명세 「신청 관리 호출 구성」).
- `hooks/useHousingApplications.ts`: `useApplicationStatusEditor`를 B4 저장으로 바꾼다. 성공 후 목록 두 탭·상세·B17을 다시 부른다(명세). -206의 mock 저장소 직접 수정(`updateMockHousingApplication`)은 B4 mock 경로로 옮긴다.
- `mocks.ts`: B3·B17 mock과 B4·B5·B6 mock 처리. -206 mock 기록과 같은 저장소를 쓴다.
- `src/api/mocks/index.ts`: `GET /me/housing-applications/{id}`, `GET …/{id}/next-tasks`, `PUT …/{id}/status`, `PUT·DELETE …/{id}/submissions/{stage}` 연결.

### 화면

- 라우트 `src/app/applications/[applicationId].tsx` → `ApplicationDetailScreen`.
- `screens/ApplicationDetailScreen.tsx`: 뒤로 + 「신청 상세」. 로딩·불러오기 실패(`ErrorState`).
- `components/DetailHeader.tsx`: 기관·유형 칩, 공고명, 신청 구분, 「공고 상세 보기 ›」(→ `/announcements/{noticeId}`). 직접 입력이면 `manualNotice` 이름과 「직접 입력」.
- `components/CurrentStatusCard.tsx`: 현재 상태 + 「진행 단계 수정 ⌄」(공용 `ProgressEditMenu`) + 진행 막대(공용 `statusFlow`).
- `components/NextTaskCard.tsx`: B17 첫 할 일과 `guide`
  - 서류제출 대상·제출 전: 마감·D-n·방법, 「제출했어요」 + 안내 문구
  - 제출 후: 「서류 제출 완료 · 결과 발표 대기」, 「제출 취소」 + 「제출 취소는 앱 기록만 바뀌고 기관에 낸 서류는 취소되지 않아요.」(명세 B6 고정 문구)
  - 그 밖의 상태: 할 일 이름·기한. `verified: false`면 「공고 원문에서 확인」
  - 할 일 출처: 「공고 안내」·「직접 추가」 문구 + 색 점(색만으로 구분하지 않음, 티켓)
- `components/ContractCelebrationSheet.tsx`: 계약 완료 축하 시트(Figma `1586:2674`). 확인 → 종료 탭으로 이동.
- 목록 카드(`ActiveApplicationCard`·`ClosedApplicationCard`) 누르면 상세로 이동.

### 계약 완료 흐름 (-206 시안 C 유지)

- 명세 B4는 `CONTRACTED`로는 종료하지 않고, `CLOSED` + `CONTRACT_COMPLETED`로 따로 종료한다.
- 그래서 「계약 완료」를 고르면 B4를 두 번 부른다: `CONTRACTED` → `CLOSED`·`CONTRACT_COMPLETED`. 그다음 축하 시트를 보이고 확인하면 목록 종료 탭으로 간다.
- 목록에서 고를 때도 같은 흐름을 쓴다(시트는 목록 위에 뜬다).

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`
- 단위 테스트: `guide` → 문장 변환, B4 요청 본문(계약 완료 두 번 호출·종료 사유)
- 웹(375×812) mock 모드
  - 완료 기준 1: 상태 모름 기록 → 서류제출 대상으로 바꿈 → 「제출했어요」 → 제출 후 카드
  - 완료 기준 2: 상태를 바꾸면 할 일 카드가 바뀜(예: 서류제출 대상 → 당첨)
  - 완료 기준 3: 「제출 취소」 → 제출 전 카드로 돌아옴
  - 계약 완료 → 축하 시트 → 종료 탭 맨 앞
  - 목록 카드 → 상세 이동, 직접 입력 상세, 불러오기 실패
- 실제 BE 연동은 mock 모드 끈 상태로 로그인이 필요해 확인 가능하면 하고, 못 하면 결과 문서에 이유를 적는다.

## 하지 않을 것

- 07-5 상태 확인 팝업(티켓에서 제외)
- 상단 「수정」(입력 내용 수정 B12·B13) — 버튼은 두되 동작은 별도 티켓
- 중복신청 안내 B15(-213), 과거 신청 상세·앱 기록 삭제(-209)
- 「체크리스트 열기 ›」 서류 체크리스트 화면, 직접 추가 할 일 추가·수정(-254 달력)
- 「전체 일정 펼치기」(A16) — 열린 질문 2

## 열린 질문

1. **상태 변경 UI:** 티켓은 「07-1 상태 변경 시트」인데, 11/08에 홈과 같은 팝오버로 바꾸기로 했어요. 팝오버로 하고 시트의 안내 문구 「잘못 고른 상태는 그냥 바꾸면 돼요」는 팝오버 아래에 한 줄로 넣으려고 해요. 괜찮을까요?
2. **전체 일정 펼치기:** 티켓에는 있지만 최신 Figma 상세(`985:1826`)에는 펼치기가 없어요. 이번에는 B17의 나머지 할 일 목록(출처 표시 포함)을 「펼쳐 보기」로만 보이고, A16 전체 일정은 다음 티켓으로 미룰까요?
3. **서류 카드 n/m:** 서류 준비 n/m과 항목별 개수는 -382 API가 내린다고만 되어 있고 명세에 아직 없어요. 이번에는 mock 값으로 「서류 준비 n / m」 한 줄만 보이고, 항목별 줄(공고문 양식 작성 0/2 …)은 -382가 생기면 붙일까요?
