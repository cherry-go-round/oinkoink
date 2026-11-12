# S15P31A303-726 — 안 쓰는 export와 TODO 정리

## 1. 머리말

- 티켓: [S15P31A303-726](https://ssafy.atlassian.net/browse/S15P31A303-726)
- 브랜치: `refactor/S15P31A303-726-unused-exports-todos`
- 계획서: [S15P31A303-726-unused-exports-todos.md](../../plan/frontend/S15P31A303-726-unused-exports-todos.md)
- 한 줄 요약: 안 쓰는 타입 1개를 지우고 파일 안에서만 쓰는 함수·상수 22개의 `export`를 뗐다. 테스트에서만 쓰던 export 21개 중 18개는 테스트를 공개 함수의 결과로 확인하게 바꿨다. 끝난 TODO 1개를 지웠다. 동작은 바꾸지 않았다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `features/statusConfirmation/types.ts` | 쓰지 않는 타입 `StatusConfirmationAnswer` 삭제 |
| 15개 파일 | 파일 안에서만 쓰는 함수·상수 22개의 `export` 떼기 |
| 12개 파일과 그 테스트 | 테스트에서만 쓰던 함수·상수 15개의 `export` 떼기, 테스트를 공개 함수로 확인하게 수정 |
| `features/announcementDetail/kakaoFeedTemplate.ts`(새 파일) | `kakaoShare.ts`에서 피드 템플릿 만들기를 옮김. 테스트 `kakaoShare.test.ts` → `kakaoFeedTemplate.test.ts` |
| `features/announcementDetail/analysisRefetch.ts`(새 파일) | `hooks/useAnnouncementDetail.ts`에서 `getAnalysisRefetchInterval`을 옮김. 테스트 `hooks/useAnnouncementDetail.test.ts` → `analysisRefetch.test.ts` |
| `features/application/statusEdit.ts`(새 파일) | `hooks/useHousingApplications.ts`에서 `saveStatusEdit`·`StatusEdit`을 옮김. 테스트 `statusEdit.test.ts`는 import 경로만 수정 |
| `features/announcements/api.ts` | 끝난 TODO(-353) 삭제 |

경로는 모두 `frontend/src/` 아래다.

## 3. 코드

### 조사 방법

`src`의 `.ts`·`.tsx`에서 `export function|const|let|class|interface|type|enum 이름`을 모으고, 다른 파일(같은 이름의 `.web` 짝은 제외)에서 그 이름이 단어로 쓰이는 횟수를 테스트 파일과 나머지로 나눠 셌다. 스크립트는 저장소 밖 임시 폴더에 두었다. 지우거나 떼기 전에 이름마다 `grep`으로 직접 확인했다. 처음에는 `origin/develop` 880b1ddc에서 셌고, -727·-732·-733·-723 머지 뒤 38e37764로 rebase하고 한 번 더 셌다. 다시 셀 때 늘어난 것은 `DETAIL_SECTION_ORDER`(-727 머지 전이라 미뤄 둔 것)와 -732의 `RECEIVED_NOTIFICATION_LIMIT` 둘이다. -727·-723이 만든 훅·컴포넌트와 `multipleApplication`·`notification`에서는 더 나오지 않았다.

아침 목록(82ec70a1)과 달라진 점:

- `clearSavedHouse`, `getWeekday`는 다른 티켓 머지로 이제 쓰인다.
- `listWeekSegments`(테스트에서만 사용), `LIFTED_CARD_COUNT`·`CARD_STAGGER`·`getHouseTypeLabel`·`compareProvinceCode`(파일 안에서만 사용)가 늘었다.

### 안 쓰는 export

- `StatusConfirmationAnswer`는 삭제했다. 답은 `StatusConfirmationOption.answer: string`으로 받아 이 타입을 쓰는 곳이 없고, 답 코드 목록은 명세 B18에 있다.
- `src/app/+native-intent.tsx`의 `redirectSystemPath`는 남긴다. expo-router가 이 이름으로 부른다.

### 파일 안에서만 쓰는 함수·상수(22개, `export`만 뗌)

| 파일 | 이름 |
| --- | --- |
| `features/announcementDetail/sectionScroll.ts` | `DETAIL_SECTION_ORDER` |
| `features/announcementDetail/api.ts` | `getDepositConversion`, `listNoticeFiles`, `listScheduleEvents` |
| `features/announcementDetail/complexMap.ts` | `LEAFLET_BASE_URL`, `KAKAO_MAP_SDK_URL`, `PLACE_COLORS`, `COMPLEX_MAP_MESSAGE_SOURCE` |
| `features/announcementDetail/labels.ts` | `listScheduleChannelGroups`, `getRentStatusNote` |
| `features/announcements/api.ts` | `NOTICE_PAGE_SIZE` |
| `features/announcements/motion.ts` | `LIFTED_CARD_COUNT`, `CARD_STAGGER` |
| `features/applicationRecord/flow.ts` | `findTrackId` |
| `features/documentCheck/checklist.ts` | `isTargetPrepared` |
| `features/houseLike/likeEntry.ts` | `WORLD_CUP_MIN_LIKES` |
| `features/houseLike/worldCup.ts` | `getHouseTypeLabel` |
| `features/profile/additionalAnswers.ts` | `isConditionMet` |
| `features/profile/invalidateAssessmentQueries.ts` | `ASSESSMENT_QUERY_KEYS` |
| `features/profile/profileRows.ts` | `listStepGroups` |
| `utils/pdfViewerHtml.ts` | `PDF_VIEWER_CHANNEL` |
| `utils/region/regionData.ts` | `compareProvinceCode` |

### 테스트에서만 쓰던 export(21개 중 18개 정리)

`frontend/README.md` 「테스트」의 「공개하지 않은 함수는 테스트하려고 export하지 않는다」에 맞췄다. 기대값은 그대로 두고, 확인 경로만 바꿨다.

| 이름 | 확인 방법 |
| --- | --- |
| `shouldRetryQuery`(`api/queryClient.ts`) | `queryClient.getDefaultOptions().queries.retry` |
| `getHouseTypeKey`(`floorPlans.ts`) | `sortFloorPlansByRows`의 순서. `null` 주택형은 맞추지 않는 것도 순서로 확인 |
| `formatAnnualRate`(`labels.ts`) | `getConversionRuleText`의 「감액 연 3.5%」가 이미 확인해 줄만 지움 |
| `getPointsItemName`(`pointsDisplay.ts`) | `createPointsRows`의 줄 이름 |
| `getIssueCriteriaText`·`isIssuedDocument`·`MISSING_CRITERIA_TEXT`(`documentDetail.ts`) | `getDetailRows`의 「발급 기준일」 줄. 문구는 테스트에 직접 적음 |
| `listWeekSegments`(`schedulePeriods.ts`) | 줄 수 제한 없이 부른 `layoutWeekSegments(items, week, Infinity).segments` |
| `toConfirmationQuestion`(`questions.ts`) | 건 하나를 넣은 `listConfirmationQuestions` |
| `FUTURE_DATE_MESSAGE`·`MAX_RECENT_SEARCHES`·`SAVE_ERROR_MESSAGES`·`NO_UNKNOWN_QUESTION_CODES`·`RECEIVED_NOTIFICATION_LIMIT`(`notification/push/receivedNotifications.ts`) | 값을 테스트에 직접 적음. 모름 금지 코드는 코드마다 `canAnswerUnknown`이 `false`인지와 내 정보 표에 있는지를 봄 |
| `getNoticeWebUrl`·`createNoticeFeedTemplate`(`kakaoShare.ts`) | 템플릿 만들기를 `kakaoFeedTemplate.ts`로 옮김. `kakaoShare.ts`가 import한다. 웹 주소는 템플릿의 링크로 확인 |
| `getAnalysisRefetchInterval`(`hooks/useAnnouncementDetail.ts`) | 순수 모듈 `analysisRefetch.ts`로 옮김. 훅이 import한다 |
| `saveStatusEdit`(`hooks/useHousingApplications.ts`) | 순수 모듈 `statusEdit.ts`로 옮김. 훅의 `mutationFn`이 import한다 |

- 카카오 공유는 `shareNoticeToKakaoTalk`를 불러 확인하려 했지만, SDK를 동적 `import()`로 불러서 지금 jest 설정에서는 돌지 않는다(「A dynamic import callback was invoked without --experimental-vm-modules」). 그래서 SDK를 부르지 않는 템플릿 부분을 따로 뺐다. 함수 내용은 바꾸지 않았다.
- 훅 파일의 두 함수는 훅을 렌더링해서 확인하는 대신 순수 모듈로 옮겼다. 내용은 글자 그대로이고 훅의 동작은 같다.

남긴 것 3개(mock 파일):

| 이름 | 남기는 이유 |
| --- | --- |
| `applicationRecord/mocks.ts` `mockActiveRecords` | mock 응답 자체다. `flow.test.ts`가 mock 기록으로 신청 유형 찾기를 확인한다 |
| `commute/mocks.ts` `resetMockPlaces` | 테스트마다 mock 장소 상태를 처음으로 되돌린다. 앱 코드가 아니다 |
| `documentCheck/mocks.ts` `getMockDocumentStage` | mock 단계 미리 보기 계산을 확인한다(`stagePreview.test.ts`). 앱 코드가 아니다 |

README 규칙은 바꾸지 않았다.

### TODO

880b1ddc 기준 23개였고, rebase 뒤 22개다(-732가 `HomeTopBar.tsx`의 알림 화면 TODO를 지웠다). 이 중 끝난 것 1개를 지웠다.

- `features/announcements/api.ts` `TODO(S15P31A303-353): 서버가 배포되면 mock을 끄고 실제 응답으로 확인한다.` -353(BE 목록 API)과 -327(FE 목록 연동)이 완료됐고, 실서버 모드에서 이 API를 부른다.

남긴 21개. 새 티켓은 만들지 않고 이 목록으로 남긴다(11/12 결정). Jira 상태는 11/12 14시 기준, 줄 번호는 rebase 뒤(38e37764) 기준이다.

| 위치 | 내용 | 남기는 이유 |
| --- | --- | --- |
| `announcementDetail/api.ts:265` | A1에 칸이 생기면 함수를 지운다 | 백엔드 질문 |
| `announcementDetail/labels.ts:650` | UPDATING이 처음 분석인지 정정인지 | 백엔드 질문 |
| `announcementDetail/mocks.ts:319` | 없어진 내 경로를 알려 주는 칸 | 백엔드 질문 |
| `announcementDetail/components/AnalysisStatePanel.tsx:47` | 정정 요약 화면(09-1) 연결 | -214 해야 할 일 |
| `announcementDetail/components/noticeInfo/NoticeInfoTab.tsx:116` | 정정 요약(09-1) 열기 | -214 해야 할 일 |
| `announcementDetail/components/JourneyArea.tsx:111·133` | 판정 실패를 공통 오류 컴포넌트로 | -342는 완료지만 코드는 그대로 |
| `announcementDetail/components/MyAnalysisSection.tsx:113` | 위와 같음 | -342 완료. -727이 상세 화면에서 이 컴포넌트로 옮김 |
| `applicationRecord/screens/ApplicationRecordScreen.tsx:42` | 등록 뒤 07-6 신청 상세로 | -208은 완료지만 코드는 신청 관리로 보냄 |
| `home/components/MyApplicationCard.tsx:151` | 고른 단계를 서버에 저장 | -208 완료, 홈은 아직 화면에서만 반영 |
| `home/screens/HomeScreen.tsx:157·215` | 신청 상태 변경 API로 저장 | -186(BE API) 완료, 홈은 아직 화면에서만 반영 |
| `announcementDetail/screens/HousingDetailScreen.tsx:177` | 대표 사진 | -345는 보증금 전환 연동이라 번호가 맞지 않음. 사진 데이터 없음 |
| `announcementDetail/components/AnalysisHeroCard.tsx:17` | 상태별 마스코트 포즈 | 번호 없음. 이미지 없음 |
| `announcementDetail/components/AnalysisStatePanel.tsx:83` | 「내 정보 입력하기」 버튼 연결 | 번호 없음. 내 정보 화면은 생겼지만 버튼은 연결 안 됨 |
| `announcements/screens/AnnouncementListScreen.tsx:66` | 상세 필터를 기기에 저장 | 번호 없음 |
| `application/components/AgencyLogo.tsx:7` | SH·GH·iH 로고 | 번호 없음. 로고 미반영 |
| `home/components/MyApplicationCard.tsx:27` | SH·GH·iH 로고 | 번호 없음. 로고 미반영 |
| `application/screens/ApplicationDetailScreen.tsx:118` | 입력 내용 수정 화면(B12·B13) | 번호 없음. 11/09 결정으로 준비 중 안내 |
| `documentCheck/types.ts:147` | 서류 사전 API | 번호 없음. API 미정 |
| `evidence/mocks.ts:6` | 근거 mock과 PDF를 지울지 | 번호 없음. 결정 전 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck`(frontend) | 성공. rebase 직후 한 번은 로컬 웹을 띄울 때 생긴 `.expo/types/router.d.ts`가 낡아 -732의 `/notifications`를 몰라 실패했다. gitignore 대상 생성 파일이라 지우고 CI와 같은 조건으로 다시 돌려 통과 |
| `npm run lint -- --no-cache` | 성공(경고·오류 없음) |
| `npm run format:check` | 성공 |
| `npm test` | rebase 뒤 84개 파일, 933개 테스트 통과(rebase 전 82개 파일, 919개) |
| 조사 스크립트 재실행 | 테스트에서만 쓰는 export는 mock 3개, 파일 안에서만 쓰는 것은 `DETAIL_SECTION_ORDER` 1개만 남음 |
| mock 모드 로컬 웹(`expo start --web`, `EXPO_PUBLIC_USE_MOCK` 미설정 = mock) | 「기존 회원」 mock 로그인 뒤 홈, 공고 목록, 공고 상세(내 분석·주택·단지 위치·전체 일정·원문·첨부파일), 신청 관리, 신청 상세, 서류 체크, 서류 상세(발급 기준일 줄)가 열리고 내용이 보임. 콘솔 오류 없음 |

- 생략·실행 불가 항목과 이유: 설치된 앱·실서버 모드 확인은 하지 않았다. 바꾼 것이 `export` 키워드와 테스트, 함수 위치뿐이라 런타임 동작이 같다. mock 웹 확인은 rebase 전(880b1ddc 기준)에 했다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 38e37764(-723 머지)로 rebase한 뒤 위 명령 4개를 다시 실행했다. rebase 뒤 다른 브랜치가 뗀 이름을 새로 쓰기 시작한 곳은 없었다(typecheck 통과).

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「남는 TODO에 티켓 번호를 붙인다」: 새 티켓을 만들지 않기로 해서(11/12 결정) 번호를 붙이지 않았다. 위 목록으로 대신한다.
  - 「테스트에서만 쓰는 export」: mock 파일 3개는 남겼다(이유는 위 표).
- 남은 작업: 없음. 위 TODO 목록의 후속 티켓이 필요한지는 따로 정한다.
- 전달 상태: 커밋·push 완료, MR 생성·머지 전
