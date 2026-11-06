# S15P31A303-480 — 전체 필터 선택지를 고정 목록으로 바꾸고 A12 삭제 (BE)

## 1. 머리말

- 티켓: [S15P31A303-480](https://ssafy.atlassian.net/browse/S15P31A303-480)
- 브랜치: `refactor/S15P31A303-480-remove-filter-options-api`
- 계획서: [S15P31A303-480-filter-full-options.md](../../plan/frontend/S15P31A303-480-filter-full-options.md). FE·BE 계획을 한 번만 써서 주 담당 파트(FE) 폴더에 있다.
- 한 줄 요약: 필터 선택지 API A12(`GET /api/notices/filter-options`)와 관련 코드·테스트를 지우고, API 명세에서 A12를 지웠다.
- FE가 A12를 부르지 않게 하는 변경은 다른 MR이다: 브랜치 `fix/S15P31A303-480-filter-full-options`.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `backend/.../notice/presentation/NoticeListApi.java` | `findFilterOptions` 삭제 |
| `backend/.../notice/presentation/NoticeListController.java` | `findFilterOptions` 삭제 |
| `backend/.../notice/application/NoticeListService.java` | `findFilterChoices` 삭제. 순서용 목록 `DISPLAY_TYPES`·`APPLICANT_ORDER`를 없애고 입력 검증용 `Set` 상수만 남김 |
| `backend/.../notice/application/NoticeFilterChoices.java` | 삭제 |
| `backend/.../notice/README.md` | `presentation` 책임에서 「A12 선택지」 삭제 |
| `backend/src/test/.../notice/application/NoticeListServiceTest.java` | A12 시험 1개 삭제 |
| `backend/src/test/.../notice/infrastructure/NoticeListReaderTest.java` | A12 성공 확인을 「지운 경로는 404」 확인으로 바꿈. 인증 확인 목록에서 A12 경로 삭제 |
| `backend/src/test/.../global/config/OpenApiDocumentationTest.java` | 문서에 A12 경로가 없음을 확인. 전체 경로 수를 하나 줄임(처음 48 → 47, -310이 들어온 뒤 49 → 48) |
| `docs/api/notice-analysis-api.md` | 빠른 탐색 표·전체 Endpoint 목록·「A12 필터 선택지」 절 삭제. 변경 이력에 「11/06 A12 필터 선택지 삭제 (-480)」 추가 |
| `docs/api/notice-list-api.md` | A12 행·설명 삭제. 삭제 사실을 머리말에 한 줄로 남김 |

과거 계획서·결과 문서(-327·-353·-389·-453)의 A12 서술은 그때의 기록이라 고치지 않았다.

## 3. 코드

**지운 이유.** A12는 노출 범위 안에 공고가 있는 값만 줘서 전체 필터 시트의 선택지가 일부만 보였다. 선택지의 코드·문구·순서는 FE가 갖고 있어 서버에서 받을 이유가 없고, FE가 고정 목록으로 바꾸면 A12는 호출자가 없다.

**남긴 것.** A11·A13의 입력 검증은 그대로다. 허용 코드(표시 유형 8개, 신청자 유형 6개, 기관 3개)가 아니면 전과 같이 400 `INVALID_NOTICE_FILTER`다. 허용 코드인데 공고가 없으면 A13은 0건을 준다.

**상수 정리.** `DISPLAY_TYPES`·`APPLICANT_ORDER`는 A12 응답의 순서를 정하려고 `List`였다. 순서를 쓰는 곳이 없어져 `Set.of(...)`로 바로 선언했다. 같은 목록이 FE에도 있다는 점을 상수 Javadoc에 적었다.

**지운 경로의 응답.** `GET /api/notices/filter-options`는 이제 공고 요약 A14(`/api/notices/{noticeId}`)의 `noticeId`로 읽혀 404 `NOTICE_NOT_FOUND`가 된다. 이미 설치된 앱이 불러도 성공 응답이 나가지 않는다. 고치기 전 FE는 선택지를 못 받으면 전체 목록을 보여 주므로 화면은 깨지지 않는다. 이 동작을 `NoticeListReaderTest`에 남겼다.

**명세.** A12 절을 「삭제됨」으로 남기지 않고 지웠다. 이유와 고정 목록, 코드 목록이 FE·BE 두 곳에 있다는 점은 변경 이력에 적었다. A12 번호는 다시 쓰지 않는다.

### 가독성 검토

검사 결과와 따로 적는다.

- 근거: `NoticeListService`의 상수 선언에서 「목록을 만든 뒤 집합으로 복사」하는 두 단계가 한 단계가 됐다. 읽는 사람이 목록의 순서가 어디에 쓰이는지 찾을 필요가 없다. `validate`의 사용부는 바뀌지 않았다.
- 남은 한계: `RESULTS` 목록과 `RESULT_CODES` 집합은 같은 두 단계 모양으로 남아 있다. 이번 범위가 아니라 두었다. 코드 목록이 FE와 BE에 따로 있는 중복은 주석으로만 알린다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (`backend/`, 1차) | 실패. `OpenApiDocumentationTest`의 전체 경로 수 기대값이 48인데 47이 됐다. A12 삭제로 생긴 차이라 기대값과 주석을 고쳤다 |
| `./gradlew build` (2차) | 성공. Checkstyle·NullAway 컴파일·테스트 포함. 테스트 1062개, 실패·오류·건너뜀 0 |
| rebase 후 `./gradlew build` 재실행 | 두 번 모두 성공. 마지막 실행(기준 1c0ed39)은 테스트 1073개, 실패·오류·건너뜀 0. 늘어난 테스트는 develop에서 들어왔다 |
| 남은 참조 검색(`filter-options`·`findFilterChoices`·`NoticeFilterChoices`·`findFilterOptions`, `backend/src`·`docs/api`) | 삭제를 확인하는 테스트 2곳과 명세의 삭제 기록 2줄만 남음 |

- 생략·실행 불가 항목과 이유: 실서버 배포 후 응답은 확인하지 못했다. 배포는 머지 뒤에 이뤄진다.
- 최신 기준 브랜치 반영 여부: 1·2차 검사는 `origin/develop` 9a295fc 기준이다. 커밋 뒤 develop이 계속 앞서가 `origin/develop`에 세 번 rebase했다(fe4f7e6, 1c0ed39, c50f771). 1c0ed39 rebase에서 `docs/api/notice-analysis-api.md`의 변경 이력이 -493 항목과 같은 자리에 추가돼 충돌했고, 두 항목을 모두 남겼다. fe4f7e6과 1c0ed39 뒤에는 전체 검사를 다시 돌렸다. c50f771은 FE 파일과 문서만 바뀌어 BE 검사를 다시 돌리지 않았다.
- MR을 연 뒤의 충돌: develop에 -310(신청 기록 등록)이 들어와 `OpenApiDocumentationTest`의 전체 경로 수 기대값이 양쪽에서 바뀌었다. `origin/develop` 1ff15cc에 다시 rebase하고, -310의 변경을 그대로 두고 기대값을 49에서 48로 고쳤다. rebase 뒤 `./gradlew build`는 성공했다(테스트 1089개, 실패·오류·건너뜀 0).

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」. 화면 쪽 완료 기준 1~3은 FE MR에서 충족한다.
- 남은 작업·위험:
  - 공개 API 삭제다. FE 외에 A12를 부르는 곳은 저장소에서 찾지 못했다. 저장소 밖의 호출자는 확인하지 못했다.
  - 코드 목록이 FE `labels.ts`와 BE 입력 검증에 따로 있다. 코드를 더할 때 양쪽과 A11 파라미터 표를 함께 고쳐야 한다.
- 전달 상태: 커밋했다. push·MR은 담당자 허락(11/06)을 받아 이 문서 커밋 뒤에 한다. 머지는 사람이 한다.
