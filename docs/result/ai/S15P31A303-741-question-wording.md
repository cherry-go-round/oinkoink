# S15P31A303-741 — 추가 질문 문구를 쉬운 말로 정리하기

## 1. 머리말

- 티켓: [S15P31A303-741](https://ssafy.atlassian.net/browse/S15P31A303-741)
- 브랜치: `fix/S15P31A303-741-question-wording`
- 계획서: 생략. 질문 제목(`title`·`separate_title`)만 바꾸고 질문 코드·칼럼·선택지·판정은 그대로 둔다. 바꿀 문구는 사용자가 질문별로 직접 정했다.
- 한 줄 요약: 추가 질문 114개의 제목을 사용자가 정한 문구로 정리했다(105개 변경, 9개는 같은 문구). 칼럼 이름을 풀어 쓴 문구(「계속 살기 시작한 날」)와 설명 없는 법률·행정 용어를 줄이고, 주어·시점(현재·가장 최근)·대상(배우자·세대원)을 문장에 드러냈다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/catalog/column-catalog.json` | 질문 제목 105개, `separate_title` 2개(부모·세대원 차량가액) |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 위와 같음(BE와 같은 문구) |
| `frontend/src/features/additionalQuestions/mockCatalog.json` | 위와 같음(Q17-3은 목업에 없음). 자리표시자 대신 목업 지역명(서귀포시·제주특별자치도)이 들어간 문구 |
| `frontend/src/features/additionalQuestions/mocks.ts` | 목업 질문 4개 |
| `frontend/src/features/profile/additionalFields.ts` | 내 정보 검색에 쓰는 질문 문장(`aliases`)을 새 제목으로 맞춤 |

## 3. 코드

두 차례에 걸쳐 바꿨다.

1. 1차(커밋 `cabe3b92`): 특히 어색한 17개(거주 시작일·주택 처분·혼인 외 출생자·자동차가액·재당첨 감점 예외 등)를 쉬운 말로 바꿨다.
2. 2차: 사용자가 114개 전체의 문구를 정리해 줬고, 그 문구를 질문 코드별로 적용했다. 1차에서 바꾼 질문도 2차 문구로 다시 맞췄다.

문구를 정한 방향(예):

| 질문 | 처음 | 최종 |
| --- | --- | --- |
| Q01-1 | {공고 시·군}에 계속 살기 시작한 날은 언제인가요? | {공고 시·군}에 언제부터 거주하고 있나요? |
| Q02-1 | 소득이 발생하는 근무지는 어느 시·도인가요? | 현재 직장이 있는 시·도를 알려주세요. |
| Q07-1 | 직계존속이 같은 등본에 함께 등재된 날은 언제인가요? | 부모님·조부모님 등 직계존속이 같은 주민등록등본에 등록된 날짜는 언제인가요? |
| Q11-5 | 가족 수가 바뀌어 다른 면적으로 옮기나요? | 가족 수가 달라져 다른 면적의 주택으로 이사하려는 건가요? |
| Q15-7p | 주택이 아닌 곳에 살고 있나요? | 현재 고시원·쪽방 등 일반적인 주택이 아닌 곳에 거주하고 있나요? |
| Q15-8p | 주거취약 거처에 살고 있나요? | 현재 고시원·쪽방 등 주거취약 거처에 거주하고 있나요? |
| Q19-4 | 혼인 중 출생자로 인정된 혼인 외 출생자인가요? | 해당 자녀는 혼인 전에 태어나, 혼인 후 법적으로 혼인 중 자녀로 인정되었나요? |
| Q22-8 | 같이 사는 다른 세대원의 월평균 소득은 얼마인가요? | 부모님·배우자를 제외한 함께 거주하는 세대원의 월평균 소득은 얼마인가요? |

- 자리표시자(`{공고 시·군}`·`{시·도}`·`{공고 지역}`)는 그대로 뒀다. 사용자가 준 목록에는 Q01-1·Q01-2·Q09-6p·Q09-6의 지역 자리가 빠져 있었는데 복사하면서 빠진 것으로 보고 살렸다.
- 부모·세대원을 한 명씩 묻는 `separate_title`은 차량가액 2개만 새 문구에 맞췄다(「{부모} 명의 자동차의 차량가액은 얼마인가요?」). 나머지 `separate_title`은 새 제목과 뜻이 어긋나지 않아 그대로 뒀다.
- Q11-5는 처음에 질문을 빼려 했다. `rental_move_reason`이 국민임대 최근 계약 감점 규칙(평택송화 B13-31 등)의 조건이라 질문을 빼면 1년 안에 계약한 사람의 감점 항목이 계속 「확인 필요」로 남는다. 그래서 질문은 남기고 문구만 바꿨다.
- 1차에서 같은 문구가 됐던 Q15-7p·Q15-8p는 2차 문구로 서로 달라졌다.
- 바꾸지 않은 것: 칼럼 `label`, `reason`, `term_help`, 선택지 이름, DB 주석, 판정 화면의 조건 이름(`conditionFields.ts`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| BE·AI 카탈로그를 읽어 질문 114개 제목을 사용자 목록과 코드별 비교 | 두 파일 모두 어긋나는 질문 0개, 목록에 없는 질문 0개 |
| `cd ai`, `uv run ruff check .`, `uv run pytest -q` | ruff 통과, 2498개 통과·57개 건너뜀 |
| `cd frontend`, `npx prettier --check`(바뀐 FE 파일 3개), `npm run typecheck`, `npx jest` | prettier는 `additionalFields.ts` 줄 길이를 `--write`로 고친 뒤 통과. typecheck 통과, jest 943개 통과 |
| `cd backend`, `./gradlew test --tests '*CatalogFileReaderTest' --tests '*ProfileTest'` | `ColumnCatalogFileReaderTest` 5·`QuestionCatalogFileReaderTest` 3·`OnboardingProfileTest` 18·`ProfileTest` 8개 통과 |
| `git diff` 검토 | 질문 제목·`separate_title`·`aliases`·목업 `title` 문자열과 prettier 줄바꿈만 바뀌었다 |

- 생략·실행 불가 항목과 이유: 백엔드 전체 `./gradlew build`와 DB 통합 테스트(`MemberProfileQueryServiceTest`·`ProfileRepositoryIntegrationTest`)는 Docker가 꺼져 있어 Testcontainers가 PostgreSQL을 띄우지 못해 돌리지 못했다. 1차 때 같은 이유로 6개가 실패했고 문구와 관계없다. `npm run lint`는 1차 때 통과했고 2차에서는 다시 돌리지 않았다.
- 최신 기준 브랜치 반영 여부: 1차는 `origin/develop` `9cafc22d` 위로 rebase한 뒤 push했다. 2차 커밋 뒤 `git rebase --autostash origin/develop`으로 `01907713` 위에 다시 올렸다(충돌 없음, 그 사이 develop 변경에 이번 파일 없음). rebase 뒤 다시 실행한 결과:
  - `cd ai`, `uv run pytest -q`: 2513개 통과·57개 건너뜀
  - `cd backend`, `./gradlew test --tests '*CatalogFileReaderTest' --tests '*ProfileTest'`: 통과
  - `cd frontend`, `npx jest src/features/additionalQuestions src/features/profile`: 255개 통과
  - `cd frontend`, `npm run typecheck`와 `npx jest` 전체: 실패. develop의 S15P31A303-746에서 추가된 `expo-haptics`·`expo-clipboard`가 로컬 `node_modules`에 설치되지 않아 `ComplexExplorer.tsx`·`DepositSlider.tsx`·`HouseLikeButton.tsx`의 모듈을 찾지 못했다(jest는 묶음 2개 실패, 나머지 990개 통과). 이번 변경과 관계없고 `npm install` 뒤 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - Q15-7p·Q15-8p는 묻는 내용이 거의 같다. 서로 다른 공고의 자격을 확인하는 질문이라면 코드는 두고 사용자가 한 번만 답하게 묶는 처리가 필요하다(이번 범위 밖).
  - Q21-9는 원문만으로 근무 장소·인정 범위가 분명하지 않다. 실제 공고의 대상자 기준을 확인한 뒤 문구를 확정한다.
  - Q06-1 문구에 「처분」이 다시 들어갔다(사용자가 정한 문구).
  - 시연 문서(`docs/demo/scenario-1118.md`, `docs/demo/rehearsal-1111.md`)에는 옛 질문 문구가 남아 있다. 시연 대사를 맞출지는 따로 정한다.
- 전달 상태: 1·2차 커밋·push 완료, MR [!537](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/537) 제목·본문을 2차 범위로 고침. 리뷰어 지정·머지 전. BE·AI 공용 카탈로그를 바꿔 담당자 승인 여부 확인 필요
