# S15P31A303-804 — [FE][APP·DUP] 신청 기록 할 일 화면과 서류 제출 전 확인 창

## 티켓·완료 기준

- 티켓: [S15P31A303-804](https://ssafy.atlassian.net/browse/S15P31A303-804)
- 브랜치: `feat/S15P31A303-804-next-task-screen`
- 완료 기준:
  - [ ] 진행 중 카드의 「다음 할 일」 회색 상자를 누르면 할 일 화면이 열린다. **할 일이 있는 상태만**
  - [ ] 할 일 화면 세 가지: 서류 제출 · 당첨(동호 선택·계약) · 물색형(주택 찾기)
  - [ ] 기다리기 상태 셋은 상자가 눌리지 않는다. 상태 모름은 지금처럼 ⋮ 메뉴가 열린다
  - [ ] 물색형은 3단계를 체크리스트로 보여 주고, 체크는 기기에 남는다
  - [ ] 서류 제출 화면 아래 버튼 「제출했어요」(B5)·「제출하러 가기」(A14 `applyUrl`), 중복 신청 영향이 있으면 「서류 제출 전 확인」 창 → 「자세히 보기」로 중복 신청 안내 시트
  - [ ] 검증 안 된 공고 행동은 「공고 원문에서 확인」
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

티켓 본문은 「상태별 모습 7가지」로 적혀 있다. 11/16에 **3가지로 줄였다**(아래 「11/16 결정」). 티켓에도 옮겨 적는다.

## 왜 필요한가

진행 중 카드의 「다음 할 일」 상자를 누르면 지금은 신청 상세(07-6)로 간다. 신청 상세는 머리말·현재 상태·다음 할 일·중복신청 줄을 모아 놓은 화면인데, 그중 다음 할 일 말고는 전부 신청 관리 탭 카드에서 이미 된다. 할 일 하나 보려고 겹치는 화면을 한 번 더 거친다.

할 일만 담은 화면을 따로 만들어 거기로 바로 보낸다. 신청 상세를 없애는 일은 입구 7곳을 돌려야 해서 별도 티켓([S15P31A303-821](https://ssafy.atlassian.net/browse/S15P31A303-821))으로 뺐고, 이 티켓은 건드리지 않는다.

## 확정 시안

Figma 08 「APP-02 신청 관리 세 탭 · 누르면 가는 화면」(`2634:3865`). 보드 이름이 아직 「검토 중 (11/15)」다. 11/16에 아래 결정을 반영해 확정으로 올린다.

| 프레임 | 쓰나 |
| --- | --- |
| `2648:4368` 할 일 · 서류 제출 | **쓴다** |
| `2650:4458` C 당첨 → 동호 선택·계약 | **쓴다** |
| `2650:4524` E 물색형 → 입주할 주택 찾기 | **쓴다**(체크리스트로 바꿔 그린다) |
| `2634:4225` 제출하러 가기 → 제출 전 확인 창 | **쓴다** |
| `2634:4310` 경고 바 → 중복 신청 안내 시트 | **쓴다**(이미 구현돼 있어 띄우기만) |
| `2650:4374` A 신청 완료 | 쓰지 않는다 |
| `2650:4420` B 서류 낸 뒤 | 쓰지 않는다 |
| `2650:4490` D 예비 | 쓰지 않는다 |
| `2650:4556` F 상태 모름 | 쓰지 않는다 |

## 11/16 결정 — 화면 7가지를 3가지로

「그 화면에서만 할 수 있는 일」이 있는 상태만 화면을 만든다.

| 상태 (`guide`) | 카드의 할 일 | 화면에만 있는 것 | 결정 |
| --- | --- | --- | --- |
| `SUBMIT_DOCUMENTS` | 서류 제출하기 | 준비한 서류 n/m 막대, 서류 체크 입구, 제출 버튼 둘 | **화면** |
| `SELECT_HOUSE_AND_CONTRACT` | 계약 준비하기 | 동호 선택 마감 + 계약 일정 + 계약 서류 n/m | **화면** |
| `SEARCH_HOUSE` | 입주할 주택 찾기 | 주택 찾기 → 권리분석 → 계약 3단계, 지원 한도·조건 보기 | **화면**(체크리스트) |
| `WAIT_DOC_TARGET_ANNOUNCE` | 서류제출 대상자 발표 기다리기 | 「결과 알려 주기」 버튼 하나 | 안 넘어감 |
| `WAIT_RESULT_ANNOUNCE` | 결과 발표 기다리기 | 「제출 기록 취소」 링크 하나 | 안 넘어감 |
| `WAIT_RESERVE_TURN` | 입주 순번 기다리기 | 없음 | 안 넘어감 |
| `REGISTER_STATUS` | 진행 단계 알려 주기 | 「진행 단계 등록하기」 버튼 하나 | 지금처럼 ⋮ 메뉴 |

안 넘어가는 셋은 **회색 상자를 눌리지 않게** 둔다(`Pressable`을 빼고 `View`로, 화살표도 없음). 그 셋이 화면에서 하던 「결과 알려 주기」·「제출 기록 취소」는 상태 바꾸기라서 카드 ⋮ 메뉴가 이미 같은 팝오버로 한다.

## API

새 API는 없다. 이미 있는 것만 쓴다.

| 쓰는 것 | 경로 |
| --- | --- |
| B17 다음 할 일 | `GET /me/housing-applications/{applicationId}/next-tasks` (`getNextTasks`) |
| B22 서류 진행률 | `useDocumentProgress` |
| B5 제출 기록 | 서류 체크가 쓰는 것과 같다 |
| A14 공고 상세 | `applyUrl`(제출하러 가기), 공고 전체 일정 보기 |
| B15 중복신청 안내 | 이미 구현된 시트 |

**물색형 체크는 서버에 올릴 API가 없다.** 명세에 「공고 할 일 완료 체크 저장(`PROCEDURE`) 담당 티켓 — 미정」으로 적혀 있고, B17은 「저장하지 않고 조회할 때마다 계산한다」다. 그래서 **기기 저장**(`src/storage/deviceStorage.ts`)으로 둔다. 키는 `task.check.{applicationId}` 하나에 체크한 `taskKey` 목록을 JSON으로 담는다. 나중에 API가 생기면 저장하는 곳만 바꾼다.

## 할 일 — 파일 단위

**커밋 1 — 할 일 화면 뼈대와 서류 제출 상태**

- `src/app/applications/[applicationId]/tasks.tsx`: 새 라우트. `applicationId`를 넘긴다
- `features/housingApplication/screens/NextTaskScreen.tsx`: 새 화면. B17과 B22를 부르고, 가운데 제목 「할 일」, 공고명·상태 한 줄, 아래 지금 할 일 상자 → 이후 할 일 → 공고 전체 일정 보기
- `features/housingApplication/components/NowTaskBox.tsx`: 회색 강조 상자. 「지금 할 일」 머리 + 오른쪽 칩(마감 D-n / 발표일 / 별도 안내) + 제목 + 기한·방법 줄
- `features/housingApplication/components/UpcomingTaskList.tsx`: 「이후 할 일」 타임라인. `verified`가 false면 「공고 원문에서 확인 · 공고 원문 보기 ›」
- `features/housingApplication/nextTaskScreen.ts`: `guide`로 화면 모양을 고르는 순수 함수와 칩 글자. 테스트를 여기에 붙인다

**커밋 2 — 카드에서 들어가기**

- `features/housingApplication/nextTask.ts`: `isNextTaskOpenable(status)` 추가. 위 표의 셋만 true
- `features/housingApplication/components/ActiveApplicationCard.tsx`: 회색 상자를 `isNextTaskOpenable`일 때만 `Pressable`로 그리고 `/applications/{id}/tasks`로 보낸다. 상태 모름은 지금처럼 ⋮ 메뉴

**커밋 3 — 당첨 상태**

- `features/housingApplication/components/NowTaskBox.tsx`: 2단 구성(동호 선택 + 계약)을 받는다
- `NextTaskScreen.tsx`: 당첨이면 이후 할 일 타임라인을 그리지 않는다

**커밋 4 — 물색형 체크리스트**

- `features/housingApplication/houseSearchChecklist.ts`: 체크 목록 읽기·쓰기(`deviceStorage`), 순수 함수와 테스트
- `features/housingApplication/components/HouseSearchChecklist.tsx`: 3단계 체크 줄과 「지원 한도·조건 보기 ›」

**커밋 5 — 제출 전 확인 창**

- `features/housingApplication/components/SubmitConfirmDialog.tsx`: 「서류 제출 전 확인」 창. 「자세히 보기 ›」·「취소」·「제출하러 가기」
- `features/documentCheck/screens/DocumentChecklistScreen.tsx`: 같은 창을 쓰도록 바꾼다(시안의 확인 창은 서류 체크 화면 위에 떠 있다)
- 중복 신청 영향 판단과 안내 시트는 `features/multipleApplication`의 것을 그대로 쓴다

## 검증 — 단계 → 확인 방법

- 커밋마다 → `npm run lint`, `npx prettier --check .`, `npm run typecheck`, `npm test -- --ci`
- 카드에서 들어가기 → 웹 목 화면에서 진행 중 탭의 상태별 카드 7개를 눌러, 셋만 열리고 넷은 눌리지 않는지 본다
- 서류 제출 화면 → 준비한 서류 수가 서류 체크 화면과 같은지, 「서류 체크 ›」가 그 기록의 서류 체크로 가는지
- 제출 전 확인 창 → 중복 영향이 있는 기록에서만 뜨는지, 「자세히 보기」가 안내 시트를 띄우는지, 「제출하러 가기」가 `applyUrl`을 여는지
- 물색형 체크 → 체크하고 화면을 나갔다 들어와도 남는지, 앱을 껐다 켜도 남는지
- 실기기(Android) → 위 네 가지를 한 번 더 확인한다

## 하지 않을 것

- 신청 상세(07-6)는 건드리지 않는다. 없애는 것은 [S15P31A303-821](https://ssafy.atlassian.net/browse/S15P31A303-821)
- A·B·D·F 할 일 화면은 만들지 않는다
- 물색형 체크를 서버에 저장하는 API는 요청하지 않는다
- 종료 탭 카드와 공고 상세 기록 칩은 [S15P31A303-803](https://ssafy.atlassian.net/browse/S15P31A303-803)

## 열린 질문

- 물색형 체크를 기기에만 저장하는 것으로 가도 되나. 폰을 바꾸면 사라진다
- Figma 보드(`2634:3865`)를 「확정」으로 올릴 때 쓰지 않기로 한 A·B·D·F 프레임을 지울지, 남겨 둘지
