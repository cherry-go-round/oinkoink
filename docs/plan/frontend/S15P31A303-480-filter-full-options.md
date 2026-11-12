# S15P31A303-480 — 전체 필터 선택지를 고정 목록으로 바꾸고 A12 삭제

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-480
- 브랜치: FE `fix/S15P31A303-480-filter-full-options`, BE `refactor/S15P31A303-480-remove-filter-options-api`
- 크기: 큼. 공개 API(A12)를 삭제하고 FE·BE 두 파트를 고친다. 주 담당 파트는 FE다.
- 완료 기준(3·4번은 처음 티켓 본문과 다르다. 아래 「티켓과 달라지는 점」 참고):
  - [ ] 전체 필터 시트에 공급유형 8개, 신청대상 6개, 공급주체 3개가 항상 보인다
  - [ ] 공고가 없는 값을 골라도 오류 없이 「공고 0건 보기」가 보인다
  - [ ] FE의 A12 호출과 관련 코드(hook·API 함수·query key·타입·mock)를 지운다
  - [ ] BE의 A12(`GET /api/notices/filter-options`)와 관련 코드·테스트를 지우고, API 명세에서 A12를 지운다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성

### 티켓과 달라지는 점

처음 티켓 본문은 「BE 변경 없음, FE만 A12를 쓰지 않는다, 명세에 FE 미사용을 적는다」로 정했다(11/06). 이 계획은 A12 자체를 지운다. 담당자 확인(11/06)으로 티켓 본문도 이 계획에 맞게 고친다.

| 완료 기준 | 티켓 본문 | 이 계획 |
| --- | --- | --- |
| 3 | FE의 A12 호출 제거 | 같음 |
| 4 | 명세에 「FE는 A12를 쓰지 않는다」 기록 | BE의 A12 삭제, 명세에서 A12 삭제 |

## 왜 필요한가

- 시트가 A12 응답에 있는 값만 그려서, 실서버에서 신청대상 4개·공급유형 4개·공급주체 LH 1개만 보인다. 사용자는 SH·GH를 지원하지 않는 것으로 읽는다.
- A12는 「공고가 있는 값」만 주지만 범위가 전국·세 탭 전체라, 화면(현재 탭·관심 지역)에서 0건인 값을 걸러 주지 못한다. 0건 안내는 A13 건수가 이미 한다.
- 선택지의 코드·문구·순서는 FE `labels.ts`가 갖고 있다. 서버가 새 코드를 내려 줘도 FE가 그리지 못하므로 동적으로 받는 이점이 없다.
- FE가 쓰지 않으면 A12는 호출자가 없는 API로 남는다. 같이 지운다.

## MR 나누기

MR을 FE와 BE 두 개로 올린다. 서로 기다리지 않고 어느 쪽이 먼저 머지돼도 된다.

| MR | 브랜치 | 담는 것 |
| --- | --- | --- |
| FE | `fix/S15P31A303-480-filter-full-options` | 아래 「FE」, 이 계획서, FE 결과 문서 |
| BE | `refactor/S15P31A303-480-remove-filter-options-api` | 아래 「BE」·「문서」, 이 계획서, BE 결과 문서 |

- BE가 먼저 머지되면: 현재 FE는 선택지를 못 받으면 전체 목록을 보여 주므로 화면이 깨지지 않는다.
- FE가 먼저 머지되면: A12는 호출자 없이 남아 있다가 BE MR에서 지워진다.
- 계획서는 한 번만 쓴다(주 담당 파트 FE). 두 브랜치가 같은 계획서 커밋에서 갈라지게 해서 두 MR 모두 계획서를 담는다.
- 결과 문서는 MR마다 쓴다: `docs/result/frontend/S15P31A303-480-filter-full-options.md`, `docs/result/backend/S15P31A303-480-remove-filter-options-api.md`.

## 할 일 — 파일 단위

### FE

- `frontend/src/features/announcements/components/FilterSheet.tsx`: `useNoticeFilterOptions` 호출과 `ChoiceChips`의 `options` prop·거르는 분기를 지운다. `labels`의 전체 코드를 그린다. 머리 주석의 「선택지는 A12로 받는다」를 고친다.
- `frontend/src/features/announcements/hooks/useNoticeFilterOptions.ts`: 삭제.
- `frontend/src/features/announcements/api.ts`: `getNoticeFilterOptions`와 타입 import 삭제.
- `frontend/src/features/announcements/queryKeys.ts`: `filterOptions` 삭제.
- `frontend/src/features/announcements/types.ts`: `NoticeFilterOptions` 삭제.
- `frontend/src/features/announcements/mocks.ts`: `mockNoticeFilterOptions`와 여기서만 쓰는 `ALL_AGENCIES`·`ALL_DISPLAY_TYPES`·`ALL_APPLICANT_TYPES`, 타입 import 삭제.
- `frontend/src/api/mocks/index.ts`: `/notices/filter-options` mock 경로와 import 삭제.

### BE

- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`: `findFilterOptions` 삭제, 클래스 주석의 「선택지」 삭제.
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListController.java`: `findFilterOptions` 삭제.
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java`: `findFilterChoices` 삭제. 순서용 목록 `DISPLAY_TYPES`·`APPLICANT_ORDER`는 쓰는 곳이 없어지므로 입력 검증용 `Set` 상수(`DISPLAY_TYPE_CODES`·`APPLICANTS`)만 남긴다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeFilterChoices.java`: 삭제.
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeListServiceTest.java`: `filterChoicesExcludeOldClosedNoticesAndPreserveApplicantOrder` 삭제.
- `backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java`: A12 호출과 인증 확인 목록의 A12 경로 삭제.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: A12 경로가 문서에 없음을 확인하도록 바꾼다(같은 파일의 -355 삭제 확인과 같은 형식).
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`: `presentation` 책임의 「A12 선택지」 삭제.

### 문서

- `docs/api/notice-analysis-api.md`: 빠른 탐색 표·전체 Endpoint 목록의 A12, 「A12 필터 선택지」 절 삭제. 변경 이력에 「11/06 A12 삭제(-480)」를 더한다. 내용은 삭제 이유, 선택지는 FE 고정 목록(공급유형 8·신청대상 6·공급주체 3)이라는 점, 같은 코드 목록이 BE 입력 검증에도 있어 코드를 더할 때 양쪽을 함께 고친다는 점이다. A12 번호는 다시 쓰지 않는다.
- `docs/api/notice-list-api.md`: A12 행과 설명 삭제, 「세 경로」를 두 경로로 고친다.

## 검증 — 단계 → 확인 방법

- 남은 참조 → 저장소에서 `filter-options`·`findFilterChoices`·`NoticeFilterChoices`·`NoticeFilterOptions`·`useNoticeFilterOptions`를 검색해 과거 계획서·결과 문서 외에는 없는지 확인
- FE 검사 → `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`
- BE 검사 → `backend/`에서 `./gradlew build`(Docker 필요. 실행하지 못하면 사유를 결과 문서에 적는다)
- 완료 기준 1 → mock 모드로 앱을 띄워 시트에 8·6·3개가 보이는지 확인. 목 공고에 없는 취업준비생·영구임대·공공임대·장기전세가 보여야 한다
- 완료 기준 2 → 같은 화면에서 영구임대를 골라 「공고 0건 보기」가 보이고 오류가 없는지 확인. BE는 허용 코드면 400을 내지 않는다(`NoticeListService.validate`)
- 이미 설치된 앱 → A12를 계속 부른다. 삭제 후 이 경로가 성공 응답을 주지 않는지 BE 테스트로 확인한다. 현재 FE는 선택지를 못 받으면 전체 목록을 보여 주므로(`FilterSheet.tsx` 40행) 구버전 앱도 전체 목록이 보인다
- 실서버 화면 → 배포 뒤 사람이 확인한다. 이 작업에서는 확인하지 못한다

## 하지 않을 것

- 코드 목록을 FE·BE 한 곳에서 관리하게 만드는 일(코드 생성·공용 스키마)
- 과거 계획서·결과 문서(-327·-353·-389·-453)의 A12 서술 수정
- 목록 필터 「한부모」와 상세 「한부모가족」 문구 통일
- SH·GH 공고가 노출 범위에 없는 데이터 문제. 고친 뒤에도 SH·GH를 고르면 0건일 수 있다
- A11·A13 계약 변경

## 열린 질문

없음. 아래는 담당자 확인(11/06)으로 정했다.

- Jira 티켓 본문의 결정과 완료 기준 3·4를 이 계획에 맞게 AI가 고친다.
- 명세의 A12 절은 지우고 변경 이력에만 남긴다.
- BE 담당자가 티켓 담당자 본인이라 별도 승인은 받지 않는다.
- MR은 FE·BE 두 개로 올린다.
