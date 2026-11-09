# S15P31A303-207 — 신청 기록 연동 확인·명세를 BE에 맞추기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-207
- 브랜치: `feat/S15P31A303-207-application-record-api`
- 계획서: [S15P31A303-207-application-record-api.md](../../plan/frontend/S15P31A303-207-application-record-api.md)
- 한 줄 요약: 등록(B10·B11)과 목록·상세·상태 변경·제출 기록·삭제(B2~B7·B17)를 실서버에서 확인했다. 등록 뒤 홈 카드를 다시 받게 했다. 신청 기록 명세(B2~B13)는 BE 구현에 맞췄다. 절차를 모르는 기록의 상태 선택지는 원래 명세 「위 상태 전부」로 두고, B4도 그에 맞게 고쳤다(11/09 결정).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/applicationRecord/hooks/useApplicationRecordFlow.ts` | 등록 성공 때 `homeKeys.applications()`도 지운다 |
| `frontend/src/features/application/types.ts` | `TODO(S15P31A303-207)`를 -333(B15)·-382(서류 준비 수)로 나눴다 |
| `backend/src/main/java/com/oinkoink/domain/housingapplication/application/HousingApplicationStatusService.java` | B4가 공고 절차 `null`이면 절차 검사를 건너뛴다. `STANDARD`로 대신하던 `decideFlow`를 없앴다 |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/application/HousingApplicationStatusIntegrationTest.java` | 직접 입력 기록이 `HOUSING_SELECTED`·`DOCUMENT_TARGET`을 받는 테스트를 더했다 |
| `docs/api/notice-analysis-api.md` | B2~B13·Reference를 BE 구현에 맞췄다. 변경 이력에 「11/08 … (-207)」을 더했다 |
| `docs/plan/frontend/S15P31A303-207-application-record-api.md`, 이 문서 | 계획서·결과 문서 |

Notion 「FE-BE API 명세서(11/02)」 신청 관리 영역은 저장소 밖이라 따로 적는다(5절).

## 3. 코드

- **홈 다시 받기.** 등록은 `applicationRecordKeys.all`만 지웠다. 그래서 앱을 켠 채 홈으로 돌아가면 B1 캐시가 남아 새 기록이 안 보였다. 등록이 성공하면 B1 키도 지운다.
- **절차 null의 선택지.** BE는 B10·B11에서는 상태를 절차와 대조하지 않지만, B4에서는 직접 입력·공급 틀 미상 기록을 `STANDARD`로 검사한다(`HousingApplicationStatusService.java:141`, -186). 원래 명세(11/04 -317)는 「위 상태 전부」였고 FE(`utils/statusFlow.ts`의 `ALL_STATUS_OPTIONS`, -332)도 그 기준이다. 11/08에는 등록 ③과 명세를 `STANDARD`로 바꿨지만, 11/09에 명세를 지키고 BE를 고치기로 해 되돌렸다. B4(`HousingApplicationStatusService.resolveTarget`)는 공고 절차가 `null`이면 절차 검사를 건너뛰게 고쳤다. DB 제약은 이미 7개 상태를 모두 받고, B10·B11도 절차와 대조하지 않으므로 같은 기준이 된다. 공고 연결 기록은 그대로 절차대로 검사한다.
- **TODO 번호.** `types.ts`의 B2 밖 값(중복신청 안내·서류 준비 수)은 -333·-382 몫이라 번호만 고쳤다.
- **명세.** BE 코드(develop `031f554`)를 근거로 고쳤다. 계약 의미는 바꾸지 않았다.

| 고친 곳 | 근거(BE) |
| --- | --- |
| 「B2~B13 구현 전 맞출 것」 표 삭제 | -186 구현으로 세 행 모두 정해짐 |
| `statusFlow` null 선택지: 「위 상태 전부」로 두고, B4를 고쳤다는 것을 변경 이력에 적음(11/08에 `STANDARD`로 바꿨다가 11/09 되돌림) | `HousingApplicationStatusService.changeStatus`, `ApplicationFlow` |
| 오류 코드 `TYPE_MISMATCH`·`MALFORMED_REQUEST`, Reference 표 | `GlobalExceptionHandler` |
| B8 오류 표·검사 한도·`recordedCount`·정렬 동점 | `ApplicationNoticeSearchRequest`, `JdbcApplicationNoticeSearchQueryRepository`, `JdbcNoticeRecordCountQuery` |
| B9 `noticeId` 형식, 현재 버전 없음 404, `itemCode` 예시, `MY_TRACK` 추천 | `HousingApplicationFormApi`, `HousingApplicationFormService` |
| B10 `answerState` 생략, `basis` 예시, 입력 버전 문장, 오류 행 | `LinkedApplicationRequest`, `RecordAnswer`, `ApplicationAnswers`, `HousingApplicationRecordService` |
| B11·B13 길이 제한 | `ManualApplicationRequest`, `ManualNoticeRequest` |
| B12 `404 NOTICE_NOT_FOUND`·`MALFORMED_REQUEST` | `HousingApplicationExceptionHandler`, `formService.findChoices` |
| FE 고정 항목의 계약 완료 판별 | B2·B3 응답에 `CONTRACT_COMPLETED` 없음(`MyApplicationDetailResponse`) |
| 「B8~B13 추가 확인」 답 | -406·-310·-241 구현 |
| B10·B11 Endpoint의 `/api` 제거 | 다른 API 표기와 맞춤 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 11/09 develop `115826f9` 반영 뒤 43개 묶음, 590개 통과 |
| `npm run lint` | 통과 |
| `./gradlew build`(backend) | 첫 실행은 1275개 중 15개 실패. 모두 SQL 픽스처의 한글이 깨진 실패(예: `청년매입임대`가 깨진 글자로 읽힘)로 Windows 기본 인코딩 문제다. `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8`로 다시 돌려 checkstyle·빌드·테스트 모두 통과. `HousingApplicationStatusIntegrationTest` 11개(새 테스트 포함)는 첫 실행에서도 통과 |
| 로컬 API(`bootTestRun`, 테스트 DB) | 새 아이디로 가입 → B11 직접 입력 등록 201 → B4 `HOUSING_SELECTED` 200 → `DOCUMENT_TARGET` 200 → `HOUSING_SELECTED` 200 → B3 `statusFlow: null`, `status: HOUSING_SELECTED`. 공고 연결 기록의 400은 통합 테스트로만 확인(로컬 DB에 공고가 없음) |
| `npm run typecheck` | 통과. 반영 직후에는 -206 파일 2곳이 `/applications/${string}` 경로 타입 오류였다. dev 서버를 다시 띄워 expo-router 경로 타입(`.expo/types`)을 새로 만든 뒤 통과 |
| `npm run format:check` | 통과 |
| 실서버 등록 — 공고 연결(웹 8093 → CORS 프록시 8090 → `oinkoink.kr`, QA 계정) | 제주 청년 매입(`N-M08`)을 선정순위 「기억나지 않아요」·상태 「잘 모르겠어요」로 등록. B10 201, `applicationId: "2"`. `priorityCategory: {answerState: UNKNOWN}`, `status: UNKNOWN`, `completed: false`. 숨긴 두 칸은 `ANSWERED`·`basis: AUTO`, `trackId` 저장됨 |
| 실서버 등록 — 직접 입력 | 공고명 「[207 시험] 2024 대구 청년 매입임대」, 공급기관 「  LH  」, 상태 「종료 · 미선정」. B11 201, `applicationId: "3"`, `completed: true`, `terminationReason: NOT_SELECTED`, `status: UNKNOWN`, `agency: "LH"`(공백 제거) |
| 실서버 B2(`scope=ACTIVE`) | 등록 뒤 응답에 `applicationId: "2"`가 있고 `completed: false`, `status: UNKNOWN`, `priorityCategory: {answerState: UNKNOWN, rank: null}`. 고친 명세의 B2 칸과 같다 |
| 실서버 B9 | `N-M08`: 신청자 유형·공급구분 `HIDDEN`, 선정순위 `SELECT` 5개, `itemCode` 모두 값 있음 |
| 홈 다시 받기 | 등록 직후 B1을 다시 불렀고, 홈 「내 공고」에 새 기록 카드가 보였다 |
| 실서버 목록 B2(11/09) | 진행 중: 기록 2가 칩 「상태 모름」, 요약 「청년 · 일반공급」(선정순위 `UNKNOWN`이라 순위 생략), 다음 할 일 「진행 단계 알려 주기」·D-35(B2 `nextSchedule` 12.14와 같음). 종료: 기록 3이 「미선정」 배지·「직접 입력」 |
| 실서버 상세 B3·B17(직접 입력, 종료) | 「과거 신청 상세」, 「직접 입력」 칩·입력한 이름·기관, 「종료 · 미선정」. A14는 부르지 않음. B3 `answers: null`, `statusFlow: null` |
| 실서버 B4 — 절차 null에 「입주대상자 선정」 | 400 `STATUS_NOT_IN_FLOW`, 화면에 「저장하지 못했어요」. 실서버는 BE 수정 전 코드라 예상대로다. 수정은 통합 테스트로 확인했고 실서버는 배포 뒤 다시 본다 |
| 실서버 B4 — 종료 기록 되돌리기·다시 종료 | 「신청 완료」 200 → 「신청 상세」로 바뀌고 진행 중이 됨. 「취소·포기」 200 → 종료 탭으로 이동, 배지 「취소·포기」 |
| 실서버 B7 | 기록 3 삭제 200 → 종료 탭 빈 화면 「종료된 신청이 없어요」 |
| 실서버 없는 기록 | 지운 기록 3 상세는 B3 404 → 「잠시 문제가 생겼어요」·「다시 시도」 |
| 실서버 상세 B3·A14·B17(공고 연결) | 기록 2: A14 공고명·「LH · 청년 매입임대」, 「현재 상태 모름」 + 「상태 등록하기」. 「서류제출 대상」으로 바꾸자(B4 200) 진행 막대 2칸·「다음 할 일 · 서류 제출」 |
| 실서버 B5·B6 | 「제출했어요」 PUT 200 → 「서류 제출 완료 · 결과 발표 대기」·「제출 취소」. 「제출 취소」 DELETE 200 → 다시 「제출했어요」 |
| 네트워크 끊김 | CORS 프록시를 끄고 목록 → 「인터넷에 연결되지 않았어요」·「다시 시도」. 프록시를 다시 켜자 목록이 돌아옴 |
| 명세 diff | `git diff docs/api`로 신청 기록 영역과 변경 이력만 바뀐 것을 확인 |

- 가독성: B4의 절차 검사를 한 곳(`resolveTarget`)에 두고, `STANDARD`로 대신하던 도우미 메서드를 없앴다. 절차가 없을 때 검사를 건너뛰는 이유는 바로 위 주석 한 줄로 남겼다.
- 생략·실행 불가 항목과 이유:
  - `NOT_PROVIDED` 저장은 화면에서 만들 수 없어 실서버로 보지 못했다. ② 칸은 고르지 않으면 「다음」이 꺼지고, 숨긴 칸은 FE가 `AUTO`로 채운다. 요청에서 칸을 빼면 `NOT_PROVIDED`가 되는 것은 BE 코드(`RecordAnswer.of`)로만 확인했다.
  - A14·B17만 실패할 때의 「다시 시도」 줄, 진행 중 탭 빈 화면은 만들지 못해 보지 못했다(진행 중 기록 2를 지우지 않음).
  - 삭제 뒤 「앱 기록을 삭제했어요.」 토스트는 화면 글자를 읽을 때 이미 사라져 확인하지 못했다.
  - B12·B13은 화면이 없다(입력 내용 수정은 만들지 않기로 함, 11/09).
- 최신 기준 브랜치 반영 여부: 11/09 origin/develop `115826f9`로 옮겼다. 커밋 전이라 변경을 patch로 떠서 fast-forward한 뒤 다시 적용했다. 겹친 곳은 없었다(처음 옮길 때는 `flow.ts` import 한 줄이 겹쳤으나 그 변경은 되돌림).

## 5. 남은 것·위험

- 완료 기준: 7개 모두 실서버로 확인했다. 단 직접 입력 기록의 「입주대상자 선정」 B4는 이 브랜치의 BE 수정이 배포된 뒤 실서버에서 다시 본다. 선정순위 `NOT_PROVIDED`는 화면에서 만들 수 없어 BE 코드로만 확인했고, 명세에 `UNKNOWN`과 다른 표시 규칙이 없다.
- 찾은 것(이 티켓에서 고치지 않음):
  - 진행 단계 수정 팝오버(`components/ProgressEditMenu.tsx`)가 위아래 어디에도 다 들어가지 않으면 위로 열려 화면 밖으로 잘린다. 창 높이 646px에서 종료 기록(선택지 10줄)의 위쪽 6줄이 보이지 않았다. 900px에서는 정상이다.
  - 없는 기록 상세(B3 404)가 일반 오류와 「다시 시도」를 보인다. 다시 해도 404다. 명세에 FE 처리가 없다.
  - 삭제 직후 지운 기록의 B3·B17을 한 번 더 불러 404가 난다(화면은 이미 목록으로 감).
  - 진행 중 기록의 팝오버에는 「현재 상태 모름」이 없어, 상태를 한 번 등록하면 모름으로 되돌릴 수 없다(Figma 기준).
  - 웹에서는 창에 포커스가 돌아올 때마다 B3·B17·A14를 다시 부른다(react-query 기본값).
- 실서버 시험 기록: `applicationId` 2(제주, 진행 중)는 상태가 「서류제출 대상」으로 남았다(제출 기록은 취소함). 3(직접 입력)은 B7로 지웠다. QA 계정 기록이다.
- 명세 「B8~B13 추가 확인」의 중간 저장, 제주 예비 공고의 「당첨」 숨김은 미결이다.
- 절차 null 선택지 변경은 -186 담당(이가은)에게 사용자가 알린다.
- Notion 「FE-BE API 명세서(11/02)」(11/08~09 반영, 저장소 밖):
  - 신청 관리 영역(빠른 탐색 「신청 관리 호출 구성」, B1~B13, Reference 2개, FE 고정 항목)을 `docs/api`에 맞췄다. B14·B15는 B13 뒤에 새로 넣었다. 「Reference · 오류 코드」 표는 행 3개를 고치고 2개(`MALFORMED_REQUEST`·`TYPE_MISMATCH`)를 더했다.
  - 바뀐 곳만 77개 조각으로 나눠 search/replace로 썼다. 페이지 전체를 덮어쓰지 않았다. 쓰기 전 페이지는 11/05 이후 수정이 없었다.
  - 쓴 뒤 다시 받아 기대값과 비교했다. 다른 곳은 Notion이 저장하며 바꾼 것뿐이다. 표 칸 안의 ` + `가 `  • `로 바뀐 3곳, 「Reference · 신청 관리 코드」 규칙 목록 사이 빈 줄 1곳이다.
  - 11/09: 절차 null 선택지를 「위 상태 전부」로 되돌리며 Notion 5곳(Reference · 신청 관리 코드 `null` 행, B4 `status`, B11 규칙·FE 표, Reference · 신청 기록 등록 코드 ③)도 search/replace로 되돌렸다. 다섯 곳 모두 맞아 경고 없이 바뀌었다. Notion에는 변경 이력이 없어 따로 적지 않았다.
  - Notion에는 B16~B19, A16 「07-6 전체 일정」이 없다. 그래서 신청 관리 영역의 이 참조는 Notion 안에서 이어지지 않는다(범위 밖).
- 전달 상태: 미커밋. 11/09에 이 브랜치를 MR로 한 번 머지하기로 바꿨다. `.claude/launch.json`의 `frontend-207-real`은 커밋하지 않는다.
