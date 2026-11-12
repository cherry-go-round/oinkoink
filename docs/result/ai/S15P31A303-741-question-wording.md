# S15P31A303-741 — 어색한 추가 질문 문구를 쉬운 말로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-741](https://ssafy.atlassian.net/browse/S15P31A303-741)
- 브랜치: `fix/S15P31A303-741-question-wording`
- 계획서: 생략. 질문 제목(`title`·`separate_title`)만 바꾸고 질문 코드·칼럼·선택지·판정은 그대로 둔다. 바꿀 문구는 대화에서 질문별 후보를 보고 사용자가 직접 골랐다.
- 한 줄 요약: 칼럼 이름을 풀어 쓴 문구(「계속 살기 시작한 날」)와 법률·행정 용어(처분, 혼인 외 출생자, 자동차가액 등)가 드러난 추가 질문 제목 17개를 쉬운 말로 바꿨다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/catalog/column-catalog.json` | 질문 제목 16개, `separate_title` 2개 |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 위와 같음(BE와 같은 문구) |
| `frontend/src/features/additionalQuestions/mockCatalog.json` | 위와 같음. 자리표시자 대신 목업 지역명(서귀포시·제주특별자치도)이 들어간 문구 |
| `frontend/src/features/additionalQuestions/mocks.ts` | 목업 질문 1개(주택 처분 여부) |
| `frontend/src/features/profile/additionalFields.ts` | 내 정보 검색에 쓰는 질문 문장(`aliases`) 10개 |

## 3. 코드

바꾼 문구(BE·AI 카탈로그 기준):

| 질문 | 전 | 후 |
| --- | --- | --- |
| Q01-1 연속거주 시작일 | {공고 시·군}에 계속 살기 시작한 날은 언제인가요? | {공고 시·군}에 언제부터 살고 있나요? |
| Q01-2 시·도 최종전입일 | {시·도}에 계속 살기 시작한 날은 언제인가요? | {시·도}에 언제부터 살고 있나요? |
| Q09-6 배우자 연속거주 시작일 | 배우자가 {공고 지역}에 계속 살기 시작한 날은 언제인가요? | 배우자는 {공고 지역}에 언제부터 살고 있나요? |
| 주거취약 거처 거주 시작일 | 그 거처에 살기 시작한 날은 언제인가요? | 지금 사는 곳에 언제부터 살고 있나요? |
| 주택 처분 여부 | 주택을 처분한 적이 있나요? | 가지고 있던 집을 팔거나 넘긴 적이 있나요? |
| 주택 처분일 | 주택을 마지막으로 처분한 날은 언제인가요? | 마지막으로 집을 팔거나 넘긴 날은 언제인가요? |
| 소득 근무지 | 소득이 발생하는 근무지는 어느 시·도인가요? | 일하는 곳은 어느 시·도에 있나요? |
| 혼인 외 출생자 | 혼인 중 출생자로 인정된 혼인 외 출생자인가요? | 결혼 전에 태어났지만, 부모님이 결혼한 뒤 혼인 중 자녀로 인정받았나요? |
| 자동차가액(부모·배우자·세대원, 따로 묻는 문구 2개 포함) | ~의 자동차가액은 얼마인가요? | ~의 자동차 가격(차량가액)은 얼마인가요? |
| Q11-6 재당첨 감점 예외 | 재당첨 감점 예외에 해당하나요? | 재당첨 감점을 받지 않는 예외 대상인가요? |
| 미성년 세대주 예외 | 미성년 세대주 예외 중 해당하는 것을 골라주세요 | 미성년자도 세대주로 신청할 수 있는 경우 중 해당하는 것을 골라주세요 |
| 지구주민 우선공급 | 이번 지구주민 우선공급을 받았나요? | 이 지구 주민 대상 우선공급으로 이미 집을 받았나요? |
| 비주택 거주 | 주택이 아닌 곳에 살고 있나요? | 고시원·쪽방처럼 집이 아닌 곳에 살고 있나요? |
| 주거취약 거처 거주 | 주거취약 거처에 살고 있나요? | 고시원·쪽방처럼 집이 아닌 곳에 살고 있나요? |
| Q11-5 감점 배제 사유 | 가족 수가 바뀌어 다른 면적으로 옮기나요? | 가족 수가 달라져서 크기가 다른 집으로 옮기려는 건가요? |

- 거주 시작일 질문은 「연속거주 시작일」을 그대로 풀어 쓴 문구라 어색했다. 「언제부터 살고 있나요?」로 바꿨다.
- Q11-5는 처음에 질문을 빼려 했다. 그런데 `rental_move_reason`이 국민임대 최근 계약 감점 규칙(평택송화 B13-31 등)의 조건이라 질문을 빼면 1년 안에 계약한 사람의 감점 항목이 계속 「확인 필요」로 남는다. 그래서 질문은 남기고 문구만 바꿨다.
- `additionalFields.ts`의 `aliases`는 내 정보 화면 검색어다. 옛 질문 문장을 새 문장으로 바꿔 질문 제목과 맞췄다.
- 바꾸지 않은 것: 직계존속 2개 질문(4186·6072행 부근), 「같은 유형 주택」·「구역」·「이 기업」처럼 모호한 문구(사용자 결정으로 그대로 둠). 칼럼 `label`, DB 주석, 판정 화면의 조건 이름(`conditionFields.ts`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai`, `uv run pytest tests/catalog -q` | 32개 통과 |
| `cd ai`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest -q` | ruff 통과, 2498개 통과·57개 건너뜀 |
| `cd frontend`, `npx prettier --check`(바뀐 FE 파일 3개), `npm run typecheck`, `npm run lint`, `npx jest` | 모두 통과. jest 86개 묶음 941개 통과 |
| `cd backend`, `./gradlew test --tests 'com.oinkoink.domain.member.profile.*'` | 67개 중 61개 통과. `ColumnCatalogFileReaderTest`·`QuestionCatalogFileReaderTest`·`ProfileTest`·`OnboardingProfileTest` 통과. 실패 6개는 `MemberProfileQueryServiceTest`·`ProfileRepositoryIntegrationTest`로, Docker가 꺼져 있어 Testcontainers가 PostgreSQL을 띄우지 못해 Spring 컨텍스트를 만들지 못했다(`Could not find a valid Docker environment`). 문구와 관계없다 |
| `git diff` 검토 | 다섯 파일 모두 질문 제목·`separate_title`·`aliases` 문자열만 바뀌었고 줄 끝(CRLF/LF)은 그대로다 |

- 생략·실행 불가 항목과 이유: 백엔드 전체 `./gradlew build`는 Docker가 꺼져 있어 돌리지 않았다. 카탈로그를 읽는 단위 테스트는 위에서 통과했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`8da29185`) 위에서 브랜치를 따 위 검사를 실행했다. MR 직전 `git rebase --autostash origin/develop`으로 `9cafc22d` 위에 다시 올렸다(충돌 없음, 그 사이 develop 변경에 이번 파일 없음). rebase 뒤 `cd frontend`, `npx jest src/features/additionalQuestions src/features/profile`(255개 통과)·`npm run typecheck`(통과), `cd ai`, `uv run pytest -q`(2498개 통과·57개 건너뜀)를 다시 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - 비주택 거주·주거취약 거처 거주 두 질문이 같은 문구가 됐다. 한 공고에서 두 질문이 함께 나오면 같은 질문을 두 번 묻는 것처럼 보일 수 있다.
  - 시연 문서(`docs/demo/scenario-1118.md`, `docs/demo/rehearsal-1111.md`)에는 옛 질문 문구가 남아 있다. 시연 대사를 맞출지는 따로 정한다.
- 전달 상태: 커밋·push 완료, MR [!537](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/537) 생성. 리뷰어 지정·머지 전. BE·AI 공용 카탈로그를 바꿔 담당자 승인 여부 확인 필요
