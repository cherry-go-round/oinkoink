# S15P31A303-316 — FE 코드·저장소 문서를 11/02 API 계약에 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-316](https://ssafy.atlassian.net/browse/S15P31A303-316) [FE][NTC] 공고 탐색·상세 잔여 API 계약 정리
- 브랜치: `fix/S15P31A303-316-api-contract-sync` (`origin/develop` 59bf996에서 분리)
- 이번 범위: 11/02 Notion 「FE-BE API 명세서(10/30)」에서 바뀐 이름·값을 **이미 머지된 FE 코드**와 **저장소 문서**에 반영한다. 계약 초안 작성 자체(NTC-04~06)는 Notion에서 계속하고, 이 브랜치는 반영만 한다.
- 완료 기준:
  - [ ] `frontend/src`에서 옛 API 이름이 사라진다(아래 「바꿀 이름」 표의 왼쪽 열을 검색해 0건. 조건 사유 코드 `UNSUPPORTED`는 예외)
  - [ ] mock 모드에서 공고 상세(내 분석·근거 시트·원문 뷰어)가 이전과 같이 동작한다
  - [ ] `docs/api/notice-analysis-api.md`가 Notion 최신본(A11~A13 공고 목록, A14~A16 공고 상세 포함)과 같다
  - [ ] `docs/용어사전.md` 「판정 처리」·「접수 상태」가 명세와 같은 코드를 쓴다

## 왜 필요한가

11/02 Notion 명세서를 용어사전에 맞춰 이름을 바꿨고(자격 판정 = assessment, `linkAction`, 문서 종류 코드 등), 백엔드는 -352에서 바뀐 이름으로 구현하기로 했다. 그런데 오전에 머지된 FE 코드(-194 근거 화면, -325·-326 판정 API 호출)는 예전 이름(`/analysis`, `evaluationId`, `JUDGMENT_NOT_FOUND`)을 쓴다. -352 결과 문서에도 "FE가 바꾸기 전까지 실 API와 맞지 않는다"고 적혀 있다. 저장소 명세 문서는 -352에서 Notion 12:48 판본까지 맞춰졌지만, 그 뒤 추가된 A11~A13(공고 목록)과 A14~A16(공고 상세)이 빠져 있다. 용어사전은 판정 처리 값 2개(`JUDGED`·`NOT_SUPPORTED`)가 없고 접수 상태는 「코드 미정」이다.

## 바꿀 이름

| 예전 | 바뀐 것 | 비고 |
| --- | --- | --- |
| `/me/notices/{noticeId}/analysis` | `/me/notices/{noticeId}/assessment` | A1·A2 |
| `/me/evaluations/{evaluationId}/…` | `/me/assessments/{assessmentId}/…` | A3·A4·A7 |
| `evaluationId` | `assessmentId` | 값은 `"{판정기록ID}:{trackId}"` 문자열. FE는 해석하지 않는다 |
| `judgmentState` · 타입 `JudgmentState` | `assessmentState` · `AssessmentState` | |
| `READY` · `UNSUPPORTED`(판정 처리 값) | `JUDGED` · `NOT_SUPPORTED` | 조건 사유 코드 `reasonCode: UNSUPPORTED`는 다른 값이라 그대로 둔다 |
| `JUDGMENT_NOT_FOUND` · `EVALUATION_NOT_FOUND` | `ASSESSMENT_NOT_FOUND` · `ASSESSMENT_RECORD_NOT_FOUND` | |
| `nextAction` · 타입 `NextAction` | `linkAction` · `LinkAction` | |
| 문서 `kind` `ANNEX` 등 4개 | `NOTICE`·`APPENDIX`·`QNA`·`CHANGE_NOTE`·`HOUSE_LIST`·`FORM`·`OTHER` | 근거 `role`의 `ANNEX`는 다른 값이라 그대로 둔다 |
| 문서 `format` 4개 | `PDF`·`HWP`·`HWPX`·`XLS`·`XLSX`·`ZIP`·`OTHER` | |
| `document.label` | `document.categoryLabel`(값이 없을 수 있음) | 화면 문서 이름은 FE가 `kind`로 만든다 |
| `openAction` 2개 | `PDF_VIEWER`·`DOWNLOAD`·`EXTERNAL_LINK` | |

## 할 일 — 파일 단위

FE 공고 상세(`announcementDetail`)

- `frontend/src/features/announcementDetail/types.ts`: 위 표의 타입·필드 이름과 판정 처리 값
- `frontend/src/features/announcementDetail/api.ts`: 요청 경로 3곳, `ASSESSMENT_NOT_FOUND` 분기, 주석의 명세 번호
- `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`·`useConditions.ts`·`useRanking.ts`: 필드 이름
- `frontend/src/features/announcementDetail/labels.ts`, `components/AnalysisStatePanel.tsx`: 판정 처리 값 분기
- `frontend/src/features/announcementDetail/components/TrackIdentificationBlock.tsx`, `components/ranking/PointsStep.tsx`: `linkAction`
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`, `mocks.ts`: 필드 이름·목 값

FE 근거 화면(`evidence`)

- `frontend/src/features/evidence/types.ts`: `assessmentId`, 문서 `kind`·`format` 코드, `categoryLabel`, `openAction` 3개
- `frontend/src/features/evidence/location.ts`: 출처 문구를 `document.label` 대신 `kind` 표시명으로 만든다
- `frontend/src/features/evidence/mocks.ts`, `screens/DocumentViewerScreen.tsx`, `screens/EvidenceDevScreen.tsx`, `frontend/src/app/documents/[documentId].tsx`: 필드·쿼리 이름(`assessmentId`)과 목 값

FE 공통

- `frontend/src/api/mocks/index.ts`: mock 경로 패턴(`/assessment`, `/me/assessments/:assessmentId/…`)
- `frontend/src/api/README.md`: 예시의 옛 이름

문서

- `docs/api/notice-analysis-api.md`: Notion 최신본의 A11~A13(공고 목록·필터 선택지·건수), A14~A16(공고 요약·모집단위·일정), 1장 API 표, 백엔드 결정 본문 반영분을 옮긴다. NTC-05·06(임대조건·보증금 전환)은 Notion에서 완성된 뒤 옮긴다(이 브랜치 MR 전에 완성되면 함께, 아니면 다음 작업)
- `docs/용어사전.md` 241행 「판정 처리」: `JUDGED 판정 완료 / NOT_EVALUATED 판정 전 / UPDATING 갱신 중 / NOT_SUPPORTED 판정 미지원 / FAILED 분석 실패`, 의미에 "판정 미지원은 판정을 열지 않은 상품" 추가
- `docs/용어사전.md` 243행 「접수 상태」: 「코드 미정」을 `UPCOMING 접수 예정 / OPEN 접수 중 / CLOSED 마감`(A11·A14 `receipt.status`)으로 바꾼다. BE 구현(-300) 때 바뀔 수 있다고 MR 본문에 적는다
- `docs/README.md`: 명세 문서 설명의 「A1~A9」를 현재 범위로 고치고, 이 티켓의 계획·결과 링크를 추가한다

## 검증 — 단계 → 확인 방법

- 옛 이름 제거 → `git grep -n -E "evaluationId|judgmentState|JudgmentState|nextAction|NextAction|/analysis|/me/evaluations|JUDGMENT_NOT_FOUND|EVALUATION_NOT_FOUND|'READY'" -- frontend/src`가 0건. `UNSUPPORTED`·`ANNEX`는 남은 곳이 조건 사유 코드·근거 `role`뿐인지 눈으로 확인
- 타입·린트·형식 → `frontend`에서 `npm run typecheck`, `npm run lint`, `npm run format:check` 통과
- 화면 동작 → Expo 웹(mock 모드)에서 공고 상세 「내 분석」의 판정 상태 시나리오(판정 완료·분석 중·실패·미지원·프로필 없음), 조건 줄 「입력하기」·「근거 확인하기」, 근거 시트 → 원문 뷰어 이동·형광펜이 바뀌기 전과 같은지 확인
- 문서 → Notion과 저장소 명세의 장 목록·A11~A16 본문을 대조하고, 용어사전 두 행을 diff로 확인

## 하지 않을 것

- 백엔드 코드, Notion 문서 수정
- A10(첨부 목록)·A11~A16(공고 목록·상세) 등 새 API의 FE 호출 연결. 이번에는 이미 있는 호출의 이름만 맞춘다
- Notion에서 완성되지 않은 NTC-05·06 계약을 저장소에 옮기는 일
- 공고 목록 배지를 서버 계산에서 FE 계산(`asOf`)으로 바꾸는 일(-327 범위)
- `INCOME_ASSET` 처리(추출은 `INCOME`으로 낸다, FE·AI 결정 대기)
- 화면 문구·디자인 변경

## 열린 질문

없음. 11/02 결정:

1. `features/announcementDetail`(김예원 님 -325·-326 코드)은 미리 알렸으므로 바로 고친다. 충돌이 나면 코드에서 맞춘다
2. 용어사전 「접수 상태」 코드도 이번에 넣는다
3. NTC-04(A14~A16)는 Notion에 넣었으므로 함께 옮긴다. NTC-05·06은 Notion에서 완성된 뒤 옮긴다
