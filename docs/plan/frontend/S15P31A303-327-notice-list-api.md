# S15P31A303-327 — [FE][NTC] 공고 목록·검색·필터 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327)
- 브랜치: `feat/S15P31A303-327-notice-list-api` (origin/develop `561b231`에서 분리)
- 완료 기준(Jira):
  - [ ] 01이 실제 데이터로 보이고 스크롤로 다음 페이지를 불러온다
  - [ ] 필터·검색 결과가 서버 응답과 일치하고, 0건이면 '조건에 맞는 공고가 없어요'와 필터 초기화가 나온다
  - [ ] 판정 요청 실패 상태가 지원 불가로 보이지 않는다
  - [ ] 상세 진입 시 넘긴 필터 컨텍스트가 경로·모집 구분 기본 선택에 반영된다
- 크기: 큼. 공용 코드(`api/client.ts`, `api/mocks/index.ts`)를 바꾸고 화면 데이터 흐름이 바뀐다.

## 왜 필요한가

공고 목록(01)은 화면 안 목 배열을 직접 거른다. 11/02에 A11~A13 계약(`docs/api/notice-analysis-api.md` 17~19장)이 정해졌지만 BE 구현(-353, 석호님)은 진행 중이다. 이번 작업은 **화면을 계약 모양의 API 호출로 바꾸고, 서버가 생기기 전까지는 같은 모양의 mock 응답으로 돌린다**(325·326과 같은 방식). 서버가 생기면 `EXPO_PUBLIC_USE_MOCK`만 끄고 실제 데이터로 확인한다.

## 계약과 지금 코드의 차이

| 항목 | 지금 | A11~A13 계약 |
| --- | --- | --- |
| 데이터 | 화면이 목 배열을 직접 거름 | `GET /notices` 20건씩, `hasNext`·`totalCount` |
| 탭 | `beforeReceipt`·`receiving`·`closed` | `receiptStatus` `UPCOMING`·`OPEN`·`CLOSED` |
| 지역 | `{province, district}` | `region=경기`·`region=경기 구리시`(여러 번 반복) |
| D-day·배지 | 목 데이터가 미리 계산한 `badges` | 서버는 `asOf`·`receipt`만, 배지는 FE가 계산 |
| 접수일 줄 | `period`·`variesByType`… | `receipt.dateStatus`·`start`·`end`·`rolling`·`rounds[]` |
| 카드 추가 칸 | — | `totalUnits`(총 n호), `canceled`·`corrected`, `assessment`(판정 배지) |
| 필터 시트 건수 | 목 배열을 다시 거름 | `GET /notices/count` |
| 필터 선택지 | 고정 목록 | `GET /notices/filter-options`(공고가 있는 값만) |
| 같은 이름 반복 쿼리 | `requestApi`가 값 하나만 받음 | `?agency=LH&agency=SH` |

## 할 일 — 파일 단위

- `frontend/src/api/client.ts`(공용): `query` 값에 배열을 허용해 같은 이름으로 반복해 붙인다. mock 모드에서도 query를 응답 함수에 넘긴다.
- `frontend/src/api/mocks/index.ts`(공용): `GET /notices`·`/notices/filter-options`·`/notices/count` mock 경로. 응답 함수가 query를 받아 목 공고를 거르고 20건씩 자른다.
- `frontend/src/features/announcements/types.ts`: A11 `NoticeListResponse`·`NoticeListItem`(`receipt`·`region`·`assessment`), A12 `NoticeFilterOptions`, A13 응답, 요청 조건 타입. 기존 `badges`·`statusTab`·`regions` 같은 목 전용 칸은 지운다.
- `frontend/src/features/announcements/api.ts`(새 파일): `listNotices`, `getNoticeFilterOptions`, `countNotices`. 탭·필터 → 쿼리 변환(탭 → `receiptStatus`, 관심 지역 → 지역 이름, 전국은 생략).
- `frontend/src/features/announcements/receipt.ts`(새 파일): `asOf`·`receipt`로 접수일 줄과 배지(접수 시작 D-n, 내일 접수 시작!, 마감 D-n, 오늘 HH:MM 마감, 공고 취소, 정정)를 만든다. 수시 접수·순위별 접수(`rounds[]`)·추후 공지·개별 안내·일정 미확인 문구 포함.
- `frontend/src/features/announcements/mocks.ts`: 목 카드 10건을 A11 `items[]` 모양으로 옮긴다(기준 시각 `2026-10-28T09:30:00+09:00`). mock 거르기는 `filters.ts`의 기존 규칙을 mock 쪽에서 쓴다.
- `frontend/src/features/announcements/filters.ts`: 화면용 함수(칩 문구·초기화)만 남기고, 목 거르기는 mock 전용으로 옮긴다.
- `frontend/src/features/announcements/hooks/useNoticeList.ts`(새 파일): 탭·필터가 바뀌면 0쪽부터 다시, 끝에 닿으면 다음 쪽. 로딩·오류·다시 시도. 필터 시트용 `useNoticeCount`(A13)·`useNoticeFilterOptions`(A12)도 같은 폴더에 둔다.
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: `ScrollView` → `FlatList`(끝에서 다음 쪽), 건수는 `totalCount`, 오류 시 '다시 시도'(공통 오류 컴포넌트 -204 전 임시).
- `frontend/src/features/announcements/components/AnnouncementCard.tsx`: 새 접수일 줄·배지, 「총 n호」(값이 있을 때만).
- `frontend/src/features/announcements/components/FilterSheet.tsx`: 건수를 A13으로 비동기 갱신(고르는 동안 마지막 요청만 반영), 선택지는 A12 값만 보인다.
- 결과 문서: `docs/result/frontend/S15P31A303-327-notice-list-api.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check` (`frontend/`).
- 접수일·배지 계산 → 기준 시각 10/28 09:30에서 기존 Figma 카드 배지와 같은지(오늘 17:00 마감, 내일 접수 시작!, 접수 시작 D-8, 마감 D-n).
- 에뮬레이터(mock) → 탭 3개 목록·건수, 필터 적용·필터 시트 건수, 0건 빈 화면과 필터 초기화, 카드 눌러 상세 이동.
- 페이지 → mock 목록을 20건 넘게 만들어 끝까지 내리면 다음 쪽을 불러오는지.
- 실제 서버 → -353이 배포되면 mock을 끄고 확인. 그 전에는 '실제 데이터' 완료 기준을 미충족으로 남긴다(325·326처럼 Jira 진행 중 유지).

## 하지 않을 것

- 검색 화면: 지금 검색 화면이 없다. API 함수에 `q`만 열어 두고 화면은 만들지 않는다(열린 질문 2).
- 정렬 팝오버·마감 조회기간: 계약상 고정 정렬·30일 고정이라 만들지 않는다.
- 「지역을 확인하지 못한 공고 N건」 줄: Figma에 없다. 응답 칸만 받아 둔다.
- 실제 서버 확인(-353 배포 후).

## 열린 질문

1. **판정 배지·결과 필터**: 티켓에는 있지만 Figma 01에서 「내 판정」 필터 그룹이 '보류 · 숨김'이고 카드 판정 배지 디자인도 없다. → 추천: 응답 칸(`assessment`·`resultFilter`)과 쿼리(`result`)는 계약대로 받되, **화면에는 이번에 그리지 않고** 디자인이 나오면 붙인다. 이 경우 완료 기준 3은 '판정 배지를 그리지 않으므로 지원 불가로 보일 일이 없다'로 남긴다.
2. **검색**: 검색 화면(Figma)이 없다. → 추천: 이번엔 `q` 파라미터만, 화면은 별도 티켓.
3. **상세로 필터 컨텍스트 넘기기**: A1 요청에 신청자 유형·지역을 받는 칸이 계약에 없다. → 추천: 이번 범위에서 빼고 BE(지영님)에게 A1에 넘길 방법을 묻는다. 완료 기준 4는 미충족으로 남긴다.
