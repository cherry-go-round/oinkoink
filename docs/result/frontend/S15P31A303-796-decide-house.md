# S15P31A303-796 — [FE][NTC·APP] 공고 상세에서 신청할 주택 정하고 상태 보기

## 1. 머리말

- 티켓: [S15P31A303-796](https://ssafy.atlassian.net/browse/S15P31A303-796)
- 브랜치: `feat/S15P31A303-796-decide-house`
- 계획서: [S15P31A303-796-decide-house.md](../../plan/frontend/S15P31A303-796-decide-house.md)
- 한 줄 요약: 11/13·11/14 확정 시안의 「이 주택으로 정하기 → 신청할 주택」 흐름을 문구·화면·움직임까지 코드에 넣었다. 상태 칩·시작 메뉴·신청 전 시트는 선행 조건이 끝나지 않아 뺐다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `features/houseLike/likeEntry.ts` | 띠·팝업·찜 직후 시트 문구를 확정본으로, `DECIDE_HOUSE_LABEL` 추가 |
| `features/houseLike/savedHouseSheet.ts` (새 파일) | 정하기 완료 시트의 「다음에 할 일」 계산(`getSavedHouseNextStep`)과 접수 글자(`getSavedHouseReceiptText`) |
| `features/houseLike/components/SavedHouseSheet.tsx` | 「저장했어요」 시트를 확정 시안 `2368:5446`대로 다시 씀. 막으로 닫기와 글자 버튼을 나눔 |
| `features/houseLike/components/HouseLikedSheet.tsx` | 하트 원 제거, 개수별 문구 |
| `features/houseLike/components/HouseLikeEntry.tsx` | 「신청할 주택」 상자를 목록 위 `slot`으로, 제외 확인, 찜 1개 팝업에서 정하기 |
| `features/houseLike/components/WorldCupNeedMoreDialog.tsx` | 찜 1개에 글자 버튼 「이 주택으로 정하기」 |
| `features/houseLike/hooks/useHasApplicationRecord.ts` (새 파일) | B2 `scope=ACTIVE`로 이 공고의 진행 중 신청 기록 확인 |
| `features/houseLike/screens/LifestyleCompareScreen.tsx` (시트에서 옮김) | 생활환경 비교를 페이지로 |
| `src/app/announcements/[id]/lifestyle-compare.tsx` (새 파일)·`app/_layout.tsx` | 생활환경 비교 경로와 오른쪽에서 밀어 들어오는 전환 |
| `features/houseLike/screens/WorldCupScreen.tsx` | 결승 버튼 문구, 확정 메모 ③④⑧의 움직임, 생활환경 비교 열기 |
| `features/houseLike/navigation.ts` | `openLifestyleCompare`·`openSavedHouseNextStep` |
| `features/noticeDetail/labels.ts` | 하단 버튼 글자(`NOTICE_FILE_BUTTON_LABEL`·`getNoticeApplyButtonLabel`) |
| `features/noticeDetail/components/DetailBottomBar.tsx`·`screens/NoticeDetailScreen.tsx` | 하단 버튼을 공고문·기관 사이트로 |
| `features/noticeDetail/components/housing/RecruitUnitCard.tsx`·`housingTabList.ts` | 카드 「저장됨」 띠와 저장 주택 우선 정렬 제거, `useSavedRecruitUnit` 삭제 |
| `features/noticeDetail/components/housing/HousingTab.tsx` | (11/15 추가) 단지가 1개면 「목록 \| 지도」 없이 목록만 |

커밋 아홉 개(계획서 포함)로 나눴다. 아래 해시는 11/15 rebase 전 값이다.

| 커밋 | 내용 |
| --- | --- |
| `fa81628b` | 「저장」 문구를 「신청할 주택」으로 |
| `2875ab7e` | 정하기 완료 시트 3종·생활환경 비교 페이지와 확정 시안 움직임 |
| `dd58345f` | 월드컵 시작 화면 참가 주택 줄 등장 움직임 |
| `86bb9110` | 신청할 주택 상자를 목록 위로, 카드 띠 없애기 |
| `2e8acec8` | 신청할 주택을 목록 맨 앞으로 올리던 정렬 없애기 |
| `3fb6f1b1` | 찜 1개 팝업에서 바로 신청할 주택 정하기 |
| `7091c3f1` | 공고 상세 하단 버튼을 공고문·기관 사이트로 정리 |
| (11/15) | 단지가 1개인 공고는 「목록 \| 지도」 없이 목록만 |

## 3. 코드

### 정하기 완료 시트는 접수 상태로만 갈린다

세 모습(`2368:5446`·`2399:2`·`2399:65`)의 차이는 「다음에 할 일」 첫 줄뿐이라, 화면을 셋 만들지 않고 `getSavedHouseNextStep(receipt, hasApplyUrl)`이 한 줄을 고르게 했다. 접수 중은 공급기관 페이지(앱 밖, `↗`), 접수 전은 이 공고의 일정 탭, 마감은 신청 기록 등록이다. 접수 중인데 `applyUrl`이 없으면 첫 줄을 두지 않는다. 둘째 줄 「신청 관리에서 보기」는 세 경우 모두 같다.

### 생활환경 비교는 시트가 아니라 페이지

시트가 화면을 거의 다 덮고도 안에서 또 스크롤돼 꼴이 맞지 않았다. 페이지로 바꾸니 Dim·손잡이·시트 안쪽 여백이 빠져 375×812에 11줄이 스크롤 없이 들어간다. 뒤로 가면 대결 화면이 스택에 그대로 남아 대진·회차를 다시 그리지 않는다. 가장자리 쓸어서 닫기는 `gestureEnabled` 기본값(iOS)과 OS 뒤로 가기(Android)가 맡는다.

### 찜 1개에서 바로 정하기

확정 시안에 「이 주택으로 정하기」가 있는 자리는 결승 버튼과 찜 1개 가운데 팝업(`2391:2`) 둘뿐이라 거기까지만 만들었다. 계획서에 적었던 「F2 선행 호출」은 필요 없었다 — 팝업에 보이는 주택은 이미 찜한 그 하나라 409 `HOUSE_NOT_LIKED`가 날 수 없고 F4만 부르면 된다. 같은 이유로 「이미 정한 주택이 있으면 교체 확인」도 도달할 수 없다. 정한 주택이 있으면 띠 대신 상자가 뜨고, 띠가 없으면 이 팝업이 열리지 않는다.

F4 뒤 찜(F1)을 다시 받으면 그 자리가 상자로 바뀌어 시트까지 같이 사라진다. 그래서 정한 직후에는 띠 자리가 시트만 들고 있다가, 닫으면 상자 자리가 이어받게 했다.

### 신청 기록이 있는 공고에서는 정하기를 숨긴다

B2 `scope=ACTIVE`(`listActiveRecords`)로 이 공고의 진행 중 기록을 찾아, 있으면 결승 버튼과 팝업 글자 버튼을 둘 다 두지 않는다. 찜과 비교는 그대로다. 아직 받지 못했으면 숨기지 않는다 — 막는 쪽이 더 나쁜 실패다.

### 시트를 막으로 닫으면 화면을 옮기지 않는다

`SavedHouseSheet`가 글자 버튼 「다른 공고 더 둘러보기」와 막·뒤로 가기를 같은 콜백으로 받고 있어, 시트를 그냥 닫아도 공고 목록으로 튕겼다. `onDismiss`를 나눴고 결승 화면도 함께 고쳐졌다.

### 하단 버튼

확정 메모 ⑦대로 왼쪽은 공고문 PDF(「공고문 보기」), 오른쪽은 기관 사이트다. 가는 곳(A14 `applyUrl`)은 세 경우 모두 같고 글자만 접수 상태로 갈린다 — 접수 중 「신청하러 가기 ↗」, 그 밖 「LH에서 보기 ↗」. 기관 코드를 모르면 「공급기관에서 보기 ↗」다. URL이 없을 때 누르지 못하게 하는 기존 정책은 그대로 뒀다.

### 단지가 1개인 공고 (11/15 추가)

단지가 1개면 지도에 핀 하나뿐이고 위치는 주택 상세에 있어, `list.totalCount < 2`면 `HousingViewSwitch`를 그리지 않고 목록만 보인다. 신청 구분을 바꿔 단지가 1개가 되면 지도를 보던 중이었어도 목록으로 돌아간다(`shownView`).

주택형까지 1개인 공고에서 월드컵 띠를 숨기는 것도 Figma에 그렸다가 뺐다. 이 티켓의 「이 주택으로 정하기」는 결승과 찜 1개 팝업에만 있고 팝업은 띠로만 열려서, 띠를 숨기면 그런 공고에서 신청할 주택을 정할 길이 없어진다. 정하는 길을 설계한 뒤 다시 보기로 했고(11/15 사용자 결정), Figma 05-2 주택 탭 확정 메모에도 「보류」로 적었다.

### Figma를 고친 곳

11/14에 「코드 유지」로 정한 세 가지(글자 16/14, 평 표기 「9평」, 「지하철역 1km 밖」)와, 코드가 만들 수 없는 표기를 시안에서 고쳤다.

- 월드컵 띠 설명 7곳과 확정 메모 2곳: 「찜한 주택 중 가장 마음에 드는 곳을 골라보세요.」 → 「찜한 주택을 둘씩 비교해 보세요.」
- 찜 2개 이상 시트(`1776:522`): 제목·설명·버튼 둘을 확정 문구로, 하트 원 삭제
- 월드컵 참가 줄 지역 5곳: F1 `regionLabel`에 동이 없어 「강동구 고덕동」 → 「강동구」

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 성공(경고 없음) |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npm test -- --ci` | 성공, 101 스위트 1086건 |
| 웹 목 — 찜 1개 팝업, 찜 직후 시트, 결승, 주택 탭 상자, 제외 확인 창 | 시안과 한 줄씩 대조해 일치 |
| 웹 목 — 찜 1개 팝업 「이 주택으로 정하기」 → 완료 시트 → 막으로 닫기 → 목록 위 「신청할 주택」 상자 | `lh-jeju-youth-purchase`에서 끝까지 이어짐 |
| 웹 목 — 신청 기록이 있는 공고에서 정하기 입구 숨김 | `mock-notice-youth-jeonse`에서 「하나 더 찜하기」만 남음 |
| 웹 목 — 생활환경 비교 페이지 | 375×812에서 스크롤 없이 11줄, 뒤로 가면 대진·회차 유지 |
| 웹 목 — 하단 버튼 | 접수 중 공고에서 「공고문 보기」·「신청하러 가기 ↗」 |
| 브라우저 콘솔 | 앱 오류 없음 |
| (11/15) `npm run lint`·`format:check`·`typecheck`·`npm test -- --ci` | 깨끗한 임시 worktree에서 모두 성공, 101 스위트 1087건 |
| (11/15) 웹 목 — 단지 1개 공고 | 임시 worktree에서 목 모집단위를 다산역 1개로 바꿔(커밋 안 함) `gh-dasan-happy` 확인: 「목록 \| 지도」 없음, 카드 한 장, 월드컵 띠 보임 |

검사는 모두 중복 파일이 없는 깨끗한 worktree에서 돌렸다. 작업 트리에는 사용자의 미추적 사본(`… 2.tsx` 등)이 있어 `tsc`가 그 파일들에서 멈춘다.

- 생략·실행 불가 항목과 이유:
  - 정하기 완료 시트의 **접수 전·마감 2종**과 하단 버튼의 **「LH에서 보기 ↗」**: 공고 상세 목업(`findMockSummary`)이 공고 id와 상관없이 접수 중인 제주 공고를 돌려줘 웹에서 그 상태를 만들 수 없다. 두 경우 모두 단위 테스트로만 확인했다(`savedHouseSheet.test.ts`, `labels.test.ts`).
  - **찜 0개 팝업**: 목업이 이 공고에 찜 하나(수원광교)를 이미 깔아 둬 웹에서 0개를 만들기 어려웠다. 문구는 단위 테스트로만 확인했다(`likeEntry.test.ts`).
  - 실기기·시뮬레이터 확인(가장자리 쓸어서 닫기, 화면 전환 체감): 하지 않았다. 웹에는 `gestureEnabled`가 없다.
  - `npx expo export --platform android`: push 직전에 한 번 돌린다(아직 안 돌림).
- 최신 기준 브랜치 반영 여부: 아직 rebase하지 않았다. push 전에 `git fetch origin` · `git rebase origin/develop` 뒤 다섯 검사를 한 번 더 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: **「신청 관리 상태 칩·시작 메뉴·신청 전 시트」**. 선행 조건 둘이 끝나지 않았다 — 칩이 가리킬 신청 관리 「신청 전」 탭은 티켓 [S15P31A303-795](https://ssafy.atlassian.net/browse/S15P31A303-795)에서 생기고, 판단 규칙은 명세 결정 75 개정이 선행이다. Figma 보드 `2483:1600`도 「검토 중 (11/14)」로 남아 있다. 계획서 열린 질문 2에서 795 뒤로 미루기로 했다.
- 남은 작업·위험:
  - 그 보드에서 **하단 버튼(⑦)만** 가져왔다. 확정이 아니라 검토 중이므로, 칩을 붙일 때 ⑦도 함께 다시 볼 수 있다.
  - 「신청할 주택」 상자는 신청 기록이 생겨도 그대로 보인다. F1 `saved`는 기록과 무관하고, 확정 메모도 상자를 숨기라고 하지 않는다. 795에서 신청 관리가 붙으면 다시 본다.
  - 구 시안(「이전 버전」·「작업 중」으로 표시된 틀) 여섯 곳에 옛 한 줄 띠 「찜한 주택 4개로 이상형 월드컵 하기」가 남아 있다. 확정 띠는 두 줄이라 글자 노드를 새로 만들어야 하는데, Figma에 Pretendard가 없어 플러그인으로 글자를 만들 수 없다.
  - 주택형이 1개인 공고에서 찜 1개 팝업의 「하나 더 찜하기」는 누를 수 없는 버튼이 된다(찜할 주택형이 더 없음). 띠 숨김과 함께 보류했다.
- 전달 상태: 커밋 아홉 개를 `feat/S15P31A303-796-decide-house`에 올렸고 **push·MR 전**이다. push와 MR은 따로 허락을 받는다.
