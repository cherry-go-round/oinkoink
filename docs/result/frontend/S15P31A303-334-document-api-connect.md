# S15P31A303-334 — [FE][PRE] 서류 목록·발급 기준·체크리스트 API 연동

## 1. 머리말

- 티켓: [S15P31A303-334](https://ssafy.atlassian.net/browse/S15P31A303-334)
- 브랜치: `feat/S15P31A303-334-document-api-connect` (`origin/develop` e6dd373에서 분리)
- 계획서: [S15P31A303-334-document-api-connect.md](../../plan/frontend/S15P31A303-334-document-api-connect.md)
- 한 줄 요약: 서류 체크(10)를 실서버로 확인하고, 응답에는 있는데 화면이 놓치던 값(확인 필요·부수·원문 근거)을 붙였어요. 원문 근거를 열려고 A8에 서류 근거 대상을 더했어요. 10-1·10-3은 화면(211·212)이 없어 [S15P31A303-630](https://ssafy.atlassian.net/browse/S15P31A303-630)으로 분리했어요.

## 2. 구조

- BE
  - `backend/…/notice/application/NoticeEvidenceService.java`: A8 대상 `DOCUMENT_REQUIREMENT`
  - `backend/…/notice/presentation/api/NoticeEvidenceApi.java`: OpenAPI 설명
  - 테스트: 새 `NoticeEvidenceDocumentRequirementTest`, `NoticeEvidenceControllerTest`에 한 건
- 명세 `docs/api/notice-analysis-api.md`: 변경 기록 「11/10 서류 근거 열기(-334)」, A8 대상 표, B20 `evidenceClauseIds` 설명
- FE
  - `frontend/src/features/documentCheck/checklist.ts`(+ 테스트): 한 줄 「확인 필요」 판단(`isCheckNeeded`), `NOT_JUDGED` 이유 문구, 한 사람 서류 이유(`getDocumentReasonText`), 부수(`getCopiesLabel`)
  - `frontend/src/features/documentCheck/screens/DocumentChecklistScreen.tsx`: 확인 필요 칩·이유 줄, 이름 옆 부수, 「공고문에서 보기 ›」와 근거 시트, 「입력하기 ›」 제거
  - `frontend/src/features/evidence/types.ts`·`routeParams.ts`: 대상 종류와 A8 대상 목록에 `DOCUMENT_REQUIREMENT`
  - `frontend/src/features/documentCheck/mocks.ts`: 실서버 모양으로 정리

## 3. 코드

- **확인하는 방법을 바꿨어요.** 처음에는 「실제 경로를 부르고 화면이 뜬다」만 보고 고칠 것이 없다고 정리했어요. 실서버 B20·B22 응답 원본을 임시 로그로 받아(확인 뒤 되돌림) 필드 하나씩 화면과 대조하니 아래 차이가 나왔어요.
- **한 사람 서류의 확인 필요 칩.** 210은 확인 필요를 여러 사람 서류에서만 펼쳐 보였고, 한 사람 서류는 「준비 전」 칩만 보였어요. 210 계획서의 기준 Figma(07 `1415:11`) 「10 서류 체크 · 아래쪽」에는 빨간 「확인 필요」 칩이 있는데 할 일에서 빠졌던 것이에요. 실서버 기록(평택송화 국민임대)은 판정 기록이 없어(`judged: false`) 서류가 `CHECK_NEEDED`·`NOT_JUDGED`로 오는데, 사용자는 이를 알 수 없었어요.
  - 펼치지 않은 줄이 확인 필요이고 준비 전이며 「다시 확인」이 아니면 「확인 필요」 칩(`isCheckNeeded`). 준비 완료·마이데이터로 바꾸면 그 상태가 이겨요. 여러 사람 서류는 지금처럼 펼쳐 사람별 이유를 보여요.
  - 한 사람 서류도 줄 아래에 이유 한 줄을 보여요. `NOT_JUDGED`는 「조건을 확인하고 제출 필요 여부를 확인해 주세요」(11/10 결정).
- **판정을 자동으로 돌리지 않아요(11/10 결정).** 판정 기록이 없을 때 서류 체크가 판정(A2)을 돌리면, 틀리거나 오래된 내 정보로 「불필요」가 된 서류가 접혀 사용자가 놓칠 수 있어요. 판정 전에는 모두 확인 필요로 두는 쪽이 안전해요.
- **「입력하기 ›」 제거(11/10 결정).** 210에서 사람별 줄에 둔 「입력하기 ›」(→ 내 정보)는 입력해도 B20이 저장된 판정을 읽어서, 공고 상세(02)를 다시 열어 판정이 돌기 전까지 그대로 「확인 필요」예요. 입력하라고 보내 놓고 결과가 안 바뀌어 혼란만 주므로 뺐어요.
- **부수.** B20 `copies`가 2 이상이면 이름 옆에 「3부」(Figma 「10 서류 체크 · 서류제출 대상」).
- **원문 근거(A8 확장, 11/10 결정).** B20은 서류마다 `evidenceClauseIds`를 내리지만, 근거 API(A7·A8)에 서류를 대상으로 받는 종류가 없었어요.
  - BE: A8에 `DOCUMENT_REQUIREMENT`를 더했어요. 추출이 저장한 `evidence_link`(`owner_kind = doc_requirement`)를 -377 `DUPLICATE_RESTRICTION`과 같은 방식으로 읽어요. 근거가 없으면 `404 SUBJECT_NOT_FOUND`예요. AI·DB는 바뀌지 않아요.
  - 전용 API 대신 A8을 넓힌 이유: FE 근거 시트·원문 뷰어가 `subjectType` 하나로 A7/A8을 골라 부르는 구조라, 대상 목록에 한 줄만 더하면 시트·형광펜·「원문 보기」·웹 새로고침까지 그대로 쓸 수 있어요. B20과 A8 모두 현재 공고 버전이라 어긋나지 않아요. 「신청 당시 공고 버전」 원문이 필요해지면 그때 전용 API를 검토해요.
  - FE: 공고에 연결된 기록(B3 `noticeId`)이고 근거가 있는 서류에만 「공고문에서 보기 ›」를 두고, 누르면 근거 시트를 열어요. 원문 열기(A9)는 원문 뷰어가 근거의 파일 id로 이미 불러서 바꾸지 않았어요.
- **mock.** `reasonText`를 실서버처럼 공고 원문 조건 문장으로 바꾸고, 판정 전 한 사람 서류(「본인 행정정보 제공요구서」), 정보 없음 한 사람 서류(「한부모가족증명서」), 부수·근거가 있는 서류를 넣었어요. `checkQuestion`은 -415 이후 추출이 만들지 않아 mock도 `null`로 두었어요. 서류 근거 A8 mock은 기존 근거 mock의 기본값(나이 조항)을 그대로 줘요.
- **고치지 않은 것.** 서류 줄 아래 문구는 실서버 `reasonText`(원문)를 그대로 써요. 오프라인에서 저장에 실패하면 토스트 뒤 다시 받기도 실패해 화면 전체가 「인터넷에 연결되지 않았어요」로 바뀌는데, 앱 전체가 같은 방식이고 오프라인에서는 서비스를 쓸 수 없어 그대로 두었어요(11/10 결정).
- **가독성(BE).** 새 대상은 기존 `switch`의 같은 모양 분기로 두어, 대상별 근거 출처(어느 `owner_kind`를 읽는지)를 한 곳에서 읽을 수 있게 했어요. `DUPLICATE_RESTRICTION`과 분기 내용이 같지만 `owner_kind`만 다른 두 줄이라 공통 메서드로 빼지 않았어요. 셋째 같은 분기가 생기면 묶는 것을 검토해요.

## 4. 검증 결과

### 코드 변경 전 실서버 확인(11/10)

Android 에뮬레이터(Pixel_10_Pro, Expo Go), 실서버(`EXPO_PUBLIC_USE_MOCK=false`), 이미 로그인된 계정. 진행 중인 기록이 없어 테스트 기록 2개를 만들었어요.

| 명령·확인 방법 | 결과 |
| --- | --- |
| 신청 기록 등록: 평택송화 국민임대, 1순위, 서류제출 대상 | 목록 카드 「12.18 (금) 마감 · 서류 1개 중 0개 준비」 |
| 신청 상세 「서류 체크 ›」 → 서류 체크(10) | 「서류 준비 0 / 1」, 「마감 D-38」, 「본인 준비」 묶음에 「본인 행정정보 제공요구서」, 칩은 「준비 전」 |
| 체크 칸 누르기 | 「서류 준비 1 / 1」, 「준비 완료」. 상세 「서류 준비 1 / 1」, 목록 「서류 1개 중 1개 준비」 |
| Expo Go 강제 종료 → 다시 켜기 | 목록·서류 체크 모두 준비 완료 그대로 |
| 네트워크 끄기 → 체크 풀기 | 토스트 「저장하지 못했어요. 체크를 되돌렸어요.」 뒤 화면이 「인터넷에 연결되지 않았어요」로 바뀜(3 참고) |
| 네트워크 켜기 → 「다시 시도」 | 「준비 완료」 그대로. 실패한 저장은 서버에 들어가지 않음 |
| 「제출했어요」(B5) | 「제출함」과 읽기 전용 안내, 체크 칸·상태 칩이 반응하지 않음 |
| 「제출 취소」(B6) → 체크 풀기 | 「제출했어요」로 돌아오고 「서류 준비 0 / 1」로 저장 |
| 「공고 전체 서류 보기 ›」 | 필요 없는 서류가 더 나오지 않음(이 공고) |
| 직접 입력 기록 `QA334-manual` | 신청 상세에 서류 체크로 가는 줄이 없어 10-2에 들어가지 못함 |
| B20·B22 응답 원본(임시 로그, 확인 뒤 되돌림) | B20 `judged: false`, 서류 1건 `decision`·`targets[].decision` `CHECK_NEEDED`, `reason: NOT_JUDGED`, `checkQuestion: null`, `copies: null`, `evidenceClauseIds: []`, `nextStage: null`. B22 `READY` 0 / 1, `deadline` 12.18 `FIXED`·`time: null` |

### 코드 변경 뒤

| 명령·확인 방법 | 결과 |
| --- | --- |
| `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8 ./gradlew build` (backend, Docker Desktop 켬) | 성공(checkstyle·assemble·test). 테스트 1,367개 실패·건너뜀 0. 새 `NoticeEvidenceDocumentRequirementTest` 2개, `NoticeEvidenceControllerTest` 4개 포함 |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공(경고·오류 없음) |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 성공. 50개 묶음, 654개 테스트. `checklist.test.ts` 14개(5개 추가) |
| 에뮬레이터 실서버 — 평택송화 서류 체크 | 「본인 행정정보 제공요구서」에 빨간 「확인 필요」 칩과 「조건을 확인하고 제출 필요 여부를 확인해 주세요」. 체크하니 「준비 완료」·1 / 1, 풀니 「확인 필요」·0 / 1. 근거가 없는 서류라 「공고문에서 보기 ›」는 없음 |
| 에뮬레이터 mock — 서류 체크(`mock-record-1`) | 「개인정보 수집·이용 동의서 3부」, 「공고문에서 보기 ›」(근거 있는 두 서류), 「한부모가족증명서」 「확인 필요」·「정보가 없어 확인이 필요해요」, 「본인 행정정보 제공요구서」 「확인 필요」·판정 전 문구, 「소득금액증명」 사람별 줄 「부모 2 · 정보가 없어 확인이 필요해요」(「입력하기 ›」 없음) |
| 에뮬레이터 mock — 「공고문에서 보기 ›」 | 근거 시트(「입주자 신청서」 근거 1 / 1)가 열리고, 「공고문에서 보기」로 원문 뷰어(공고 원문 3 / 29)가 열림. 뒤로 오면 시트가 다시 보임 |

- 생략·실행 불가 항목과 이유
  - 실서버 A8 `DOCUMENT_REQUIREMENT`: 배포 전이라 실서버로는 확인하지 못했어요. 로컬 BE(`bootTestRun`)는 빈 테스트 DB로 떠서 공고·근거 데이터가 없어 의미 있는 확인이 되지 않아, BE 테스트(서비스 대역·HTTP 검증)로 갈음했어요. 실제 SQL은 다른 대상과 같은 `findOwnerClauseIds`예요
  - 「다시 로그인해도 유지」: 비밀번호를 AI가 입력하지 않아 로그아웃·로그인은 하지 않았어요. 앱을 강제 종료해 서버 값을 다시 받는 것으로 확인했어요
  - 서버 오류(409 등)로 인한 저장 실패: 화면에서 막혀 있어(제출 뒤 체크 불가 등) 실서버에서 만들지 못했어요. mock 실패는 210에서 확인했어요
  - 10-2: 실서버에서 들어가는 길이 없어 보지 못했어요. 화면은 210에서 mock으로 확인했어요
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`으로 rebase했어요. -611이 `NoticeEvidenceService`의 필드 이름을 바꿔(`evidenceQuery` → `evidenceQueryRepository`), git이 충돌 없이 합친 제 분기에 옛 이름이 남았어요. 새 이름으로 고쳐 BE 커밋에 합쳤어요. 그 사이 develop이 더 바뀌어 최종으로 `origin/develop`(243a79b)에 다시 rebase했고(겹친 파일은 API 명세뿐, 자동 병합), `./gradlew build`(테스트 1,393개, 실패 0)와 FE typecheck·lint·format:check·test(657개)를 다시 통과했어요. 에뮬레이터 확인은 rebase 전에 했어요

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「다시 로그인해도 유지」: 로그아웃·로그인으로는 확인하지 않았어요(앱 재시작으로 갈음)
  - 원래의 「10·10-1·10-3이 실제 데이터로 보인다」는 11/10에 10만 남기고, 10-1(B21 발급 기준 상세)·10-3(B20 `stage` 미리 보기)은 화면 티켓 211·212 뒤에 하는 -630으로 분리했어요
- 남은 작업·위험
  - 판정 기록이 없는 기록은 모든 서류가 「확인 필요」로 보여요(의도). 판정 결과로 「불필요」 서류를 접을지 보일지, 언제 다시 판정할지는 기획 결정이에요
  - 창(시트)에서 답하기와 「당시 상황으로 하기」(공고 전용 답 저장)는 02 판정·ADR 0020과 걸쳐 따로 정해요
  - 직접 입력 기록은 신청 상세에서 서류 체크(10-2)로 가는 길이 없어요. B22가 `DOCUMENT_INFO_MISSING`이면 줄을 숨기는 규칙(621) 때문이에요
  - 실서버 테스트 기록 2개(평택송화 국민임대, `QA334-manual`)가 남아 있어요
- 담당자에게 알릴 것
  - 이가은(-187 B20, ADR 0020 결정): A8 `DOCUMENT_REQUIREMENT` 추가, 실서버 평택송화 국민임대 추출 데이터(심사 서류 1건, `nextStage`·`evidenceClauseIds` 없음), 이번에 미룬 판정 시점 정책(자동 판정·빠진 칸 반영·「당시 상황으로」 답·불필요 서류 접기), ADR 0020 구현 상태(실서버 `send-fact-history` 설정, 「신청일 기준」 규칙의 신청일 처리 — 엔진 쪽이면 임지영과 함께)
  - 홍석호(A8 -377): A8 `DOCUMENT_REQUIREMENT` 리뷰
  - 김예원(-210·211·212): 한 사람 확인 필요 칩 추가, 「입력하기 ›」 제거, mock `reasonText` 실서버 모양으로 변경. 여러 사람 서류는 한 명씩 바꾸는 길(상태 칩 → 「사람별로 고르기」)이 잘 안 보인다는 의견
- 전달 상태: 커밋(feat 2·docs 1)과 develop rebase를 마쳤어요. push·MR은 허락 뒤에 하고, 머지는 사람이 해요
