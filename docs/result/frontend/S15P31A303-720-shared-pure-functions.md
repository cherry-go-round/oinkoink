# S15P31A303-720 — 여러 기능이 쓰는 순수 함수를 utils로 모으기

## 1. 머리말

- 티켓: [S15P31A303-720](https://ssafy.atlassian.net/browse/S15P31A303-720)
- 브랜치: `refactor/S15P31A303-720-shared-pure-functions` (`origin/develop` 764231d9에서 만듦)
- 계획서: [S15P31A303-720-shared-pure-functions.md](../../plan/frontend/S15P31A303-720-shared-pure-functions.md)
- 한 줄 요약: 여러 파일에 복사돼 있던 순수 함수 6종을 한 곳으로 모으고, 다른 기능이 `announcements/receipt.ts`에서 가져가던 두 함수를 `utils`로 옮겨 기능 사이 의존 4개(`application`·`documentCheck`·`schedule`·`applicationRecord` → `announcements`)를 끊었다. 화면 동작은 바꾸지 않았다.

## 2. 구조

| 무엇 | 전 | 후 |
| --- | --- | --- |
| 오늘 날짜 | `getDeviceToday` 3벌(홈·일정·서류 체크 화면), `utils/dateInput.ts`의 `getTodayDateKey` | `utils/date.ts`의 `getTodayDateKey` 하나 |
| 날짜에 점 찍기 | `formatNoticeDate` 2벌(주택 상세·보증금 전환 계산기), `announcementDetail/labels.ts`·`utils/dateInput.ts`의 `formatDotDate`, `receipt.ts`의 `formatDate` | `utils/date.ts`의 `formatDotDate` 하나 |
| 서버 기준 날짜 | `announcements/receipt.ts`의 `getAsOfDate`, `houseLike/worldCup.ts`·`houseLike/mocks.ts`의 `asOf.slice(0, 10)` | `utils/date.ts`의 `getAsOfDate` |
| 카드 지역 줄 | `announcements/receipt.ts`의 `getRegionLine`, 타입은 `announcements/types.ts`의 `NoticeRegionSummary` | `utils/region/region.ts`·`utils/region/types.ts` |
| 조사 붙이기 | `withAnd` 2벌(`multipleApplication/wording.ts`, `onboarding/summary.ts`, 동작이 다름) | 새 파일 `utils/korean.ts`의 `appendAndParticle` |
| 시·도 코드 찾기 | `findProvinceCode` 3벌(`RegionField`, `profileMapping`, `profileDraft`) | `utils/region/regionData.ts`의 `findProvinceCode` |
| 신청 주소 | `getApplicationPath` 2벌(`application/api.ts`, `documentCheck/api.ts`) | `application/api.ts`에서 내보내고 `documentCheck/api.ts`가 import |
| 공고 상태 탭 목록 | `statusTab.ts`·`StatusTabs.tsx`·`useNoticeSearch.ts`에 같은 배열 3개 | `statusTab.ts`의 `STATUS_TABS`를 내보내 씀 |

그대로 둔 것:

- `announcements/receipt.ts`의 접수일 줄·배지·카드 윗줄: 공고 목록과 공고 상세만 쓴다. 공고 상세는 다른 import(`queryKeys`, 타입)로도 `announcements`를 쓰므로 옮겨도 의존이 끊기지 않는다.
- `evidence/routeParams.ts`: 쓰는 5곳이 모두 같은 파일에서 `EvidenceSheet`와 근거 타입도 가져온다. 옮겨도 끊기는 의존이 없다.
- `utils/dateInput.ts`: 날짜 입력 칸 전용(`formatDateInput`, `parseDateInput`, `isFutureDate`, `getFullAge`)으로 남겼다.

`src/features/README.md`의 「`announcements/receipt.ts`는 -720에서 `utils/`로 옮긴다」 문장을 위 결과로 고쳤다.

## 3. 코드

- **동작을 그대로 둔 근거**
  - 오늘 날짜 4벌은 같은 계산이다. 화면 3곳의 `getDeviceToday()`를 `getTodayDateKey()`로 바꿨다. mock 기준일(`MOCK_TODAY`)과 서류 체크의 「서버 `asOf` 먼저」 순서는 그대로다.
  - 점 찍기 5벌은 `replaceAll`, `replace(/-/g)`, `split·join`으로 쓰는 법만 달랐고 결과는 같다.
  - `findProvinceCode`는 못 찾으면 `undefined`를 돌려준다. 저장 요청에 넣는 두 곳은 지금처럼 `value` 키가 빠진다. `RegionField`만 `?? null`을 붙여 기존 `null` 판단을 유지했다. 지역 사전의 코드가 겹치지 않으므로(테스트로 확인 중) `regionEntries.find` 대신 기존 `byCode` 맵을 쓴다.
  - `getRegionLine`의 인자는 `Pick<NoticeListItem, 'region'>`에서 `{ region: NoticeRegionSummary | null }`로 바꿨다. 같은 모양이라 부르는 곳(공고 카드, 신청 기록)은 그대로다.
  - `STATUS_TABS`는 `readonly AnnouncementStatusTab[]`로 내보낸다. 주소 값 검사는 `(STATUS_TABS as readonly string[]).includes`로 문자열을 그대로 비교한다. 순서가 같아서 탭 순서·밑줄 위치·검색 건수 짝짓기가 그대로다.
- **조사 붙이기는 `wording.ts` 방식으로 합쳤다**
  - 뒤에서부터 한글 글자를 찾아 받침을 본다. BE가 「…모집 공고(2026.11.05.)」 같은 원문 제목을 줄 때 괄호·숫자를 건너뛰기 위한 방식이다.
  - 온보딩 요약에 들어가는 값은 관계 이름 7개(`RELATION_LABELS`)와 「부모 2명」 같은 꼴이라 항상 한글로 끝난다. 그래서 두 방식의 결과가 같다.
  - 이름은 `utils/README.md`의 「동사 + 대상」에 맞춰 `appendAndParticle`로 지었다.
  - 숫자로 끝나는 이름은 읽는 소리와 다를 수 있다(「1」은 「일」이지만 앞 한글을 본다). 지금 동작 그대로이고 고치지 않았다.
- **새로 생긴 기능 간 의존은 없다**
  - `documentCheck/api.ts` → `application/api.ts`는 새 import지만, `documentCheck` 화면이 이미 `application/api`를 쓰고 있다.
  - `application/api.ts`는 `documentCheck`를 import하지 않는다. `import/no-cycle`도 통과했다.
- **테스트는 옮긴 함수 옆으로 옮겼다**
  - `getAsOfDate` 시험은 `receipt.test.ts`에서 `utils/date.test.ts`로 옮겼다.
  - `getTodayDateKey`(`now` 인자)·`formatDotDate` 시험은 새로 넣었다.
  - `getRegionLine`·`findProvinceCode` 시험은 `utils/region/region.test.ts`에 새로 넣었다(원래 없었음).
  - `appendAndParticle` 시험은 `utils/korean.test.ts`에 새로 넣었다.
- **큰 화면은 import 줄과 함수 정의 삭제만 고쳤다**: `HomeScreen`, `ScheduleScreen`, `DocumentChecklistScreen`, `HousingDetailScreen`, `AnnouncementListScreen`, `NoticeSearchScreen`.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint -- --no-cache` (`frontend/`) | 오류·경고 0(rebase 뒤 c92fbd21 기준). 처음에 나온 경고 1개(`DocumentChecklistScreen`의 쓰지 않는 `DateKey`)는 지움 |
| `npm run typecheck` | 성공(rebase 뒤) |
| `npm run format:check` | 성공(rebase 뒤) |
| `npm test` | 82개 묶음, 920개 테스트 통과(rebase 뒤) |
| 정의 검색: `getDeviceToday`, `formatNoticeDate`, `function formatDotDate`, `function findProvinceCode`, `function withAnd`, `function getApplicationPath`, `function getAsOfDate`, `function getRegionLine`, `asOf.slice(0, 10)` | 정의가 한 곳씩만 남음. `asOf.slice(0, 10)`은 `utils/date.ts`에만 있음 |
| 로컬 웹(mock 모드, `npx expo start --web`) 홈 | 공고 일정(10월 25일 – 31일, 10.30 (금) 17:00 마감), 상태별 건수(접수 전 5·접수 중 12·접수 마감 3) |
| 공고 목록 `?status=beforeReceipt`·`?status=receiving` | 주소의 탭이 열림. 카드 윗줄(내일 접수 시작!, 마감 D-2), 지역 줄(서울 강서구 외 2곳), 접수일(2026.10.29 ~ 2026.10.31) |
| 공고 검색(「행복」) | 탭별 건수가 접수 전 2·접수 중 1·접수 마감 21 순서로 보임 |
| 일정 탭 | 2026년 10월 달력과 접수 일정 |
| 신청 관리 | 다음 할 일 D-12·D-7, 중복신청 안내 줄(앞으로 영향·다른 공고 신청 불가·상태 확인) |
| 공고 상세 | 접수일 줄, 전체 일정, 공고문 「현재 버전 · 2026.10.02」 |
| 주택 상세(`unit-dasan`) | 「공고일 2026.10.16」(머리)과 보증금 전환 계산기의 「공고일 2026.10.16 기준 · …」 |
| 서류 체크(`mock-record-1`) | 마감 D-7, 제출 마감 10.30 (금), 서류 목록 |

- 화면에서 보지 못한 것
  - 조사가 붙는 중복신청 문장(「…과 공고일이 같은 같은 상품이라…」, 예비 교체 안내): 신청 관리의 「중복신청 모음」 시나리오를 눌렀지만 화면에서 해당 문장을 찾지 못했다. `wording.test.ts`(「서울 청년매입과…」, 「서울 국민임대와…」)와 `mocks.test.ts`(「수원 행복주택과…」)가 통과해 문장은 테스트로 확인했다.
  - 온보딩 최종 확인의 「…과 등록」: 화면은 보지 못했다. `summary.test.ts`(「배우자·자녀·부모 2명·조부모 1명과 등록」)가 통과했다.
  - 앱(iOS·Android) 실기기 확인은 하지 않았다.
- 최신 기준 브랜치 반영 여부
  - 작업 중 `origin/develop`에 -724·-678·-675가 머지됐다.
  - 커밋 뒤 `origin/develop` c92fbd21로 rebase했다. 충돌 없음(`HomeScreen.tsx` 포함). `npm ci` 뒤 위 lint·typecheck·format·test를 다시 돌려 통과했고, 정의 검색도 다시 했다. 화면 확인은 rebase 전에 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - `home` → `announcements`(타입 `AnnouncementStatusTab`), `announcementDetail` → `announcements`·`evidence`, 화면 → `evidence`(근거 시트) 의존은 남는다.
  - -720 전부터 있던 기능 간 양방향 쌍 두 개는 범위 밖이라 남겼다: `announcements` ↔ `announcementDetail`(목록 화면이 상세 주소를 만들 때 `filterContext`를 씀), `evidence` ↔ `announcementDetail`(근거 시트·뷰어가 `announcementDetail/api`의 `getFileAccess`를 씀). 뒤의 것은 `getFileAccess`를 `evidence/api`로 옮기면 끊을 수 있다.
- 전달 상태: 커밋 2개(refactor, docs), `origin/develop` c92fbd21 기준. push는 이 문서를 고친 뒤 하고, MR 생성·머지는 사람이 한다. `src/utils`·`src/components/form` 공용 코드 변경이라 담당자 승인이 필요하다.
