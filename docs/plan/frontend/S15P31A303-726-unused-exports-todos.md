# S15P31A303-726 — 안 쓰는 export와 TODO 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-726](https://ssafy.atlassian.net/browse/S15P31A303-726)
- 브랜치: `refactor/S15P31A303-726-unused-exports-todos`
- 완료 기준
  - [ ] 안 쓰는 export를 확인해 지우거나, 남기는 이유를 적는다
  - [ ] 테스트에서만 쓰는 export는 README 규칙대로 고치거나, 규칙의 예외를 README에 적는다
  - [ ] 파일 안에서만 쓰는 함수·상수의 `export`를 뗀다
  - [ ] TODO를 확인해 끝난 것은 지우고, 남는 것에는 티켓 번호를 붙인다
  - [ ] lint·typecheck·test가 통과한다

## 왜 필요한가

- 밖에서 쓰지 않는 이름이 `export`로 열려 있으면 어디서 쓰는지 찾아야 하고, 끝난 TODO는 할 일이 남은 것처럼 읽힌다.
- 최신 `origin/develop`(880b1ddc, -728 머지 뒤)에서 다시 셌다. 아침 목록과 달라진 점:
  - `clearSavedHouse`(`houseLike/hooks/useSaveHouse.ts`)와 `getWeekday`(`schedule/components/DayScheduleCard.tsx`)는 이제 쓰인다. 어디서도 안 쓰는 것은 `StatusConfirmationAnswer` 하나다(`src/app/+native-intent.tsx`의 `redirectSystemPath`는 expo-router가 이름으로 부르는 함수라 뺀다).
  - 테스트에서만 쓰는 export는 20개(`schedule/schedulePeriods.ts`의 `listWeekSegments`가 늘었다).
  - 파일 안에서만 쓰는 함수·상수는 22개(`announcements/motion.ts`의 `LIFTED_CARD_COUNT`·`CARD_STAGGER`, `houseLike/worldCup.ts`의 `getHouseTypeLabel`, `utils/region/regionData.ts`의 `compareProvinceCode`가 늘었다).
  - TODO는 23개다.

## 할 일 — 파일 단위

범위는 (나)다(11/12 사용자 결정). 아래 (가) 항목에 「테스트에서만 쓰는 export」 정리를 더한다.

- 안 쓰는 export
  - `features/statusConfirmation/types.ts`: `StatusConfirmationAnswer`를 지운다. 답은 `StatusConfirmationOption.answer: string`으로 받고 이 타입은 어디서도 쓰지 않는다. 답 코드 목록은 명세 B18(`docs/api/notice-analysis-api.md`)에 있다.
- 파일 안에서만 쓰는 함수·상수 21개의 `export`를 뗀다(이름·내용은 그대로)
  - `features/announcementDetail/api.ts`: `getDepositConversion`, `listNoticeFiles`, `listScheduleEvents`
  - `features/announcementDetail/complexMap.ts`: `LEAFLET_BASE_URL`, `KAKAO_MAP_SDK_URL`, `PLACE_COLORS`, `COMPLEX_MAP_MESSAGE_SOURCE`
  - `features/announcementDetail/labels.ts`: `listScheduleChannelGroups`, `getRentStatusNote`
  - `features/announcements/api.ts`: `NOTICE_PAGE_SIZE`
  - `features/announcements/motion.ts`: `LIFTED_CARD_COUNT`, `CARD_STAGGER`
  - `features/applicationRecord/flow.ts`: `findTrackId`
  - `features/documentCheck/checklist.ts`: `isTargetPrepared`
  - `features/houseLike/likeEntry.ts`: `WORLD_CUP_MIN_LIKES`
  - `features/houseLike/worldCup.ts`: `getHouseTypeLabel`
  - `features/profile/additionalAnswers.ts`: `isConditionMet`
  - `features/profile/invalidateAssessmentQueries.ts`: `ASSESSMENT_QUERY_KEYS`
  - `features/profile/profileRows.ts`: `listStepGroups`
  - `utils/pdfViewerHtml.ts`: `PDF_VIEWER_CHANNEL`
  - `utils/region/regionData.ts`: `compareProvinceCode`
- 끝난 TODO 삭제
  - `features/announcements/api.ts` 2행 `TODO(S15P31A303-353): 서버가 배포되면 mock을 끄고 실제 응답으로 확인한다.` -353(BE 목록 API)과 -327(FE 목록 연동)이 완료됐고, 실서버 모드에서 이 API를 부른다. 1행 설명은 남긴다.
- 남는 TODO는 고치지 않고 결과 문서에 목록과 이유를 적는다(열린 질문 3)
  - 백엔드 질문 3개: `announcementDetail/api.ts:265`, `announcementDetail/labels.ts:650`, `announcementDetail/mocks.ts:319`
  - 티켓이 아직 안 끝난 것 2개: -214(정정 요약 화면, 해야 할 일) `AnalysisStatePanel.tsx:47`, `NoticeInfoTab.tsx:116`
  - 번호의 티켓은 완료인데 코드는 그대로인 것 7개: -342 `JourneyArea.tsx:111·133`, -208 `ApplicationRecordScreen.tsx:42`·`MyApplicationCard.tsx:151`, -186 `HomeScreen.tsx:170·228`, -345 `HousingDetailScreen.tsx:177`(-345는 보증금 전환 연동이라 대표 사진과 번호가 맞지 않는다)
  - 티켓 번호가 없는 것 9개: `AnalysisHeroCard.tsx:17`(마스코트 포즈), `AnalysisStatePanel.tsx:83`(내 정보 입력 연결. 내 정보 화면은 생겼지만 버튼은 아직 연결 안 됨), `AnnouncementListScreen.tsx:66`(상세 필터 기기 저장), `AgencyLogo.tsx:7`·`MyApplicationCard.tsx:27`(SH·GH·iH 로고), `ApplicationDetailScreen.tsx:118`(B12·B13 수정 화면), `documentCheck/types.ts:147`(서류 사전 API), `evidence/mocks.ts:6`(근거 mock 정리), `HomeTopBar.tsx:19`(알림 목록 화면)
- -727·-723 머지 뒤(rebase 후 같은 브랜치에서)
  - `features/announcementDetail/sectionScroll.ts`의 `DETAIL_SECTION_ORDER` `export` 떼기(-727이 이 파일을 옮길 수 있어 그 뒤에 본다)
  - `AnnouncementDetailScreen.tsx:458`의 -342 TODO와, -727의 새 훅·컴포넌트, `features/multipleApplication/`, `features/notification/`을 같은 방법으로 다시 세어 위 기준대로 정리한다
  - rebase 뒤 다른 브랜치가 뗀 이름을 쓰기 시작했으면 그 `export`는 되돌린다
- 테스트에서만 쓰는 export 20개. 테스트를 공개 함수의 결과로 확인하게 바꾸고 `export`를 뗀다. 확인하는 내용(기대값)은 줄이지 않는다
  - 공개 함수로 확인
    - `features/announcementDetail/floorPlans.ts` `getHouseTypeKey` → `sortFloorPlansByRows`로
    - `features/announcementDetail/kakaoShare.ts` `getNoticeWebUrl`·`createNoticeFeedTemplate` → `shareNoticeToKakaoTalk`로. 테스트에서 `@react-native-kakao/share`·`canUseKakaoSdk`·`initializeKakaoSdk`를 `jest.mock`하고 `shareFeedTemplate`에 넘긴 템플릿을 본다
    - `features/announcementDetail/labels.ts` `formatAnnualRate` → `getConversionRuleText`로
    - `features/announcementDetail/pointsDisplay.ts` `getPointsItemName` → `createPointsRows`로
    - `features/documentCheck/documentDetail.ts` `getIssueCriteriaText`·`isIssuedDocument` → `getDetailRows`로
    - `features/schedule/schedulePeriods.ts` `listWeekSegments` → `layoutWeekSegments`로
    - `features/statusConfirmation/questions.ts` `toConfirmationQuestion` → `listConfirmationQuestions`로
    - `api/queryClient.ts` `shouldRetryQuery` → `queryClient.getDefaultOptions().queries.retry`로
  - 상수는 테스트에 값을 직접 적는다: `FUTURE_DATE_MESSAGE`, `MAX_RECENT_SEARCHES`(10), `MISSING_CRITERIA_TEXT`, `SAVE_ERROR_MESSAGES`, `NO_UNKNOWN_QUESTION_CODES`(목록의 코드를 테스트에 적고 `canAnswerUnknown`이 `false`인지와 내 정보 표에 있는지를 본다)
  - 훅 파일 안의 순수 함수는 훅이 import하는 순수 모듈로 옮긴다(내용 그대로, 화면 코드는 그대로)
    - `saveStatusEdit`·`StatusEdit`: `application/hooks/useHousingApplications.ts` → 새 `application/statusEdit.ts`. 테스트 `statusEdit.test.ts`는 이미 그 이름이다
    - `getAnalysisRefetchInterval`: `announcementDetail/hooks/useAnnouncementDetail.ts` → 새 `announcementDetail/analysisRefetch.ts`. 테스트도 `analysisRefetch.test.ts`로 옮긴다
  - 남기는 것 3개(mock 파일): `applicationRecord/mocks.ts` `mockActiveRecords`, `commute/mocks.ts` `resetMockPlaces`, `documentCheck/mocks.ts` `getMockDocumentStage`. 앱 코드가 아니라 mock 응답 자체라, 테스트가 mock 상태를 되돌리거나 mock 단계 계산을 확인하는 데 쓴다. 결과 문서에 이유를 적고 README 규칙은 고치지 않는다
- `docs/result/frontend/S15P31A303-726-unused-exports-todos.md`: 결과 문서. 남긴 export·TODO 목록과 이유를 적는다

## 검증 — 단계 → 확인 방법

- 조사 → 저장소 밖 임시 스크립트로 export 이름의 사용처를 다시 세고, 지우거나 떼는 이름마다 `grep`으로 직접 확인한다. mock 파일의 export는 `src/api/mocks/index.ts`와 `MockScenarioSwitcher`에서 쓰는지 본다(이번 대상에는 mock export가 없다)
- 정적 검사·테스트 → `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`(frontend)
- 화면 → mock 모드 로컬 웹(`EXPO_PUBLIC_USE_MOCK=true`)에서 홈, 공고 목록·상세(단지 지도·일정 포함), 신청 관리, 서류 체크가 열리는지 본다
- rebase 뒤 → 위 검사를 다시 하고, `git merge-tree`로 push 직전 최신 `origin/develop`과 충돌이 없는지 본다

## 하지 않을 것

- 동작 변경. 이름·값·함수 내용은 바꾸지 않는다
- 타입만 export하고 밖에서 안 쓰는 것(91개)과 테스트에서만 쓰는 타입 `TermContent`
- `redirectSystemPath`(expo-router가 쓰는 이름)
- 안 쓰는 의존성 `@expo/ui`, `expo-glass-effect`, `expo-symbols`(빼면 `runtimeVersion`이 바뀌어 설치된 앱이 OTA를 못 받는다)
- 새 도구(knip 등)를 `package.json`에 넣는 것
- 남는 TODO의 실제 구현, 새 Jira 티켓 만들기(열린 질문 3에서 정한다)
- -727·-723이 머지되기 전의 `AnnouncementDetailScreen.tsx`와 새 훅·컴포넌트, `sectionScroll.ts`, `features/multipleApplication/`, `features/notification/`, `src/features/README.md`

## 열린 질문

1. 범위: (나)로 정함(11/12)
2. `StatusConfirmationAnswer`: 지운다(11/12 결정)
3. 남는 TODO: 새 티켓을 만들지 않고, 코드의 TODO는 그대로 둔 채 이 티켓의 결과 문서에 목록(번호 없음 9개, 완료된 티켓 번호가 붙은 7개)과 상태를 적는다(11/12 결정). TODO의 실제 구현은 화면 동작이 바뀌어 이 티켓에서 하지 않는다
