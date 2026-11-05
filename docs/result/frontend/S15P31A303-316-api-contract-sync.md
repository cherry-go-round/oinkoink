# S15P31A303-316 — FE 코드·저장소 문서를 11/02 API 계약에 맞추기

## 1. 머리말

- 티켓: [S15P31A303-316](https://ssafy.atlassian.net/browse/S15P31A303-316) [FE][NTC] 공고 탐색·상세 잔여 API 계약 정리
- 브랜치: `fix/S15P31A303-316-api-contract-sync` (`origin/develop` 59bf996에서 분리)
- 계획서: [S15P31A303-316 계획](../../plan/frontend/S15P31A303-316-api-contract-sync.md)
- 한 줄 요약: 머지된 FE 코드(공고 상세·근거 화면·mock)의 API 이름을 11/02 계약(`assessment`·`linkAction`·추출 문서 코드)으로 바꾸고, 저장소 명세에 A11~A16을 옮기고, 용어사전 판정 처리·접수 상태 코드를 채웠다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/` | `types.ts`·`api.ts`·`mocks.ts`·`labels.ts`, hooks 3개, `AnalysisStatePanel`·`TrackIdentificationBlock`·`PointsStep`·`AnnouncementDetailScreen`의 이름 변경 |
| `frontend/src/features/evidence/` | `types.ts`(`assessmentId`, 문서 `kind`·`format` 코드, `categoryLabel`, `openAction` 3개), `location.ts`(문서 종류 → 화면 이름), `mocks.ts`, 두 화면의 `assessmentId` |
| `frontend/src/app/documents/[documentId].tsx` | 쿼리 이름 `assessmentId` |
| `frontend/src/api/mocks/index.ts`, `frontend/src/api/README.md` | mock 경로(`/assessment`, `/me/assessments/:assessmentId/…`)와 예시 |
| `docs/api/notice-analysis-api.md` | 1장 API 표 A11~A16, 머리말 대상, 「11/02 공고 목록·상세 추가」 기록, A5·A10 로그인 필요, 17~22장 A11~A16 |
| `docs/용어사전.md` | 「판정 처리」 5개 값, 「접수 상태」 코드 |
| `docs/README.md` | 명세 문서 설명, 이 티켓의 계획·결과 링크 |

## 3. 코드

- **이름 바꾸기**: `/analysis`→`/assessment`, `/me/evaluations/{evaluationId}`→`/me/assessments/{assessmentId}`, `evaluationId`→`assessmentId`, `judgmentState`·`JudgmentState`→`assessmentState`·`AssessmentState`, `READY`·`UNSUPPORTED`(판정 처리 값)→`JUDGED`·`NOT_SUPPORTED`, `JUDGMENT_NOT_FOUND`→`ASSESSMENT_NOT_FOUND`, `nextAction`·`NextAction`→`linkAction`·`LinkAction`. 화면 동작은 바꾸지 않았다.
- **바꾸지 않은 것**: 근거 `role`의 `ANNEX`(본문·별표·각주 위치)는 문서 종류가 아니라 그대로 뒀다. 조건 사유 코드 `UNSUPPORTED`는 FE 코드에 쓰는 곳이 없었다. FE 내부 이름(`AnalysisResponse`, `AnalysisStatePanel`, mock 상수 `READY_ANALYSIS`, 시나리오 키 `ready`)은 API 이름이 아니라 두었다.
- **문서 종류 이름**: 명세에서 `document.label`이 빠지고 기관 라벨 원문 `categoryLabel`(없을 수 있음)로 바뀌어, 근거 카드 머리(「공고문 3쪽 · 입주자격」)는 `location.ts`의 `DOCUMENT_KIND_LABELS`로 `kind`에서 만든다.
- **명세 문서 장 번호**: 저장소 문서는 16장이 「결정 기록」이라 A11~A16을 17~22장으로 붙였다(Notion은 16~21장). 기존 「(16장)」 참조를 바꾸지 않으려고 결정 기록 뒤에 붙였다. Notion의 HTML 표(차이표)는 마크다운 표로 바꿨다.
- **용어사전**: 판정 처리 `JUDGED 판정 완료 / NOT_EVALUATED / UPDATING / NOT_SUPPORTED 판정 미지원 / FAILED`, 접수 상태 `UPCOMING`·`OPEN`·`CLOSED`(A11·A14 `receipt.status`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `git grep -n -E "evaluationId\|judgmentState\|JudgmentState\|nextAction\|NextAction\|/analysis\|/me/evaluations\|JUDGMENT_NOT_FOUND\|EVALUATION_NOT_FOUND\|'READY'" -- frontend/src` | 0건 |
| `git grep -n -E "UNSUPPORTED\|ANNEX" -- frontend/src` | 근거 `role`의 `ANNEX` 3곳만 남음(의도) |
| `npm run typecheck` (frontend) | 통과 |
| `npm run lint` (frontend) | 통과 |
| `npm run format:check` (frontend) | 통과(`evidence/types.ts`는 Prettier로 한 번 정리) |
| Expo 웹(mock 모드) `/announcements/lh-jeju-youth-purchase` | 판정 완료(`JUDGED`) 화면, 시나리오 「미지원」(「자동 분석을 지원하지 않는 공고예요」), 「분석 실패」(「이 공고를 분석하지 못했어요」), 「분석 중」(「내 정보로 이 공고를 분석하고 있어요」) 확인 |
| Expo 웹 `/dev/evidence` → 연령 근거 → 「공고문에서 보기」 | 카드 머리 「공고문 3쪽 · 입주자격」, `/documents/…?assessmentId=…`로 이동, 원문 3쪽 형광펜 표시 |
| Expo 웹 `/dev/evidence` → 엑셀 행 근거 | 시트 열림, 파일명 「주택목록_제주시.xlsx」 표시 |
| 명세 문서 diff | 기존 본문은 1장 표·머리말·A5·A10 로그인 문구만 바뀌고 17~22장이 추가됨 |

- 생략·실행 불가 항목과 이유: Android 실기기 확인은 하지 않았다(이름만 바뀌고 화면 동작 변경 없음). 「프로필 없음」 시나리오는 눌러 봤지만 문구를 따로 확인하지 않았다(`NOT_EVALUATED`는 이름이 바뀌지 않음). 실 API 호출은 BE 미구현이라 확인할 수 없다.
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`이 분리 시점과 같은 59bf996임을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - NTC-05·06(Notion A17~A19 임대조건·보증금 전환·전세임대 예상 금액)은 Notion에서 완성된 뒤 저장소 명세에 옮긴다.
  - 접수 상태 코드는 BE 구현(-300) 때 바뀔 수 있다.
  - 웹 콘솔에 가점 줄(`PointsStep`의 `ConditionRow` 안 `InputButton`)이 `<button>` 안에 `<button>`을 둔다는 경고가 있다. 이번 변경 전부터 있던 구조라 고치지 않았다.
  - 공고 상세 코드는 -325·-326(김예원)과 같은 파일이라, 그쪽 작업과 겹치면 충돌을 코드에서 맞춘다.
  - 새 API(A10~A16) FE 호출 연결, 목록 배지의 FE 계산 전환(-327), `INCOME_ASSET` 처리는 범위 밖이다.
- 전달 상태: 미커밋, 미push, MR 없음.
