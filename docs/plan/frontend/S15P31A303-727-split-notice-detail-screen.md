# S15P31A303-727 — 공고 상세 화면 컴포넌트 나누기

## 티켓·완료 기준

- 티켓: [S15P31A303-727](https://ssafy.atlassian.net/browse/S15P31A303-727)
- 브랜치: `refactor/S15P31A303-727-split-notice-detail-screen` (`origin/develop` 880b1ddc 기준)
- 완료 기준:
  - [ ] 화면 컴포넌트는 조립만 하고, 상태·데이터 로직은 `announcementDetail/hooks/`의 훅으로 나뉜다.
  - [ ] 다른 기능(`additionalQuestions`·`evidence`·`multipleApplication`)과 이어지는 부분이 각각 한 곳에 모인다.
  - [ ] 탭 이동, 판정 표시, 추가 질문, 근거 보기, 신청 유형 변경이 그대로 동작한다(웹에서 확인).
  - [ ] `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`가 통과한다.

## 왜 필요한가

`features/announcementDetail/screens/AnnouncementDetailScreen.tsx`가 843줄(스타일 744줄부터)이고, 컴포넌트 함수 하나에 hook 호출이 26회 있다. 공고 조회·판정·신청 유형 변경·추가 질문·근거 시트·중복신청 안내·탭 이동·mock 전환을 한 함수가 맡아, 한 부분을 고치려 해도 전체를 읽어야 한다. 패키지 구조를 외부에 보여 줄 예정(S15P31A303-588)이라 일별로 나눠 둔다.

## 확인한 사실 (97b99391)

- 「서버 데이터」 규칙의 동작은 모두 **이미 훅 안에 있고, 이 작업에서 그 훅들을 고치지 않는다.**
  - 받아 둔 값 먼저 보이기·유형 바뀔 때와 앱 복귀 때 다시 부르기·`getAnalysisRefetchInterval`·신청 유형 저장 뒤 `noticeKeys.all` 무효화: `hooks/useAnnouncementDetail.ts`(32·90·95행).
  - 직접 체크 저장 뒤 조건 무효화: `hooks/useDirectChecks.ts`. 추가 질문 답 저장 뒤 갱신: `additionalQuestions/hooks/useQuestionSheet.ts`.
  - 구역 위치 계산: `sectionScroll.ts`(순수 함수, 테스트 있음).
- 그래서 위험은 데이터 요청 쪽이 아니라 **화면 안의 상태를 옮길 때 생긴다.** 특히 탭·스크롤 계산(`handleScroll`·`handleTabPress`)은 안드로이드 관성 스크롤·웹 휠 스크롤·웹 `onLayout`(S15P31A303-616) 대응이 들어 있고, 안드로이드 관성 쪽은 웹에서 확인할 수 없다.
- 데이터 훅(`useNoticeLines`·`useHousingUnits` 등)을 하위 컴포넌트 안으로 옮기면, 공고 요약이 온 뒤에야 컴포넌트가 그려져 요청이 늦게 시작된다. 그래서 **데이터 훅 호출은 화면 맨 위(또는 화면이 부르는 훅)에 그대로 두고**, 하위 컴포넌트에는 결과만 넘긴다.
- 선례: `multipleApplication/evidence.tsx`의 `useMultipleApplicationEvidenceSheet`가 근거 시트 상태·`useFocusEffect`·시트 JSX를 한 훅에 모아 `sheet`를 돌려준다. 공고 상세의 근거 시트도 같은 모양으로 맞춘다.
- mock 판정 시나리오는 19개(`mocks.ts`의 `mockAnalysisScenarios`)다. mock 모드는 `EXPO_PUBLIC_USE_MOCK`이 `false`가 아니면 켜진다.

## 1. 지금 가진 상태·효과·핸들러를 일별로 묶은 표

| 묶음 | 지금 화면에 있는 것 | 옮길 곳 | 받는 값 → 돌려주는 값 |
| --- | --- | --- | --- |
| ① 데이터 조회 | `useAnnouncementDetail`, `useConditions`, `useRanking`, `useSelectionMethods`, `useNoticeInfo`, `useNoticeSchedule`, `useHousingUnits`, `useSavedRecruitUnit`, `useNoticeComplexes`, `useDirectChecks`, `scenario` state, `selectedMethod`·`noticeMethod` 계산 | **화면에 그대로** (호출 순서 유지) | — |
| ② 안내 문구(토스트) | `linkErrorMessage`·`shareMessage`·`questionMessage`·`likeMessage`·`directCheckMessage` state 5개, `toastMessage` 합치기, `hideToast`(`useCallback [hideDetailToast]`) | `hooks/useDetailToast.ts` | `detail.toastMessage`, `detail.hideToast` → `toastMessage`, `hideToast`, 문구별 setter 5개(React setter라 바뀌지 않음) |
| ③ 근거 시트 (`evidence`) | `evidenceSubject`·`isEvidenceSheetHidden` state, `useFocusEffect`(돌아오면 다시 보이기), `handleEvidencePress`, `handleEvidenceDocumentOpen`, `handleEvidenceNoticeOpen`, `EvidenceSheet` JSX(key 포함) | `hooks/useNoticeEvidenceSheet.tsx` | `noticeId`, 보는 유형의 `assessmentId`, 원문 열기 함수(요약이 없으면 `undefined`) → `openTargetEvidence(target)`, `openEvidenceSubject(subject)`, `sheet` |
| ④ 중복신청 안내 (`multipleApplication`) | `useNoticeLines`, `NoticeMultipleApplicationSection` JSX, `getEvidenceSubject`, `openApplicationDetail` | `hooks/useNoticeMultipleApplication.tsx` | `noticeId`, ③의 `openEvidenceSubject` → `section`(JSX). 요청은 지금처럼 화면이 그려질 때 바로 시작 |
| ⑤ 추가 질문 (`additionalQuestions`) | `useQuestionSheet`, `useAdditionalQuestions`, `filterTrackQuestions`로 만든 `trackQuestions`, `handleInputPress`(줄의 [입력하기]) | `hooks/useNoticeQuestions.tsx` | `noticeId`, 판정 완료 여부, `scenario`, 보는 유형, ②의 `setQuestionMessage` → `questionSheet`, `trackQuestions`, `openLinkActionQuestions(linkAction)` |
| ⑥ 탭·구역 이동 | `scrollRef`, `lastScrollYRef`, `visibleSection`·`pressedTab`·`sectionHeights`·`tabBodyTop`·`trackCardBottom`·`isStickyBarVisible`·`tabsTop`·`isTabsStuck`·`stickyBarHeight` state 9개, `activeTab`·`sectionTops` 계산, `handleScroll`, `updatePressedTab`, `handleSectionLayout`, `handleTabPress`, `handleScrollBeginDrag`, 위치 상수 7개 | `hooks/useSectionScroll.ts` | `hasStickyBar` → `scrollRef`, `activeTab`, `isTabsStuck`, `isStickyBarVisible`, 스크롤·탭 핸들러, `onLayout` 핸들러 5개(탭·탭 본문·구역·유형 카드·고정 바) |
| ⑦ 이동·외부 열기 | `handleBackPress`, `handleSharePress`, `handleNoticeOpenPress`, `handleNoticeFileOpen`, `handleLinkOpen`, `handleApplyPress`, `handleDocumentOpen`, `handleHousingUnitPress` | **화면에 그대로** (이벤트 연결이라 조립에 속함. React hook이 없어 훅으로 만들지 않음) | — |
| ⑧ 큰 JSX 덩어리 | 위 앱 바, 「내 분석」 내용(`resultArea`+`analysisTabContent`, 판정 상태별 분기), 아래 버튼 바 | `components/DetailTopBar.tsx`, `components/MyAnalysisSection.tsx`, `components/DetailBottomBar.tsx` | 표시할 값과 `on…` 콜백만 받음. 스타일은 쓰는 컴포넌트로 함께 옮김(값 그대로) |

남기는 JSX: 주택·일정·공고 정보 구역의 「불러오는 중/오류/내용」 3갈래(짧은 조립), mock 칩, 신청 유형 시트·조건 없음 확인 창, 고정 탭.

「다른 기능과 이어지는 부분이 한 곳」의 뜻: `evidence`는 ③, `multipleApplication`은 ④, `additionalQuestions`는 ⑤의 훅 파일 하나에 상태·핸들러·import가 모인다. `additionalQuestions`의 화면 조각 3개(입구 카드·시트·mock 묶음 칩)도 ⑤가 JSX로 돌려주고, 화면·`MyAnalysisSection`은 받은 것을 제자리에 놓기만 한다(구현 중 바꿈, 그래서 ⑤는 `.tsx`).

## 2. 나누는 단위와 순서

덩어리 하나를 옮길 때마다 `npm run typecheck`·`npm run lint -- --no-cache`·`npm test`를 돌리고, 로컬 웹(mock 모드)에서 아래 「확인」을 본 뒤 다음으로 간다. 위험이 낮은 것부터 한다.

| 순서 | 옮길 것 | 위험 | 확인(웹, mock) |
| --- | --- | --- | --- |
| 1 | ② `useDetailToast` | 낮음 | 공유 버튼 → 「앱에서만 공유할 수 있어요」 토스트가 뜨고 사라짐 |
| 2 | ③ `useNoticeEvidenceSheet` | 중간(돌아오면 다시 보이기) | 조건 줄 근거 → 시트, 원문 뷰어로 이동 → 뒤로 오면 시트 다시 보임, 시트의 「공고 원문」 |
| 3 | ④ `useNoticeMultipleApplication` | 낮음 | 중복신청 안내 줄 표시, 줄의 근거 → 시트, 줄의 버튼 → 신청 상세 이동 |
| 4 | ⑤ `useNoticeQuestions` | 중간 | 입구 카드 → 시트, 답 저장 뒤 카드·판정 갱신, 조건 줄 [입력하기], `allQuestions` 시나리오의 묶음 칩 |
| 5 | ⑧ `DetailTopBar`·`DetailBottomBar` | 낮음 | 뒤로 가기, 공유, 「공고 원문 보기」, 「신청하러 가기」, 토스트가 아래 바 위에 뜸 |
| 6 | ⑧ `MyAnalysisSection` | 중간(판정 상태 분기) | 시나리오 19개 전부 넘겨 보기: 지원 가능·불가·정보 입력 필요·갱신 중(`analyzing`·`correcting`)·실패(`failed`·`analysisFailed`)·미지원(`unsupported`·`notEvaluated`), 신청 유형 변경 시트·`trackRemoved` 다시 고르기·조건 없음 확인 창 |
| 7 | ⑥ `useSectionScroll` | **높음**(스크롤 계산, 안드로이드 관성은 웹에서 못 봄) | 탭 4개를 위·아래에서 눌러 그 구역으로 가는지, 고정 탭·고정 유형 바가 뜨는지, 휠로 움직이면 누른 탭이 풀리는지, 마지막 구역 탭이 선택된 채로 남는지 |

마지막에 한 번 더: 주택 탭에서 주택 상세로 이동, 화면 전체 모양이 나누기 전과 같은지(같은 시나리오 스크린숏 비교).

훅으로 옮길 때 지킬 것:

- 훅 안의 `useState`·`useRef`·`useCallback`·`useFocusEffect`는 지금 순서대로 옮기고, 의존 배열은 그대로 둔다. 화면에서 새 `useMemo`/`useCallback`을 더하거나 빼지 않는다.
- 데이터 훅(①)은 화면에서 지금 순서대로 부른다. ④의 `useNoticeLines`도 화면 첫 그리기 때 불리는 훅 안에 두어 요청 시작 시점이 같다.
- 새 파일은 `features/announcementDetail/hooks/`·`components/` 아래. 다른 기능의 `screens/`를 import하지 않고, 순환 import를 만들지 않는다(lint로 확인).
- 이름은 지금 폴더 규칙(`announcement`·`analysis`)을 따른다. 이름 바꾸기는 S15P31A303-730.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 위 표대로 옮기고 조립만 남긴다. 옮긴 컴포넌트가 쓰는 스타일은 함께 옮긴다.
- 새 훅 5개: `hooks/useDetailToast.ts`, `hooks/useNoticeEvidenceSheet.tsx`, `hooks/useNoticeMultipleApplication.tsx`, `hooks/useNoticeQuestions.tsx`, `hooks/useSectionScroll.ts`.
- 새 컴포넌트 3개: `components/DetailTopBar.tsx`, `components/MyAnalysisSection.tsx`, `components/DetailBottomBar.tsx`.
- 뺀 순수 로직이 생기면(예: `updatePressedTab`의 도착 판정) 옆에 테스트를 둔다. 지금 계획으로는 새 순수 함수가 없을 수 있고, 그러면 테스트는 더하지 않는다.
- `docs/result/frontend/S15P31A303-727-split-notice-detail-screen.md`: 결과 문서(확인한 것·못 한 것 구분).

## 3. 위험 평가와 추천

| 안 | 내용 | 오늘 걸리는 시간(어림) | 직접 볼 화면 | 위험 |
| --- | --- | --- | --- | --- |
| (가) 전부 나누기 | 순서 1~7 | 구현·확인 약 3시간 + 결과 문서·rebase | 시나리오 19개 + 탭·스크롤 + 시트 3종 + 이동 6곳 | 탭·스크롤(⑥)이 안드로이드 관성에서 달라져도 웹에서 못 잡음 |
| (나) 이어지는 부분만 | 순서 2~4(근거·중복신청·추가 질문) | 약 1시간 30분 | 시트 2종·안내 줄·답 저장 갱신 | 낮음~중간. 단 남은 부분(①⑥⑧)을 하려면 새 티켓이 필요(한 티켓 한 MR) |
| (다) master 반영 뒤로 | 17시 master 반영에는 넣지 않음 | 0 | 0 | 오늘 없음 |

**추천: (다) — 17시 master 반영에는 넣지 않는다. 대신 지금부터 이 worktree에서 (가)를 순서대로 진행하고, push·MR은 master 반영 뒤에 한다.**

- 지금 13:13이고, 17시 전에 사람이 develop 머지와 master MR까지 해야 하므로 실제 여유는 약 2시간 30분이다. (가)는 확인할 화면이 많아 이 안에 끝내고 검토받기 어렵다.
- master에 머지되면 설치된 앱에 OTA로 바로 나간다. 이 작업은 사용자가 보는 변화가 없고, 가장 위험한 탭·스크롤 부분은 안드로이드 실기기에서만 확인할 수 있다. 11/13 시연 하루 전에 넣을 이득이 위험보다 작다.
- -720(`labels.ts`·근거 경로 import)과 -728(mock 분리)이 오늘 같은 화면의 import 줄을 고친다. 두 티켓이 먼저 머지된 뒤 rebase하는 편이 충돌 해결이 단순하다.
- 화면 파일 안의 정리라 발표(-588)의 폴더 구조 그림에는 새 훅·컴포넌트 파일 이름 몇 개만 더해진다. 발표에 꼭 넣어야 한다면 (나)가 대안이다.

## 검증 — 단계 → 확인 방법

- 단계마다 → `npm run typecheck`, `npm run lint -- --no-cache`, `npm test`, 위 표의 웹 확인.
- 끝에 → `npm run format:check`까지 네 명령 통과, 화면 줄 수·hook 호출 수 비교(지금 843줄·26회).
- 웹 확인 → `frontend/`에서 `npx expo start --web`(mock 모드 기본)으로 띄워 위 표의 항목을 본다. 확인한 것과 못 한 것(안드로이드 관성 스크롤, 카카오 공유 실제 전송, 실서버 응답)을 결과 문서에 나눠 적는다.
- push 직전 → `git fetch origin`, `git rebase origin/develop`, 이 화면과 `features/announcementDetail/`의 새 변경 확인, 네 검사 다시.

## 하지 않을 것

- 데이터 훅(`useAnnouncementDetail` 등)과 `sectionScroll.ts`의 동작 변경.
- 이 화면 밖 큰 파일(`HousingDetailScreen.tsx`, `labels.ts`, `mocks.ts`) 수정.
- `multipleApplication/hooks.ts`·`evidence.tsx` 옮기기(S15P31A303-723), 기능·식별자 이름 바꾸기(S15P31A303-730), mock 분리(S15P31A303-728).
- `DocumentChecklistScreen.tsx`·`QuestionInput.tsx` 나누기(필요하면 별도 티켓).
- 스타일 값·문구·모양 변경.

**결정(11/12 13:27, 사용자):** (가) 전부 나누기를 지금 진행한다. 14시 QA에서 반영된 화면을 함께 본다. -720이 우선이므로 -720이 develop에 먼저 머지된 뒤 rebase하고 push한다.

## 열린 질문

- 없음.
