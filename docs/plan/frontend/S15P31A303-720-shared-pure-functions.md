# S15P31A303-720 — 여러 기능이 쓰는 순수 함수를 utils로 모으기

## 티켓·완료 기준

- 티켓: [S15P31A303-720](https://ssafy.atlassian.net/browse/S15P31A303-720)
- 브랜치: `refactor/S15P31A303-720-shared-pure-functions` (`origin/develop` 764231d9 기준)
- 완료 기준:
  - [ ] 아래 A의 함수·목록이 한 곳에만 정의돼 있고, 쓰는 곳은 그 정의를 import한다.
  - [ ] `withAnd`는 두 동작 중 맞는 쪽으로 합치고 테스트로 확인한다.
  - [ ] 옮기거나 합친 함수의 테스트가 대상 파일 옆에 있다.
  - [ ] B(`announcements/receipt.ts`, `evidence/routeParams.ts`)는 결정대로 반영하고, `src/features/README.md`의 해당 문장이 실제와 맞다.
  - [ ] 화면 동작이 바뀌지 않는다. `npm run lint -- --no-cache`(경계·순환 규칙 포함)·`npm run typecheck`·`npm run format:check`·`npm test`가 통과한다.

## 왜 필요한가

같은 함수가 여러 파일에 복사돼 있거나, 여러 기능이 쓰는 순수 모듈이 한 기능 폴더에 있어 패키지 구조를 보면 기능끼리 얽혀 보인다(S15P31A303-588 발표 자료). 복사본을 한 곳으로 모으고, 기능 폴더에 남길 공통 모듈은 README에 이유를 적는다.

## 764231d9 기준 다시 확인한 것

| 대상 | 정의 위치 | 내용 비교 |
| --- | --- | --- |
| 오늘 날짜 | `getDeviceToday`: `DocumentChecklistScreen`·`HomeScreen`·`ScheduleScreen` / `getTodayDateKey`: `utils/dateInput.ts` | 넷 다 같은 계산(기기 시간대의 연·월·일). `getTodayDateKey`만 `now` 인자가 있다 |
| 날짜 점 찍기 | `formatNoticeDate`: `DepositConversionCard`·`HousingDetailScreen` / `formatDotDate`: `announcementDetail/labels.ts`·`utils/dateInput.ts` | `replaceAll('-', '.')`, `split('-').join('.')`, `replace(/-/g, '.')`로 쓰는 법만 다르고 결과는 같다 |
| `findProvinceCode` | `components/form/RegionField.tsx`(없으면 `null`), `onboarding/profileMapping.ts`·`profile/profileDraft.ts`(없으면 `undefined`) | 뒤의 둘은 결과를 저장 요청 `value`에 넣는다. `undefined`면 JSON에서 키가 빠지고 `null`이면 `null`이 간다 |
| `withAnd` | `multipleApplication/wording.ts`, `onboarding/summary.ts` | 아래 결정 3 |
| `getApplicationPath` | `application/api.ts`, `documentCheck/api.ts` | 같음 |
| 공고 상태 탭 목록 | `announcements/statusTab.ts` `STATUS_TABS`, `components/StatusTabs.tsx` `TABS`, `hooks/useNoticeSearch.ts` `SEARCH_TABS` | 같은 순서 |

B 대상:

- `announcements/receipt.ts`: 다른 파일 13곳(공고 상세 3, 신청 관리 3, 신청 기록 1, 서류 체크 1, 홈 1, 일정 1, 공고 목록 안 3)이 쓴다. `./types`의 `NoticeBadge`·`NoticeListItem`(`Pick`으로 `canceled`·`receipt`·`region`)·`NoticeReceipt`·`ReceiptDateTime`에 의존한다.
- `evidence/routeParams.ts`: 다른 파일 6곳(공고 상세 2, 서류 체크 2, 중복신청 1, 라우트 `app/documents/[documentId].tsx`)이 쓴다. `./types`의 근거 타입 4개에 의존한다.

## 결정 (11/12 모두 확정)

### 1. (확정) B 처리: 다른 기능이 실제로 쓰는 부분만 공통 폴더로 옮겨 기능 간 의존을 끊는다

처음 안((2) README만 고침)은 의존을 줄이지 못해 바꾼다. 쓰는 곳마다 무엇을 가져가는지 다시 세었다.

| 쓰는 기능 | `announcements`에서 가져가는 것 | 옮긴 뒤 |
| --- | --- | --- |
| `application`(3곳) | `receipt`의 `getAsOfDate`만 | **의존 없어짐** |
| `documentCheck`(1곳) | `getAsOfDate`만 | **의존 없어짐** |
| `schedule`(1곳) | `getAsOfDate`만 | **의존 없어짐** |
| `applicationRecord`(2곳) | `getRegionLine`, 타입 `NoticeRegionSummary` | **의존 없어짐** |
| `home` | `getAsOfDate`, 타입 `AnnouncementStatusTab` | 타입 때문에 남음 |
| `announcementDetail` | 접수일 줄·배지, `queryKeys`, 타입 4종 | 남음 |

- `getAsOfDate`(서버 기준 시각 → 날짜, 타입 의존 없음) → `src/utils/date.ts`. 테스트는 `date.test.ts`로. `houseLike/worldCup.ts`·`houseLike/mocks.ts`의 같은 계산(`asOf.slice(0, 10)`)도 이 함수로 바꾼다(-728이 `houseLike/mocks.ts`를 고치지 않음을 11/12 확인).
- `getRegionLine`(카드 지역 줄)과 타입 `NoticeRegionSummary` → `src/utils/region/region.ts`·`types.ts`. 지역 사전(`getProvinceLabel`)과 `InterestRegion`만 쓰는 지역 계산이라 지역 폴더가 맞다. 인자는 `{ region: NoticeRegionSummary | null }`로 바꿔 부르는 곳은 그대로 둔다. 테스트는 `region.test.ts`로.
- 남는 `receipt.ts`(접수일 줄·배지·카드 윗줄)는 공고 목록·상세만 쓰므로 `announcements`에 둔다. 접수 타입을 끌고 나가야 해서 옮겨도 `announcementDetail`의 의존은 다른 import 때문에 남는다.
- `evidence/routeParams.ts`는 **그대로 둔다.** 쓰는 5곳이 모두 같은 파일에서 `EvidenceSheet`(근거 시트)와 근거 타입도 가져오므로, 옮겨도 끊기는 의존이 없다.
- `src/features/README.md` 54행의 「-720에서 `utils/`로 옮긴다」를 실제 결과로 고친다.
- 바뀌는 파일: `getAsOfDate` import 12곳(`DocumentChecklistScreen`·`AnnouncementListScreen`·`NoticeSearchScreen`은 import 줄만), `getRegionLine` 2곳, 타입 2곳, 모듈·테스트 4개.

### 2. (확정) 오늘 날짜·날짜 점 찍기: 복사본을 지우고, 남길 정의는 `utils/date.ts`로 옮긴다

- 복사본: 오늘 날짜 3벌(`getDeviceToday`), 점 찍기 4벌(`formatNoticeDate` 2, `labels.ts`의 `formatDotDate`, `receipt.ts`의 `formatDate`). 지우고 공통 정의를 import한다.
- 남길 정의 `getTodayDateKey`·`formatDotDate`는 지금 `utils/dateInput.ts`(날짜 입력 칸 전용 파일)에 있다. 화면 날짜 계산이 모인 `utils/date.ts`로 옮기고, 이미 쓰던 파일들(15곳, 대부분 `additionalQuestions`·`profile`·`onboarding`)의 import 줄을 고친다. 테스트도 `date.test.ts`로.
  - 다른 안: `dateInput.ts`에 그대로 두고 주석만 고친다(import 줄 변경이 적다).
- `getTodayDateKey(now = new Date())` 형태를 유지한다. 화면 3곳은 `getDeviceToday()` → `getTodayDateKey()`로 바꾼다.

### 3. (확정) 조사 붙이기는 `wording.ts`의 방식(뒤에서부터 한글 글자를 찾아 받침을 봄)으로 합친다

- 근거: `wording.ts`는 BE가 원문 제목(예: 「…모집 공고(2026.11.05.)」)을 줄 수 있어 끝의 괄호·숫자를 건너뛰도록 만든 것이다. `summary.ts`의 입력은 관계 이름(`RELATION_LABELS`)과 「부모 2명」처럼 항상 한글로 끝나 두 방식의 결과가 같다. 따라서 `wording.ts` 방식으로 합쳐도 두 화면 모두 결과가 바뀌지 않는다.
- 위치·이름: `src/utils/korean.ts`의 `appendAndParticle(word)`. `utils/README.md`의 「동사 + 대상」 규칙에 맞춘다. 테스트는 `src/utils/korean.test.ts`(받침 없음·있음, 끝이 괄호·숫자, 한글 없음).

### 4. (확정) `findProvinceCode`는 `utils/region/regionData.ts`에 `undefined`를 돌려주는 형태로 둔다

- 함수 네이밍 규칙의 「로컬 `find`는 없으면 `undefined`」를 따른다. 저장 요청에 쓰는 두 곳(`profileMapping`·`profileDraft`)의 동작이 그대로다.
- `RegionField`는 `findProvinceCode(value) ?? null`로 지금처럼 `null`을 받는다.
- 테스트는 `utils/region/region.test.ts`에 한 개 더한다.

### 5. (확정) `getApplicationPath`는 `application/api.ts`에서 내보내고 `documentCheck/api.ts`가 가져다 쓴다

- API 경로라 `utils`에 두지 않는다. `/me/housing-applications/{id}`는 신청 관리(B3)의 주소라 `application`이 주인이다. README가 다른 기능의 `api` import를 허용한다. `import/no-cycle`로 순환이 없는지 확인한다.

### 6. (확정) 공고 상태 탭 목록은 `statusTab.ts`의 `STATUS_TABS`를 내보내 쓴다

- `export const STATUS_TABS: readonly AnnouncementStatusTab[]`로 바꾸고, `isStatusTab`은 문자열 비교로 그대로 검사한다. `StatusTabs.tsx`의 `TABS`, `useNoticeSearch.ts`의 `SEARCH_TABS`를 지우고 import한다.

## 할 일 — 파일 단위

- `frontend/src/utils/date.ts`·`date.test.ts`: `getTodayDateKey`·`formatDotDate`(`dateInput.ts`에서 옮김)·`getAsOfDate`(`receipt.ts`에서 옮김)와 시험
- `frontend/src/utils/dateInput.ts`: 옮긴 두 함수 삭제, 설명 주석 고침
- `getTodayDateKey`·`formatDotDate`·`getAsOfDate`를 쓰던 파일: import 줄만 고침
- `frontend/src/features/announcements/receipt.ts`·`receipt.test.ts`: `getAsOfDate`·`getRegionLine` 삭제, `formatDate` → `formatDotDate`
- `frontend/src/utils/region/region.ts`·`types.ts`·`region.test.ts`: `getRegionLine`·`NoticeRegionSummary` 옮김
- `frontend/src/features/announcements/types.ts`, `features/applicationRecord/types.ts`·`labels.ts`, `features/announcements/components/AnnouncementCard.tsx`: 지역 줄 import 경로
- `frontend/src/features/houseLike/worldCup.ts`·`mocks.ts`: `asOf.slice(0, 10)` → `getAsOfDate`
- `frontend/src/features/documentCheck/screens/DocumentChecklistScreen.tsx`, `features/home/screens/HomeScreen.tsx`, `features/schedule/screens/ScheduleScreen.tsx`: `getDeviceToday` 정의 삭제, import·호출 이름만 바꿈
- `frontend/src/features/announcementDetail/components/housing/DepositConversionCard.tsx`, `screens/HousingDetailScreen.tsx`: `formatNoticeDate` 정의 삭제, `formatDotDate` import
- `frontend/src/features/announcementDetail/labels.ts`: 파일 안 `formatDotDate` 삭제, `@/utils/dateInput`에서 import
- `frontend/src/utils/korean.ts`·`korean.test.ts`: 새 파일
- `frontend/src/features/multipleApplication/wording.ts`, `features/onboarding/summary.ts`: `withAnd` 삭제, `appendAndParticle` import
- `frontend/src/utils/region/regionData.ts`·`region.test.ts`: `findProvinceCode` 추가·시험
- `frontend/src/components/form/RegionField.tsx`, `features/onboarding/profileMapping.ts`, `features/profile/profileDraft.ts`: 파일 안 정의 삭제, import
- `frontend/src/features/application/api.ts`: `getApplicationPath` export
- `frontend/src/features/documentCheck/api.ts`: 정의 삭제, import
- `frontend/src/features/announcements/statusTab.ts`: `STATUS_TABS` export
- `frontend/src/features/announcements/components/StatusTabs.tsx`, `hooks/useNoticeSearch.ts`: 목록 삭제, import
- `frontend/src/features/README.md`: 결정 1의 문장
- `docs/result/frontend/S15P31A303-720-shared-pure-functions.md`: 결과 문서

큰 화면(`HomeScreen`·`ScheduleScreen`·`DocumentChecklistScreen`·`HousingDetailScreen`)은 함수 정의 삭제와 import·호출 이름 줄만 고친다.

## 검증 — 단계 → 확인 방법

- 중복이 남지 않음 → `getDeviceToday|formatNoticeDate|function formatDotDate|function findProvinceCode|function withAnd|function getApplicationPath`와 탭 목록 리터럴을 `src`에서 검색해 정의가 한 곳씩인지 확인
- 정적 검사·테스트 → `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test` (`frontend/`)
- 화면 → 로컬 웹 mock 모드에서 홈(공고 일정), 일정 탭, 서류 체크리스트, 주택 상세(보증금 전환 계산기의 「공고일 … 기준」), 공고 목록 상태 탭·검색 건수, 중복신청 안내 문구, 온보딩 요약의 「…과 등록」을 본다. 못 본 화면은 결과 문서에 따로 적는다
- 충돌 → push 직전 `git fetch origin develop` 후 시험 병합(-724 `HomeScreen.tsx` 등)

## 하지 않을 것

- 기능 폴더·식별자 이름 변경(`announcement` → `notice` 등, S15P31A303-730)
- `evidence/routeParams.ts` 이동(끊기는 의존 없음)
- `receipt.ts`의 접수일 줄·배지·카드 윗줄 이동
- `src/api/client.ts`, `src/api/mocks/index.ts`, 기능별 `mocks.ts`(S15P31A303-728)

## 열린 질문

- 없음(1~6 모두 11/12 확정)
