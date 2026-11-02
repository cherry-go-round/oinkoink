# S15P31A303-327 — [FE][NTC] 공고 목록·검색·필터 API 연동

## 1. 머리말

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327)
- 브랜치: `feat/S15P31A303-327-notice-list-api` (origin/develop `561b231`에서 분리)
- 계획서: [S15P31A303-327 계획](../../plan/frontend/S15P31A303-327-notice-list-api.md)
- 한 줄 요약: 공고 목록(01)을 화면 안 목 배열에서 A11~A13 계약(`docs/api/notice-analysis-api.md` 17~19장) 호출로 바꿨다. 20건씩 이어 불러오기, 필터 시트 건수(A13)·선택지(A12), FE의 D-day·배지 계산이 들어갔다. 서버(-353) 전이라 같은 모양의 mock 응답으로 돌린다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/api/client.ts` (공용) | `ApiQuery` 타입. 배열 값은 같은 이름으로 반복해 붙인다(`?agency=LH&agency=SH`). mock 모드에서도 query를 넘긴다 |
| `frontend/src/api/mocks/index.ts` (공용) | 응답 함수가 query를 받는다. `GET /notices`·`/notices/filter-options`·`/notices/count` 경로 |
| `frontend/src/features/announcements/types.ts` | A11 `NoticeListResponse`·`NoticeListItem`(`receipt`·`region`·`assessment`), A12 `NoticeFilterOptions`, A13 `NoticeCountResponse`, FE 배지 `NoticeBadge`. 목 전용 칸(`badges`·`statusTab`·`regions`) 삭제 |
| `frontend/src/features/announcements/api.ts` | 새 파일: `listNotices`, `getNoticeFilterOptions`, `countNotices`. 탭 → `receiptStatus`, 관심 지역 → 지역 이름 |
| `frontend/src/features/announcements/receipt.ts` | 새 파일: `asOf`·`receipt`로 접수일 줄·배지·지역 줄 |
| `frontend/src/features/announcements/hooks/` | 새 파일: `useNoticeList`(쪽 이어 붙이기), `useNoticeCount`(A13), `useNoticeFilterOptions`(A12) |
| `frontend/src/features/announcements/mocks.ts` | Figma 카드 10건을 A11 모양으로 옮김 + 개발용 마감 카드 20건. mock 거르기·정렬·쪽 나누기 |
| `frontend/src/features/announcements/filters.ts` | 목 거르기를 mocks.ts로 옮기고 화면용 함수만 남김 |
| `frontend/src/features/announcements/labels.ts` | 신청대상에 `JOB_SEEKER`(취업준비생) 추가 |
| `frontend/src/features/announcements/components/AnnouncementCard.tsx` | 새 접수일 줄·배지, 「총 n호」 |
| `frontend/src/features/announcements/components/FilterSheet.tsx` | 건수는 A13, 선택지는 A12 값만 |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | `ScrollView` → `FlatList`, 끝에서 다음 쪽, 건수는 `totalCount`, 불러오기·오류 표시 |

## 3. 코드

- **mock도 같은 길로**: 화면은 `requestApi`만 부르고, mock 모드에서는 `api/mocks`가 목 데이터를 쿼리대로 걸러 A11 모양으로 돌려준다(325·326과 같은 방식). 서버가 생기면 `EXPO_PUBLIC_USE_MOCK`만 끈다. mock 쪽은 계약의 거르기(축 안 OR·축끼리 AND, 전국 공고는 모든 지역에 포함, `receiptStatus` 없으면 `UPCOMING`+`OPEN`)와 고정 정렬(접수 중 마감 임박순 → 접수 예정 시작 임박순 → 마감 최신순)을 흉내 낸다.
- **D-day·배지는 FE**: 서버는 `asOf`와 `receipt`만 준다. 기기 시계 대신 `asOf` 날짜로 센다. 확정(`FIXED`) 날짜에만 배지를 붙이고, 취소 공고는 '공고 취소'만 보인다. 접수 행이 여러 개(`rounds[]`)면 카드에는 '유형별 접수일 상이'로 줄인다. 수시 접수·추후 공지·개별 안내·일정 미확인은 문구로 둔다.
- **쪽 이어 붙이기**: 탭·필터가 바뀌면 첫 쪽부터 다시 부르고, 늦게 온 이전 조건의 응답은 버린다. 다음 쪽이 실패해도 받은 카드는 두고 아래에 '다시 시도'를 띄운다.
- **지역 쿼리**: 관심 지역 `{경기, 구리시}` → `경기 구리시`, 시·도 전체 → `경기`. 전국을 고르면 지역으로 거르지 않는다.
- **필터 시트**: 고를 때마다 A13으로 다시 세고 마지막 조건의 결과만 쓴다. 세는 동안 버튼은 '공고 보기'. 선택지는 A12 값만, 이미 고른 값은 선택지에서 빠져도 끌 수 있게 남긴다. 선택지를 못 받으면 전체 코드를 보여 준다.
- **공용 코드 변경**: `api/client.ts`·`api/mocks/index.ts`. 쿼리 배열 지원과 mock에 query 전달만 더했고 기존 호출은 그대로 동작한다. mock 경로가 목록 목 데이터를 가져오므로 `announcements/mocks.ts`는 `api.ts`를 가져오지 않게 했다(순환 참조 방지).
- **열린 질문(추천안대로 진행)**: 판정 배지·결과 필터는 응답 칸만 받고 화면에 그리지 않았다(Figma 보류). 검색은 `q`를 mock에서 거를 수 있게만 두고 화면은 만들지 않았다. 상세로 필터 컨텍스트 넘기기는 A1에 받을 칸이 없어 하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| Android 에뮬레이터(Pixel_8, Expo Go, mock) 접수 중 탭 | 3건. 「오늘 17:00 마감」·「마감 D-2」(빨강)·「마감 D-5」 — 이전 Figma 배지와 같음. 「GH · 경기 수원시 외 3곳 · 총 2,244호」, 전국 공고는 「LH · 전국」 |
| 접수 전 탭 | 3건. 「내일 접수 시작!」, 순위별 접수 공고는 「유형별 접수일 상이」+「접수 시작 D-6」, 「접수 시작 D-8」 |
| 마감 탭 | 23건, 최근 마감순. 「공고 취소」 배지. 끝까지 내리면 21~23번째(개발용 18~20)가 붙어 다음 쪽 불러오기 확인 |
| 필터 시트 | 선택지가 A12 값만(취업준비생·영구임대 등 목 공고에 없는 값은 안 보임). 접수 전 탭에서 전세임대를 고르면 「공고 0건 보기」 |
| 0건 적용 | 「현재 조건에 해당하는 접수 전 공고가 없어요.」 + 필터 초기화 → 누르면 3건으로 돌아옴 |
| 카드 누름 | 공고 상세로 이동 |

- 생략·실행 불가 항목과 이유:
  - 실제 서버 확인: -353 미배포라 하지 못했다.
  - 목록 오류·다음 쪽 실패 화면: mock이 실패하지 않아 눈으로 보지 못했다(코드 경로만 있음).
  - 수시 접수·추후 공지·개별 안내·일정 미확인 문구: 목 공고에 없는 형태라 화면에서 보지 못했다.
- 최신 기준 브랜치 반영 여부: origin/develop `561b231`에서 분리, 작업 직후 새 커밋 없음.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 1·2 '실제 데이터'·'서버 응답과 일치': mock으로만 확인. -353 배포 후 확인 필요.
  - 3 판정 요청 실패 표시: 판정 배지를 그리지 않아 지원 불가로 보일 일은 없지만, '판정 결과를 불러오지 못했어요 · 다시 시도'·결과 필터는 디자인이 나오면 붙인다.
  - 4 상세로 필터 컨텍스트 넘기기: A1에 받을 칸이 없어 하지 않았다. BE(지영님)에게 확인 필요.
  - 검색 화면: 없음(별도 티켓 필요).
- 남은 작업·위험:
  - 지역 이름 표기(「경기」/「경기도」)는 계약상 -351 기준으로 맞출 예정이라 바뀔 수 있다.
  - 공용 코드(`api/client.ts`·`api/mocks/index.ts`) 변경이라 담당자 승인이 필요하다.
  - `useKeyedRequest`를 공고 상세 폴더에서 가져다 쓴다. 공용 위치로 옮기는 건 범위 밖이라 두었다.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
