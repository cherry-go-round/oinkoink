# S15P31A303-201 — 부족 정보 추가 질문 구현

## 1. 머리말

- 티켓: [S15P31A303-201](https://ssafy.atlassian.net/browse/S15P31A303-201)
- 브랜치: `feat/S15P31A303-201-additional-questions`
- 계획서: [S15P31A303-201-additional-questions.md](../../plan/frontend/S15P31A303-201-additional-questions.md)
- 한 줄 요약: 내 분석의 입구 카드와 줄의 `입력하기`에서 여는 추가 질문 시트를 A22~A27 mock으로 구현했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `frontend/src/features/additionalQuestions/` | 새 기능 폴더. 타입, API, 질문 순서(`flow.ts`), 답 변환·입력 범위(`answers.ts`), 문구, 시트 상태 훅, 시트·입력 칸·기간 목록·세대원 카드·입구 카드 |
| `.../additionalQuestions/mocks.ts` | A22~A27 mock. 저장한 답은 메모리에 두고 다음 조회에 돌려준다 |
| `.../additionalQuestions/mockCatalog.json`, `mockCatalog.ts`, `components/MockQuestionGroupSwitcher.tsx` | 개발용 「추가 질문 전체」 시나리오. Figma 문구로 v1 질문 113개와 선행 19개를 넣고 Q01~Q23 칩으로 묶음별 시트를 연다 |
| `frontend/src/api/mocks/index.ts` | A22~A27 경로, A1 응답에 저장한 답 반영 |
| `frontend/src/features/announcementDetail/` | 시트·입구 카드 연결, 질문이 있는 줄에만 `입력하기` 표시, 고정 탭 위 틈 수정, 저장한 답을 A1·A3·A4 mock에 반영 |
| `frontend/src/features/onboarding/components/CountField.tsx` | 선택 값 `maxDigits`, `message` 추가. 기본 동작은 그대로다 |
| `docs/api/notice-analysis-api.md` | 같은 등본 부모·세대원의 Q22를 한 건으로 묻는 규칙 반영 |

## 3. 코드

- 저장 범위는 사용자가 고르지 않는다. API 원칙대로 질문의 `saveScope`로 배지만 바꾼다. 하단 저장 안내 문구는 사용자 결정으로 빼서 구분은 배지로만 한다.
- `✕`는 API를 부르지 않는다. 앞에서 저장한 답은 유지하고, 저장이 있었으면 시트를 닫을 때 판정과 남은 질문을 다시 조회한다.
- 시트 틀은 공통 `SheetModal`을 쓴다. 저장 중에 뒤 막으로 닫으면 응답이 와도 시트를 다시 열지 않는다.
- 입력 칸은 온보딩 부품을 그대로 쓴다. 예외는 자녀별 카드(작은 네/아니요 칩)와 세대원 관계 선택(`ChoiceChips`)이다.
- FE는 의미가 분명한 범위만 막는다. 미래 날짜(Q14-2 제외), 회·개월 세 자리, 일수 다섯 자리, 순위 1 이상이다. 금액 상한과 기간 겹침은 서버 검증에 맡긴다.
- 답을 저장하면 mock의 줄이 재판정된 것처럼 바뀐다. 실제 재판정이 아니므로 -323에서 지운다.
- 개발 중 코드 수정 직후 `입력하기`가 열리지 않은 적이 있었다. 코드를 건드리지 않은 상태와 새로 고친 뒤에는 재현되지 않았고, 원인은 확정하지 못했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx jest` | 18개 파일, 326개 통과(rebase 뒤). 질문 113개의 A23 요청 변환과 선행 19개의 여닫힘 포함 |
| `npm run lint` | 통과 |
| `npx tsc --noEmit` | 통과 |
| `npm run format:check` | 통과 |
| 웹 미리보기(mock, 8082) | 입구 카드, 이어 묻기 전체, 형식별 입력, 모름, 저장 실패, 질문 사라짐, `✕`, 거주 기간, 세대원 추가·삭제, 자녀 추가, Q12·Q19 뒤 질문, Q22 한 건, 미래 날짜 차단 확인 |

- 생략·실행 불가 항목과 이유:
  - Android 실기기 키보드 가림은 확인하지 못했다.
  - 실 API 연결은 -309·-455가 없어 확인하지 못했다.
  - 묶음 전체를 화면으로 눌러 보지는 않았다. Q12·Q19·Q22 외에는 단위 테스트로 확인했다.
  - 저장한 답 다시 채우기는 단위 테스트로만 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`으로 rebase했고 충돌은 없었다. -462로 바텀시트 공통 틀 `SheetModal`이 생겨 추가 질문 시트도 옮겼다. rebase 뒤 위 검사를 다시 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 네 기준 모두 mock 기준으로 동작한다.
- 남은 작업·위험:
  - 뒤 질문이 둘인 선행(Q12-1, Q15-8p, Q16-6)의 두 번째 질문을 여는 방식이 미정이다. mock은 가정이고 문서에는 쓰지 않았다.
  - 표시 조건이 없는 칸이 있다. `residence_start_date`, `disability_severity`처럼 대상이 아닌 사람에게 나올 수 있어 BE·AI 확인이 필요하다.
  - 태아로 추가한 자녀에게도 Q19-1을 묻는다. 실제 동작은 BE의 `subjects`에 달렸다.
  - 입구 카드와 `입력하기` 표시 조건, Q19 칩은 API를 연결한 뒤 다시 본다.
  - 실 API 모드에서는 -309 전까지 입구 카드가 숨겨지고, `questionIds`가 비면 「정보 필요」로 보인다.
  - Notion 명세서에는 Q22 변경과 확인 항목 40~43번이 반영되지 않았다.
- 전달 상태: 커밋·push했고 MR을 올린다. 머지는 사람이 하고, Jira 완료는 머지 확인 뒤에 한다.
