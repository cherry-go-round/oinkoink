# S15P31A303-480 — 전체 필터 선택지를 고정 목록으로 바꾸고 A12 삭제 (FE)

## 1. 머리말

- 티켓: [S15P31A303-480](https://ssafy.atlassian.net/browse/S15P31A303-480)
- 브랜치: `fix/S15P31A303-480-filter-full-options`
- 계획서: [S15P31A303-480-filter-full-options.md](../../plan/frontend/S15P31A303-480-filter-full-options.md)
- 한 줄 요약: 전체 필터 시트가 A12 응답으로 선택지를 거르지 않고 공급유형 8개·신청대상 6개·공급주체 3개를 항상 보여 준다. FE의 A12 호출 코드를 지웠다.
- BE의 A12 삭제는 다른 MR이다: 브랜치 `refactor/S15P31A303-480-remove-filter-options-api`, 결과 문서 `docs/result/backend/S15P31A303-480-remove-filter-options-api.md`(그 MR에 있다).

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `frontend/src/features/announcements/components/FilterSheet.tsx` | A12 호출과 `ChoiceChips`의 `options` prop·거르는 분기 삭제. `labels`의 전체 코드를 그린다 |
| `frontend/src/features/announcements/hooks/useNoticeFilterOptions.ts` | 삭제 |
| `frontend/src/features/announcements/api.ts` | `getNoticeFilterOptions` 삭제 |
| `frontend/src/features/announcements/queryKeys.ts` | `filterOptions` 삭제 |
| `frontend/src/features/announcements/types.ts` | `NoticeFilterOptions` 삭제 |
| `frontend/src/features/announcements/mocks.ts` | `mockNoticeFilterOptions`와 여기서만 쓰던 `ALL_*` 목록 삭제 |
| `frontend/src/api/mocks/index.ts` | `/notices/filter-options` mock 경로 삭제 |

`labels.ts`는 고치지 않았다. 선택지와 순서는 전부터 이 파일에 있었다.

## 3. 코드

**원인.** 시트가 A12 응답에 있는 값만 칩으로 그렸다. A12는 노출 범위 안에 공고가 있는 값만 주므로, 실서버에서 신청대상 4개·공급유형 4개·공급주체 LH 1개만 보였다. 코드에 정의된 목록(FE `labels.ts`, BE 입력 검증)은 값과 순서가 같다.

**고정 목록으로 바꾼 이유.** 선택지의 코드·문구·순서는 FE가 갖고 있어서, 서버가 새 코드를 내려 줘도 그리지 못한다. A12의 범위는 전국·세 탭 전체라 화면(현재 탭·관심 지역)에서 0건인 값을 걸러 주지도 못했다. 공고가 없는 값은 A13 건수 「공고 0건 보기」로 알린다.

**`ChoiceChips`.** `options`가 없어져 「이미 고른 값은 선택지에서 빠져도 남긴다」는 분기도 필요 없다. `Object.keys(labels)`를 그대로 그린다.

**이미 설치된 앱.** 고치기 전 FE는 A12를 계속 부른다. BE MR이 A12를 지우면 그 요청은 실패하고, 고치기 전 코드는 선택지를 못 받으면 전체 목록을 보여 주므로 화면은 깨지지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공. 경고·오류 없음 |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npm test` | 성공. 33개 묶음, 479개 시험 통과 |
| rebase 후 `npm run lint`·`format:check`·`typecheck`·`test` 재실행 | 모두 성공. 마지막 실행(기준 c50f771)은 33개 묶음, 500개 시험 통과. 늘어난 시험은 develop에서 들어왔다 |
| 남은 참조 검색(`filter-options`·`NoticeFilterOptions`·`useNoticeFilterOptions`·`filterOptions`·`mockNoticeFilterOptions`, `frontend/src`) | 없음 |
| mock 모드 웹 실행(`expo start --web`) → 공고 탭 → 전체 필터 | 신청대상 6개, 공급유형 8개, 공급주체 3개가 보인다. 목 공고에 없는 취업준비생·영구임대·공공임대·장기전세도 보인다 |
| 같은 화면에서 영구임대 선택 | 버튼이 「공고 0건 보기」로 바뀐다. 누르면 목록이 「접수 중 공고 0건」과 필터 초기화 안내를 보여 준다. 콘솔 오류 없음. `filter-options` 요청 없음 |

- 생략·실행 불가 항목과 이유: 실서버 화면은 확인하지 못했다. 로그인과 배포가 필요하다. Android 기기 화면도 확인하지 않았고 웹 화면만 확인했다. FE 시험은 추가하지 않았다. 지운 코드만 있고 `FilterSheet`에는 전부터 시험이 없다.
- 최신 기준 브랜치 반영 여부: 처음 검사는 `origin/develop` 9a295fc 기준이다. 커밋 뒤 develop이 계속 앞서가 `origin/develop`에 세 번 rebase했다(fe4f7e6, 1c0ed39, c50f771). 충돌은 없었다. `frontend/src/api/mocks/index.ts`가 양쪽에서 바뀌었지만 서로 다른 줄이다. rebase할 때마다 위 검사를 다시 돌렸다. mock 화면 확인은 rebase 전에 한 번 했고 다시 하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」. BE의 A12 삭제(완료 기준 4)는 BE MR에서 충족한다.
- 남은 작업·위험:
  - SH·GH 공고가 노출 범위에 없으면 SH·GH를 골라도 0건이다. 데이터 문제라 이 작업의 범위가 아니다.
  - 같은 코드 목록이 FE `labels.ts`와 BE 입력 검증에 따로 있다. 코드를 더할 때 양쪽을 함께 고쳐야 한다.
  - 실서버 화면은 배포 뒤 사람이 확인해야 한다.
- 전달 상태: 커밋했다. push·MR은 담당자 허락(11/06)을 받아 이 문서 커밋 뒤에 한다. 머지는 사람이 한다.
