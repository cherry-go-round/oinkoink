# S15P31A303-804 — [FE][APP·DUP] 신청 기록 할 일 화면과 서류 제출 전 확인 창

## 1. 머리말

- 티켓: [S15P31A303-804](https://ssafy.atlassian.net/browse/S15P31A303-804)
- 브랜치: `feat/S15P31A303-804-next-task-screen`
- 계획서: [S15P31A303-804-next-task-screen.md](../../plan/frontend/S15P31A303-804-next-task-screen.md)
- 한 줄 요약: 진행 중 카드의 「다음 할 일」을 누르면 할 일만 담은 화면이 열린다. 상태 7가지 가운데 그 화면에서만 할 수 있는 일이 있는 셋(서류 제출·당첨·물색형)만 화면을 만들고, 기다리기 셋은 카드에서 넘어가지 않는다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/app/applications/[applicationId]/tasks.tsx` | 새 라우트 |
| `frontend/src/features/housingApplication/screens/NextTaskScreen.tsx` | 할 일 화면 |
| `frontend/src/features/housingApplication/components/NowTaskBox.tsx` | 지금 할 일 회색 강조 상자 |
| `frontend/src/features/housingApplication/components/UpcomingTaskList.tsx` | 이후 할 일 타임라인 |
| `frontend/src/features/housingApplication/components/SubmitConfirmDialog.tsx` | 서류 제출 전 확인 창 |
| `frontend/src/features/housingApplication/nextTaskScreen.ts`(+`.test.ts`) | 화면 모양을 정하는 순수 함수 |
| `frontend/src/features/housingApplication/houseSearchChecklist.ts`(+`.test.ts`) | 물색형 체크 저장 |
| `frontend/src/features/housingApplication/hooks/useHouseSearchChecklist.ts` | 위 저장을 react-query로 다룬다 |
| `frontend/src/features/housingApplication/components/ActiveApplicationCard.tsx` | 다음 할 일 상자 → 할 일 화면 |
| `frontend/src/features/housingApplication/queryKeys.ts` | 체크 목록 키 |
| `frontend/src/features/multipleApplication/cardBar.ts` | `getReleaseDateText` 추가 |
| `docs/plan/frontend/…`, 이 문서 | 계획서·결과 문서 |

## 3. 코드

### 화면 7가지를 3가지로 줄였다 (11/16 결정)

티켓과 시안은 상태 7가지를 모두 화면으로 그렸다. 상태마다 「그 화면에서만 할 수 있는 일」을 세어 보니 셋뿐이었다.

| 상태(`guide`) | 화면에만 있는 것 | 결정 |
| --- | --- | --- |
| `SUBMIT_DOCUMENTS` | 준비한 서류 막대, 서류 체크 입구, 제출 버튼 둘 | 화면 |
| `SELECT_HOUSE_AND_CONTRACT` | 동호 선택 + 계약 두 줄, 계약 서류 막대 | 화면 |
| `SEARCH_HOUSE` | 세 단계 체크리스트, 지원 한도·조건 보기 | 화면 |
| `WAIT_DOC_TARGET_ANNOUNCE` | 「결과 알려 주기」 버튼 하나 | 안 넘어감 |
| `WAIT_RESULT_ANNOUNCE` | 「제출 기록 취소」 링크 하나 | 안 넘어감 |
| `WAIT_RESERVE_TURN` | 없음 | 안 넘어감 |
| `REGISTER_STATUS` | 「진행 단계 등록하기」 버튼 하나 | 지금처럼 ⋮ 메뉴 |

기다리기 셋에서 할 수 있는 일은 모두 상태 바꾸기이고, 그건 카드 ⋮ 메뉴가 이미 같은 팝오버로 한다. 화면을 하나 더 거쳐 같은 일을 하게 두지 않았다. 안 넘어가는 상자는 `Pressable` 대신 `View`로 그린다. `accessible={false}`·`focusable={false}`로는 웹에서 `tabindex`가 남아 키보드 초점이 빈 상자에 멈췄다.

### 기한 줄에서 D-n을 빼고 상자 밖으로 뺐다

신청 상세 카드는 「마감 10.30 (D-7)」을 한 줄에 쓴다. 할 일 화면은 오른쪽 칩이 이미 「마감 D-7」을 보여 줘서 본문이 같은 말을 두 번 하게 된다. 그래서 `getNowTaskDueText`를 새로 두고 본문은 「10.30 (금) 16:00 마감」만 쓴다.

### 물색형 체크는 기기에 저장한다

B17은 「저장하지 않고 조회할 때마다 계산한다」이고, 명세의 「공고 할 일 완료 체크 저장(`PROCEDURE`)」은 담당 티켓이 미정이다. 올릴 API가 없어 `src/storage/deviceStorage.ts`에 `task.check.{applicationId}` 키로 둔다. API가 생기면 `readChecklist`·`writeChecklist` 두 함수만 갈아 끼운다.

저장소를 react-query로 다룬다. effect에서 `setState`를 하면 이 저장소의 lint 규칙(`react-hooks/set-state-in-effect`)에 걸린다. 체크를 뒤집을 때는 그려질 때의 값이 아니라 캐시의 최신 값에서 뒤집는다. 연달아 누르면 뒤 누름이 앞 결과를 보지 못해 체크 하나가 덮이는 것을 웹에서 확인하고 고쳤다.

### 「공고문에서 확인하기 ›」는 공고문을 연다

처음에는 「공고 원문에서 확인 · 공고 원문 보기 ›」 두 토막으로 두고 공고 상세 공고 정보 탭으로 보냈다. 11/16에 링크 하나로 줄이고, 공고 상세의 「공고문 보기」와 같이 공고문 뷰어(`/documents/[documentId]`, A14 `noticeFileId`)를 바로 열게 바꿨다. 공고문 파일이 없으면 기관 게시글을 열고, 둘 다 없으면 링크를 달지 않고 「공고문에서 확인」 글자만 둔다. 누르면 엉뚱한 곳으로 가는 링크보다 글자가 낫다.

### 제출 전 확인 창

서류를 내면 다른 공고 신청이 막히는 기록(B15 안내가 있는 기록)에서만 「제출하러 가기」 앞에 뜬다. 막아서는 창이 아니라 알려 주는 창이라 그대로 넘어갈 수 있고, 「자세히 보기 ›」는 신청 관리 목록과 같은 중복신청 안내 시트를 연다. 날짜는 `getReleaseDateText`로 B15 `releaseDate`에서 만든다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npx prettier --check .` | 성공 |
| `npm test -- --ci` | 성공. 108 스위트 1195개. 이번에 더한 테스트 22개 |
| 웹 목: 진행 중 탭 카드 5개의 상자를 DOM으로 확인 | 서류 제출·물색형·상태 모름만 `role="button"`, 기다리기 둘은 `div`에 `tabindex` 없음 |
| 웹 목: 서류 제출 상태 화면 | 마감 D-7 칩, 「10.30 (금) 16:00 마감 · 청약플러스 온라인 제출」, 준비한 서류 2/5 막대, 이후 할 일 3줄, 하단 버튼 둘 |
| 웹 목: 당첨 상태 화면(목 기록 상태를 바꿔 확인) | 상자가 동호 선택·계약 두 줄과 계약 서류 0/2를 담고, 이후 할 일 타임라인이 없다 |
| 웹 목: 물색형 체크리스트 | 세 줄 체크, 체크한 줄은 흐려진다. 두 줄을 연달아 눌러도 둘 다 저장된다(`localStorage`에서 확인) |
| 웹 목: 제출 전 확인 창 | 「서류를 제출하면 12월 14일 발표 전까지 …」가 뜨고, 「자세히 보기」가 안내 시트를 연다 |
| 웹 목: 「공고문에서 확인하기 ›」 | `/documents/DOC-…`로 가서 공고문 뷰어가 열린다(1 / 29쪽) |

- 생략·실행 불가 항목과 이유: 실기기(Android) 확인을 하지 못했다. 작업 중 기기 연결이 끊겨 `adb`가 잡지 못했다. 웹 목 화면으로만 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`에서 브랜치를 만들었다. push 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「상태별 모습 7가지」 → 3가지만 만들었다(위 11/16 결정). 티켓 본문에도 옮겨 적는다
  - 「가운데 제목 「할 일」」 → 공용 `TopBar`의 제목이 왼쪽 정렬이다. 이 화면만 바꾸면 다른 화면과 어긋나고, `TopBar`를 바꾸면 앱 전체가 바뀌어 이 티켓에서 멈췄다
- 남은 작업·위험
  - 서류 체크 화면의 제출 전 확인 창: 그 화면에는 아직 「제출하러 가기」 버튼이 없어 넣지 않았다. 버튼을 다는 것은 다른 티켓이 맡은 화면을 바꾸는 일이다
  - 물색형 체크가 기기에만 남는다. 폰을 바꾸면 사라진다
  - Figma 보드(`2634:3865`)가 아직 「검토 중 (11/15)」이다. 쓰지 않기로 한 A·B·D·F 프레임을 지울지 정하고 확정으로 올려야 한다
  - 당첨·물색형 화면의 날짜는 목 데이터에 기한이 없어 「공고문에서 확인」으로 보인다. 실제 공고 데이터로 다시 봐야 한다
- 전달 상태: 커밋 5개(`2c4c2f19`·`2a179d19`·`74ab28c7`·`ed8d11c2`·`5b3b3442`). push·MR 전이다
