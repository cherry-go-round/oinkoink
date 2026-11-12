# S15P31A303-638 — 서류 목록을 판정 대신 공고 서류 묶음으로 나누기

## 1. 머리말

- 티켓: [S15P31A303-638](https://ssafy.atlassian.net/browse/S15P31A303-638)
- 브랜치: `feat/S15P31A303-638-document-requirement-group`
- 계획서: [S15P31A303-638-document-requirement-group.md](../../plan/backend/S15P31A303-638-document-requirement-group.md)
- 한 줄 요약: 서류 체크(B20·B22·10 화면)가 판정 기록 대신 추출의 서류 묶음(`requirement_group`)으로 필수·해당자 서류를 나눈다. 판정이 없거나 언제 했든 같은 목록이 나온다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| BE `preparation/domain` | `DocumentDecision`이 `REQUIRED`·`CONDITIONAL` 두 값. `DocumentListRule.decide`(묶음 → 결정)·결정별 필요 이유 문구. 판정 관련 규칙(`mergeDecisions`·`toTargetKey`·`NOT_JUDGED`) 삭제. `DocumentProgress`가 해당자 서류는 준비 전이면 세지 않음 |
| BE `preparation/application`·`infrastructure` | `Requirement`에 `requirementGroup`. 판정 기록 조회(`findJudgedDocuments`)·자녀 id 조회(`findChildIds`) 삭제. `DocumentListService`가 요건마다 결정과 체크 항목 하나(`SELF`·`HOUSEHOLD`)를 만듦. `includeNotRequired` 인자 삭제 |
| BE 응답 | B20 `judged`·`targets[].decision`·`reason`·`missingFields`, B22 `judged` 삭제 |
| BE `presentation` | B20 API 설명·예시, B22 예시. `includeNotRequired` 파라미터 삭제(보내도 무시됨) |
| FE `features/documentCheck` | 타입·`checklist.ts`(`splitDocumentsByDecision`·`flattenDocuments`·새 `countProgress`)·mock(평택송화 꼴)·API·쿼리 키·서류 체크 화면 |
| 문서 | API 명세 B20·B22·변경 이력(11/10 -638), `backend/.../domain/README.md` |

## 3. 코드

- **결정 규칙**: `COMMON`·`ELIGIBILITY`·`POST_SELECTION`은 필수, `EXTRA`·묶음 없음은 해당자. `ELIGIBILITY`는 신청 구분으로 이미 걸렀고, `POST_SELECTION`은 단계로 이미 걸렀으니 모두 낸다고 봤다(사용자 결정). 묶음이 없는 요건을 해당자로 둔 것은, 모르는 서류를 「필수」로 진행률 분모에 넣는 것보다 조건 글과 함께 보이는 쪽이 덜 틀리기 때문이다.
- **체크 항목**: 판정이 사람을 펼치던 일을 없애고, 세대원별 서류는 「세대원 수만큼」 한 항목으로 둔다(사용자 결정). 그래서 서류 목록이 회원 프로필과도 무관해졌고, `HouseholdMemberService`·자녀 id 조회 의존을 뺐다.
- **진행률**: B22(`DocumentProgress.CheckTarget.counted`)와 FE(`countProgress`)가 같은 규칙을 쓴다. 필수 대상은 늘, 해당자 대상은 `UNPREPARED`가 아닐 때만 센다. 재확인 필요 대상은 분모에 들어가되 준비로 세지 않는다(기존 규칙 유지).
- **화면**: 필수 서류는 지금처럼 출처별 묶음. 그 아래 「해당하면 내는 서류 n」 칸에 조건 글과 「해당 시」 칩을 보이고, 4건 넘으면 「나머지 n건 펼쳐 보기」로 접는다. 요약 카드에 「모두 내는 서류만 세요. 해당하는 서류는 체크하면 더해져요.」를 더했다. 「확인 필요」 칩·빨간 사유 줄·「내게 필요 없는 서류도 보기」를 뺐다. 체크 질문 상자 배경은 오류 색이 아니라 안내 색(`bgInfo`)으로 바꿨다.
- **테스트 fixture**: `document-list-fixture.sql`의 요건에 `requirement_group`을 넣었다. 판정 기록 행은 남겨 「판정이 있어도 목록이 같다」를 검사한다.
- **서류 근거(11/10 범위 추가)**: B20·B21 `evidenceClauseIds`를 `payload_json.evidence_clause_ids`가 아니라 `evidence_link`(`owner_kind = doc_requirement`)에서 읽는다. 추출 저장(`ai/.../store/rows.py`)이 객체 근거를 `evidence_link`로 풀어 넣고 `payload_json`에는 두지 않아서, -187부터 모든 공고에서 비어 「공고문에서 보기」가 뜨지 않았다. A8(`JdbcNoticeEvidenceQueryRepository.findOwnerClauseIds`)과 같은 연결·순서다. fixture도 실제처럼 `evidence_link` 행으로 바꿨다.

가독성 검토: `DocumentListService`의 대상 펼치기 내부 레코드(`DocumentTargets`, 판정 줄 → 사람 항목)를 지우고 `toDocument` 한 메서드로 줄였다. 결정·문구 규칙은 domain의 `DocumentListRule`에 두고 서비스는 조립만 한다. 남은 한계: FE `summarizeDocument`의 사람별 펼치기(`isSplit`)는 지금 응답에서는 항상 한 항목이라 쓰이지 않지만, B16 계약이 사람별 키를 받으므로 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests 'com.oinkoink.domain.preparation.*'` | 성공. 서류 모듈 19개 테스트 클래스 모두 실패 0. 근거 수정 뒤 140개 실패 0 |
| `./gradlew build` (checkstyle·assemble·전체 test) | 성공(exit 0) |
| `npm run typecheck` | 성공. 단 로컬 `.expo/types/router.d.ts`(예전 Expo 실행이 만든 라우트 타입)가 낡아 무관한 파일 라우트 오류가 났다. CI에는 이 파일이 없어서 잠시 치우고 돌려 통과를 확인한 뒤 되돌렸다 |
| `npx eslint src/features/documentCheck src/api/mocks/index.ts` | 성공(오류 0) |
| `npm run lint` | 실패 20건. 모두 이번에 손대지 않은 파일의 `@tanstack/react-query` `import/no-unresolved`다. 이번 변경과 무관하지만 develop에서 같은지는 확인하지 않았다 |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 성공. 53개 묶음 677개 |
| Expo 웹 mock 모드(375px)로 `mock-record-1` 서류 체크 | 필수 묶음 「서류 준비 2 / 5」, 「해당하면 내는 서류 7」에 조건 글·「해당 시」 칩, 「나머지 3건 펼쳐 보기」. 외국인등록사실 증명서를 체크하자 「3 / 6」으로 바뀜. 펼치기 동작 확인 |

- 생략·실행 불가 항목과 이유: 실서버 데이터 확인은 배포 전이라 하지 않았다. 평택송화 실데이터는 이 작업 전에 DB에서 묶음 값(`COMMON` 6·`EXTRA` 44)만 확인했다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `git rebase --autostash origin/develop`로 세 번 반영했다(기준 `841995e3` → `238ad0ec` → `e95eb9a5`). 마지막 반영에서 -333과 API 명세 변경 이력이 겹쳐 두 항목을 모두 남겼다. 마지막 반영 뒤 `./gradlew build` 성공, `npm run typecheck`(낡은 로컬 라우트 타입 제외) 성공, `npm test -- --ci` 55개 묶음 713개 통과.
- 작업 중 사고: FE 의존성이 덜 깔려 있어 `npm ci`를 돌렸는데, 11/04부터 켜져 있던 Expo 웹 서버(8082)가 파일을 잡고 있어 중간에 실패했다. 사용자 승인 뒤 그 서버를 끄고 다시 설치했다. 그 서버는 지금 꺼져 있다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 세대원별 서류를 이미 사람별 키(`PERSON:{id}`·`SPOUSE`)로 체크한 기록은 체크가 안 보인다. 실서버에는 테스트 기록만 있어 옮기지 않았다(계획서 열린 질문).
  - `ELIGIBILITY`가 필수라, 한 신청 구분 안에서도 사람마다 다른 자격 증빙(예: 샘플 청년 전세임대의 수급자 증명서)이 필수로 보인다. 추출이 그런 서류를 `EXTRA`로 나누면 해결된다.
  - 추출 품질(개발 서버 공고 36개 집계, 11/10): 서류 근거는 BE가 엉뚱한 칸을 읽던 문제라 이 MR에서 고쳤다(배포 뒤 실서버에서 근거가 실제로 뜨는지는 확인 전). LH 국민임대 등 20여 공고는 심사 서류가 「접수」 단계로 들어가 있고, 계약 서류는 6개 공고에만 있다. 서류가 없는 공고가 8개다. AI 쪽에 따로 전달한다.
  - 선정순위로 서류 거르기(고른 순위의 서류는 필수, 다른 순위 전용 서류는 숨김)는 추출의 서류 → 순위 규칙 연결(`supports_rule_ids`)이 채워진 뒤 별도 티켓으로 한다. 지금은 공고마다 연결이 들쭉날쭉하다.
  - 「세대원 수만큼」 서류는 한 항목이라 화면 줄 아래에 대상 이름이 아니라 필요 이유가 보인다. 「세대원 수만큼」을 줄에 따로 보일지는 디자인 확인이 필요하다.
- 전달 상태: 커밋 4개(BE·FE·문서·결과 문서 갱신), push·MR 전. push·MR 승인이 필요하다. 머지는 사람이 한다.
