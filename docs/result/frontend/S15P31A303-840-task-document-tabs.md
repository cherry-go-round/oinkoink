# S15P31A303-840 — 할 일 화면 할 일·서류 탭과 서류 제출 완료 표시

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-840
- 브랜치: `feat/S15P31A303-840-task-document-tabs`
- 계획서: [S15P31A303-840-task-document-tabs.md](../../plan/frontend/S15P31A303-840-task-document-tabs.md)
- 한 줄 요약: 할 일 화면에 「할 일 | 서류」 탭을 두고 서류 체크리스트를 서류 탭으로 합쳤다. 「제출했어요」 뒤에는 카드·진행 막대·할 일 화면이 「서류 제출 완료」로 보이고, 카드 다음 할 일은 B2 `nextTaskGuide`(-837)로 정한다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `housingApplication/screens/NextTaskScreen.tsx` | 머리(상태 배지 + 공고명), 중복 경고 바(탭 위), 「할 일 \| 서류」 탭, 탭별 스크롤, 「제출 기록 취소」 링크, 제출·취소 토스트 |
| `housingApplication/components/TaskTabs.tsx` (새) | 두 칸 탭. 신청 관리 세 탭과 같은 모양, 밑줄이 미끄러진다 |
| `housingApplication/components/NowTaskBox.tsx` | 할 일 하나만(이름·마감 줄·방법 줄). 여러 줄·체크·서류 줄·링크 제거 |
| `housingApplication/nextTaskScreen.ts` | `pickNowTask`(당첨: 기한 안 지난 가장 앞, 물색형: 주택 물색), `getUpcomingTasks`(상자 뒤 할 일 + 나머지, 지난·끝난·지난 서류 제출 제외), `getMethodLine`. 다중 줄·안내 문구 함수 제거 |
| `housingApplication/components/UpcomingTaskList.tsx` | 점·선을 공고 상세 일정 탭 예정 단계와 같게 |
| `housingApplication/nextTask.ts` · `types.ts` · `api.ts` · `mocks.ts` | B2 `nextTaskGuide`를 받아 카드 다음 할 일 이름을 정한다. 안내 코드가 다른 일을 가리키면 B2 `nextSchedule` 기한을 숨긴다 |
| `housingApplication/cardText.ts` | `isDocumentSubmittedShown`·`getStatusBadgeLabel`(「서류 제출 완료」) |
| `housingApplication/components/ActiveApplicationCard.tsx` · `StatusSteps.tsx` | 배지·진행 막대 칸 「서류 제출 완료」, 서류 준비 수는 다음 할 일이 서류 제출일 때만 |
| `documentCheck/components/DocumentChecklistPanel.tsx` (새) | 옛 서류 체크리스트 본문을 서류 탭으로. 한 목록·마이데이터 맨 아래·구분선 없음·체크 칸 가운데·「해당하는 경우 제출 · n개」 접기·펼치기 |
| `documentCheck/checklist.ts` | 서류 줄 설명(일반 문장 대신 출처), `sortDocumentsForList` |
| `documentCheck/screens/DocumentDetailScreen.tsx` · `hooks/usePrepareDocument.ts` | 「마이데이터로 대체」 버튼(안 1), 대체한 서류는 「마이데이터로 대체함」 하나 |
| `app/applications/[applicationId]/documents.tsx` · `tasks.tsx` | 옛 서류 체크 주소 → `tasks?tab=documents`, `tab` 매개변수 |
| `schedule/scheduleRows.ts` · `ApplicationDetailScreen.tsx` | 서류 제출 일정·신청 상세 서류 입구 → 서류 탭 |
| `components/ProgressEditMenu.tsx` · `housingApplication/components/SavedHouseMenu.tsx` | 종료 기록 팝오버의 「현재 상태 모름」 제거. 두 팝오버가 열고 닫힐 때 움직인다(`hooks/usePopoverMotion.ts`, 새) |
| `housingApplication/screens/ApplicationListScreen.tsx` · `components/ApplicationTabs.tsx` | 신청 관리 세 탭 움직임: 밑줄 미끄러짐, 내용 페이드, 탭을 바꾸면 맨 위부터, 종료·삭제한 카드가 빠지는 움직임(`components/LeavingView.tsx`·`hooks/useLeavingItems.ts`, 새), 빈 화면 페이드, 진행 막대 칸 채움 |
| `housingApplication/hooks/useHousingApplications.ts` | `terminate`에 저장 결과 콜백(빠진 카드를 실패하면 되돌린다) |
| 지운 파일 | `DocumentChecklistScreen.tsx`, `DocumentPreviewSection.tsx`, `DocumentStateSheet.tsx`, `useHouseSearchChecklist.ts`, `houseSearchChecklist.ts`(+테스트) |

## 3. 코드

- **서류 탭은 그 단계 서류만.** 다음 단계 미리 보기(`DocumentPreviewSection`)와 그 조회(B20 `stage`)를 뺐다(11/16 「각 화면은 그 단계 서류만」). 준비 상태 칩과 그 시트(`DocumentStateSheet`)는 칩을 없애면서 들어올 곳이 없어져 지웠다. 마이데이터 대체는 서류 상세에서 고른다(안 1).
- **해당자 서류.** 서버는 필수·해당자만 내린다(-638). 「해당하는 경우 제출 · n개」 한 칸을 기본으로 접고, 펼치면 조건 묶음(`groupConditionalDocuments`)을 차례로 보인다. 체크하면 지금처럼 준비 수에 더해진다.
- **서류 줄 설명.** 서버가 원문 조건이 없을 때 넣는 일반 문장 두 개는 정보가 없어 출처 이름(「주민센터·정부24 발급」)으로 바꾸고, 원문 조건이 있으면 그대로 쓴다. 여러 사람이면 대상 이름을 앞에 붙인다.
- **지금 할 일 하나.** B17은 당첨이면 동호 선택·계약을 모두 지금 할 일로 내린다. 완료 기록이 없어 날짜로 고른다: 기한이 안 지난 것 중 가장 앞, 모두 지났으면 마지막. 물색형은 날짜가 없어 늘 주택 물색이다. 물색형 체크리스트(기기 저장)는 화면에서 빠져 코드를 지웠다.
- **방법 줄.** 실서버에서 마감 줄이 길던 원인은 `methodText`(AI 추출 「방법 원문 요약」)를 마감 줄에 이었기 때문이다. 마감 줄에서 떼어 「제출 방법 · …」 한 줄(말줄임)로 둔다.
- **서류 제출 완료.** 진행 단계 값은 서류제출 대상 그대로이고, 「서류제출 대상 + 안내 `WAIT_RESULT_ANNOUNCE`」를 「서류 제출 완료」로 보인다. B2에는 제출 기록이 없어 안내 코드로 안다. 할 일 화면은 B17 `guide`, 카드·진행 막대는 B2 `nextTaskGuide`를 본다. 제출 뒤 할 일 화면은 시안 ④처럼 탭 없이 할 일만 보인다.
- **카드 문구.** 안내 코드가 있으면 코드별 이름, 없으면(배포 전 서버) 지금처럼 상태로 정한다. 신청 완료는 둘 다 「결과 발표 기다리기」로 11/16에 정한 카드 말을 지켰다. 「제출했어요」 뒤·당첨 먼저 공고의 당첨 뒤에는 B2 `nextSchedule`이 다른 일의 날짜일 수 있어 기한을 숨긴다.
- **움직임.** 계획서는 reanimated로 적었지만 이 화면들(진행 막대 등)이 이미 쓰는 RN `Animated` + `useReduceMotion`, 공용 `FadeInView`, `LayoutAnimation`(홈 달력과 같은 방식)으로 맞췄다. 「바뀌면 페이드」는 `hooks/useChangeFade.ts`로 모았다. 「동작 줄이기」면 모두 바로 바뀐다. Figma 08 진행 중 확정 주석과의 대조는 아래 표와 같다.

| 주석 | 시안 | 코드 |
| --- | --- | --- |
| ① 탭 전환 | 밑줄 200ms ease-out, 내용 150ms 교차 페이드, 탭마다 스크롤 기억 | 같음(내용은 새 탭이 150ms 페이드 인) |
| ② 서류 체크 | 체크 칸 채움 120ms + 0.9→1 160ms, 요약 막대 250ms, 탭 숫자 즉시, 실패 시 되돌림·토스트 | 0.9→1 160ms·막대 250ms·숫자 즉시·되돌림 토스트. 채움 120ms는 바로 채운다 |
| ③ 해당하는 경우 제출 | 높이 220ms, 화살표 180° 200ms, 묶음 40ms 간격 150ms 페이드, 접을 땐 높이만 | 높이 220ms(`LayoutAnimation`, 앱만·웹은 바로), 화살표 200ms, 묶음은 높이 뒤 40ms 간격 페이드(공용 `FadeInView` 200ms) |
| ④ 「제출했어요」/취소 | 상자 글자·배지 150ms 교차 페이드, 하단 버튼 줄 200ms 아래로, 「제출 기록 취소」 페이드 인, 토스트 | 같음(배지·상자 150ms, 버튼 줄 200ms, 취소 링크 `FadeInView`, 토스트 두 가지) |
| ⑤ 카드로 돌아옴 | 카드 다음 할 일·막대 칸 이름 250ms 교차 페이드 | 카드 배지·다음 할 일 글자 250ms 페이드. 진행 막대 칸 이름은 바로 바뀐다 |
| 마이데이터 | 저장 중 버튼 잠금, 돌아오면 칩 페이드 인, 토스트 | 저장 중 잠금, 칩 `FadeInView`. 토스트는 없음 |

- **신청 관리 세 탭 움직임.** 사용자 확인(11/16 「신청 관리 페이지 내 애니메이션이 전부 없다」)으로 Figma 08 「APP-02 신청 관리 세 탭 · 확정」 섹션(`2478:2638`)에 주석 ①~⑤를 새로 달고 코드에 넣었다.

| 주석 | 시안 | 코드 |
| --- | --- | --- |
| ① 세 탭 전환 | 밑줄 200ms ease-out, 내용 150ms 페이드 인, 목록은 맨 위부터 | 같음(`ApplicationTabs` 밑줄, `useChangeFade`, `ScrollView key={tab}`) |
| ② ⋮·진행 단계 수정 팝오버 | 열 때 opacity 0→1·scale 0.96→1 150ms ease-out(붙은 모서리에서), 닫을 때 120ms 페이드 아웃 뒤 동작 | 같음(`usePopoverMotion`, `transformOrigin`). 홈·종료 기록의 같은 팝오버도 함께 움직인다 |
| ③ 카드가 빠질 때 | 160ms 페이드 아웃 → 높이 220ms 접기, 실패 시 150ms로 돌아옴, 빈 화면 페이드 | 페이드 160ms(`LeavingView`), 접기·되돌림은 `LayoutAnimation`(앱만·웹은 바로), 빈 화면은 `FadeInView` 200ms(앱 공통 「들어옴」) |
| ④ 진행 단계 바꾸기 | 배지·다음 할 일 글자 250ms 페이드 인, 막대 새 칸 250ms ease-out 채움, 뒤로 돌리면 바로 비움 | 같음(목록 카드에 `isStepFillAnimated`) |
| ⑤ 확인 팝업·시트·토스트 | 공통 그대로 | 바꾸지 않음 |

- **시안 숫자 대조.** Figma 확정 프레임(`2829:6894`·`2844:8271`·`2829:6963`)의 글자 크기·굵기·색과 상자 값을 읽어 맞췄다: 공고명 20 Bold, 「지금 할 일」 12 Bold 남색, 상자 여백 20·줄 사이 8·모서리 20, 마감 칩 11 Bold·연분홍 바탕·모서리 6·여백 2/6, 마감·방법 줄 12 Regular, 이후 할 일 이름 14 Medium, 「공고 전체 일정 보기」 14 Bold, 조건 묶음 제목 14 Bold, 「제출 기록 취소」 13 Bold 밑줄, 서류 요약 「제출 마감 … · 제출 방법」. 웹 목 화면에서 계산된 값(글자 크기·색, 상자 모서리·여백, 칩 바탕)을 읽어 같은 것을 확인했다.
- **탭과 스크롤.** 두 탭을 같이 그려 두고 고른 탭만 보여(`display: none`) 탭마다 스크롤 위치를 기억한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과(경고·오류 없음) |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 108개 묶음, 1213개 통과(시안 대조 보완 뒤 다시 실행해도 같음). 첫 실행 끝에 「worker process has failed to exit gracefully」 안내가 한 줄 나왔다(실패 아님) |
| 웹 목 화면(`expo start --web --port 8086`, 목 모드) | 진행 중 카드 → 할 일(서류 제출): 배지·공고명·탭·지금 할 일·방법 줄·이후 할 일 확인. 서류 탭: 한 목록·마이데이터 맨 아래·「해당하는 경우 제출 · 10개」 펼치기 확인. 「제출했어요」 → 배지 「서류 제출 완료」, 탭 사라짐, 「결과 발표 기다리기」, 「제출 기록 취소」, 토스트. 목록 카드 배지·진행 막대 칸·다음 할 일 「결과 발표 기다리기」 확인. 신청 관리 세 탭: 탭을 누르면 밑줄 `translateX`가 중간값을 거쳐 옮겨지고 내용 opacity가 0에서 1로 오는 것, 진행 단계 수정 팝오버가 열리고 「미선정」을 고르면 팝오버가 사라진 뒤 카드가 빠져 5장 → 4장이 되는 것을 확인(브라우저 창이 가려져 프레임이 느려 정확한 ms는 재지 못함). 물색형 할 일 확인. 옛 주소 `/applications/mock-record-1/documents` → `tasks?tab=documents`. 서류 상세: 대체한 서류 「마이데이터로 대체함」, 체크를 풀면 「마이데이터로 대체 \| 준비 완료로 표시」, 대체 저장 뒤 서류 탭에 칩 |

- 생략·실행 불가 항목과 이유:
  - 당첨 할 일 화면은 목 데이터에 당첨 기록이 없고, 상태를 바꾸는 중 앱이 시작 화면으로 돌아가 웹에서 보지 못했다. `pickNowTask`·`getUpcomingTasks` 단위 테스트로만 확인했다.
  - 실기기·「동작 줄이기」 켠 상태는 확인하지 못했다.
- 최신 기준 브랜치 반영 여부: 브랜치는 `f64db2c2`(develop, -837 머지)에서 땄다. 그 뒤 develop에 -838(QA 계정, 백엔드·문서) 커밋이 더 들어왔다. 커밋 뒤 `git rebase origin/develop`으로 반영하고 다시 검사할 예정이다.

## 5. 남은 것·위험

- 미충족 완료 기준(움직임·시안 중 다르게 둔 것):
  - 「마이데이터로 대체했어요」 토스트는 넣지 않았다. 서류 상세에서 뒤로 가며 할 일 화면에 메시지를 넘길 길이 없어서다.
  - 체크 칸 채움 120ms와 진행 막대 칸 이름 페이드는 넣지 않았다(바로 바뀐다).
  - 「해당하는 경우 제출」 높이 움직임과 신청 관리 카드 높이 접기는 `LayoutAnimation`이라 앱에서만 움직이고 웹은 바로 바뀐다.
  - 신청 관리 빈 화면은 주석의 150ms가 아니라 앱 공통 `FadeInView` 200ms로 두었다(Figma 주석도 200ms로 고쳤다).
  - 이후 할 일 점·선은 시안 프레임(점 8·#C7CDD6, 선 2·#E1E5EC)이 아니라 11/16 결정대로 공고 상세 일정 탭 코드(점 10·#E1E5EC, 선 2)와 같게 두었다.
  - 색은 토큰으로 썼다: 상자 바탕 `bgSubtle` #F7F8FA(시안 #F4F6F9), 마감 칩 `statusErrorBg` #FFF0F2(시안 #FBEEF0), 회색 칩 `divider` #E8EBF0(시안 #E9EDF3).
  - 공고명 20 Bold는 글자 스타일 표에 없어 22 Bold에서 크기·줄 높이만 바꿨다.
- 남은 작업·위험:
  - 주소로 바로 연 할 일 화면(웹 새로 고침·딥 링크)에서 뒤로 가기를 누르면 돌아갈 화면이 없어 개발 경고가 뜬다. 다른 화면의 `router.back()`과 같은 동작이다.
  - 신청 상세 화면과 그 안의 「기록 삭제」는 -821에서 없앤다. 일정 달력의 서류 제출이 아닌 줄은 아직 신청 상세로 간다(-821).
  - 물색형 할 일 체크(기기 저장)를 지웠다. 기기에 남아 있던 체크 값은 더 읽지 않는다.
- 전달 상태: 기능 커밋 3개(`db12f254`·`a34908eb`·`3e2ad497`) 완료. 시안 대조 보완·문서 커밋은 확인 대기. push·MR 전.
