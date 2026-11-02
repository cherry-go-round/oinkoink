# S15P31A303-361 — [FE][NTC·APP·CHG] Home 화면 API 초안·계약 정리

## 1. 머리말

- 티켓: [S15P31A303-361](https://ssafy.atlassian.net/browse/S15P31A303-361)
- 브랜치: `docs/S15P31A303-361-home-api-contract` (origin/develop `93128e0`에서 분리)
- 계획서: [S15P31A303-361 계획](../../plan/frontend/S15P31A303-361-home-api-contract.md)
- 한 줄 요약: 홈 API를 컴포넌트별 A20(공고 건수)·A21(공고 일정)·A22(신청 기록 카드)로 정해 Notion 명세서에 넣었다. 저장소 명세는 Notion 구조로 재배치하고 A17~A22를 옮겼다. 홈 코드의 이름은 용어사전에 맞췄고, 공급계획 칸과 스크랩 토글은 뺐다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| Notion 「FE-BE API 명세서(11/02)」 | 빠른 탐색 영역 표·전체 Endpoint 목록·변경 이력에 홈 추가, 「홈 호출 구성」 소절, 🏡 홈 영역과 A20~A22 섹션 |
| `docs/api/notice-analysis-api.md` | Notion 순서로 재배치(장 번호 제거), 「빠른 탐색」·Reference 묶음, A17~A19(Notion에서 옮김), 홈 호출 구성·A20~A22, 본문 「n장」 참조를 섹션 이름으로 |
| `docs/README.md`, `AGENTS.md` | 명세 이름·범위(A1~A22)를 바꿈 |
| `docs/api/notice-list-api.md` | 재배치로 바뀐 A11 앵커 링크 |
| `backend/src/main/java/com/oinkoink/domain/judgment/` (19파일), `backend/src/test/.../judgment/application/` (2파일) | 주석·README의 「명세 n장」 → A번호·섹션 이름 |
| `frontend/src/features/announcementDetail/` (4파일), `announcements/types.ts`, `evidence/types.ts` | 주석의 「n장」 → A번호·섹션 이름 |
| `frontend/src/features/home/types.ts` | `StatusFlow`·`HousingApplicationStatus`·`TerminationReason`·`MultipleApplicationNotice`, 건수 두 칸, 스크랩 칸 삭제 |
| `frontend/src/features/home/statusFlow.ts` | 새 파일. `statusFlow`별 진행 막대·선택지 고정 표, 종료 선택지, `getStepIndex` |
| `frontend/src/features/home/mocks.ts` | 새 이름·코드, 진행 단계 표를 `statusFlow.ts`로 옮김, 공급계획·스크랩 값 삭제 |
| `frontend/src/features/home/components/AnnouncementSummaryStats.tsx` | 공급계획 칸 삭제 |
| `frontend/src/features/home/components/MyApplicationCard.tsx`, `ProgressEditMenu.tsx` | 신청 상태 코드·고정 표 사용, 상태 선택과 종료를 다른 콜백으로 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 「스크랩만 보기」 토글 삭제, `handleStatusChange`·`handleTerminate` |

## 3. 코드

### 홈 API 계약 (Notion·저장소 A20~A22)

- **컴포넌트별 나눔**: 다른 화면(공고 상세 탭별 A14~A16 등)과 같게, -247의 「한 번 호출」 대신 컴포넌트마다 API를 뒀다. 한 컴포넌트가 실패해도 그 자리만 「다시 시도」를 띄운다.
- **A20 건수 전용**: 처음에는 A13(필터 시트 건수)을 두 번 부르는 안이었다. A13은 A11 필터를 모두 받는데 홈은 `region`만 필요해서, `{upcomingCount, openCount}`를 한 번에 주는 전용 API로 바꿨다. 세는 규칙은 A11과 같다고 적어 01 목록 건수와 맞게 했다.
- **관심 지역은 기기 저장**: 사용자 결정. A20·A21이 `region`(A11과 같은 지역 이름)을 받는다. -351의 관심 지역 저장·조회 API는 쓰지 않는다.
- **뺀 것**: 공급계획 칸(데이터·수집이 어디서도 고려되지 않음, AI·DB 확인), 스크랩(찜 2차), 별도 정정 카드·달력 바로가기·서류 준비 n/m(화면에 없음).
- **용어사전 점검**: `duplicateNotice` → `multipleApplicationNotice`(중복신청은 Multiple Housing Applications, Duplicate Request와 구분), 단지형·호별형을 묶던 `complex` → `statusFlow: STANDARD`, 「일반공급」은 공급구분이라 `trackName` → `supplyClass`, 신청 기록의 신청 구분이 있으므로 `bestRank` → A1과 같은 `rank`, 화면 「진행 단계」 → 신청 상태, 「접수 전」 → 접수 예정(`UPCOMING`). 물색형 「입주대상자 선정」은 용어사전에 `HOUSING_SELECTED`로 있어 확인 항목에서 뺐다.

### 명세 구조 재배치

- Notion 페이지를 저장소 마크다운으로 변환해 섹션별로 비교했다. **A1~A16은 저장소 쪽이 같거나 더 자세했다**(-251·-355 때 BE가 저장소에 먼저 반영). 그래서 본문은 저장소 것을 그대로 두고 순서·제목만 Notion에 맞췄다. A17~A19와 홈 섹션·영역 표·홈 호출 구성만 Notion에서 가져왔다.
- Notion 전용 블록은 바꿨다: 영역 callout → 인용문, 「추가 확인」 토글 → `###` 소제목. 결정 기록은 저장소 표가 Notion 맨 위 토글보다 자세해 「Reference · 결정 기록」으로 맨 뒤에 두었다.
- 「변경 이력」 안의 장 번호는 당시 기록이라 두었다. 나머지 「n장」은 번호가 아니라 가리키던 내용으로 바꿨다(예: 「(16장)」 → 「(결정 기록)」).

### 장 번호 주석

- 코드 주석의 「명세 n장」 중 일부는 장이 끼어들며 이미 틀려 있었다(FE 「13장 `idStatus`」는 그때 이미 14장이었고, FE `api.ts`의 「14장」은 오류 코드를 가리켰다). 번호 대신 내용으로 바꿨다: 「명세 A1·A2」, 「명세 A3」, 「명세 Reference · 상태 코드」, 「명세 Reference · 오류 코드」, 「명세 공통 비교 모델」 등. 주석만 바뀌고 동작은 같다.

### 홈 코드

- 진행 막대·선택지는 카드 데이터에서 빼고 `statusFlow.ts` 고정 표에서 찾는다(계약: 서버는 `statusFlow`·`status`만). 현재 상태 모름(`UNKNOWN`)처럼 선택지에 없는 상태는 첫 칸이다.
- 종료 선택(미선정·취소·포기)은 신청 상태가 아니라 종료 사유라서, 메뉴 콜백을 `onStatusSelect`·`onTerminate`로 나눴다. 이전에는 한 문자열 key로 섞여 있었다.
- 화면 문구(「진행 단계 수정」, 「중복신청 안내」, 「접수 전」)는 그대로다. 공고 목록 탭 키(`beforeReceipt`·`receiving`)는 공고 목록(-327) 이름이라 두었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| Notion `update_content`·`insert_content` | 경고 없이 반영 |
| 저장소 명세 제목 순서 vs Notion 제목 순서 | 같음(저장소에만 사용 원칙·변경 이력·담당 표기·용어·결정 기록이 별도 `##`) |
| 내용 보존: 바꾸기 전·후 비어 있지 않은 줄 수 | 1,691 → 2,228. 늘어난 537줄은 A17~A22·영역 표·홈 호출 구성·변경 이력(옮긴 A17~A22 + callout 496줄) |
| `grep -n -E '[0-9]+장'` (명세) | 변경 이력 5줄과 「카드 1장」 문장만 남음 |
| `grep -rn -E '[0-9]+장' backend/src frontend/src` | 없음 |
| 문서 안 앵커 링크 4개 | `#빠른-탐색`·`#reference--결정-기록`·`#용어`·`#홈-호출-구성` 모두 실제 제목 |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과(경고 없음) |
| `npm run format:check` (`frontend/`) | 처음 `statusFlow.ts` 한 파일이 어긋나 `prettier --write`로 맞춘 뒤 통과 |
| `./gradlew compileJava compileTestJava` (`backend/`) | 성공(exit 0). 주석만 바꿔 테스트 실행은 생략. 처음 `--offline`으로 돌렸을 때는 Gradle 플러그인이 캐시에 없어 실패했다 |
| `npx expo start --web` + Browser 패널(375×812, 개발용 목 로그인) | 건수 두 칸(접수 전 5건·접수 중 12건), 「공고 일정」에 스크랩 토글 없음 |
| 진행 단계 수정(단지형) | 선택지 7개(상태 5 + 미선정·취소·포기), 지금 상태 선택 표시. 예비입주자 → 막대 「당첨·예비」 칸. 계약 완료 → 축하 안내·중복신청 안내 사라짐 → 옮기기 → 「진행 중인 신청이 없어요」 |
| 물색형 시나리오 | 막대 3칸, 「입주대상자 선정」 현재 단계, 「주택을 찾고 계약을 준비해요」. 취소·포기 → 「신청 관리의 종료 목록에서…」 |
| 콘솔 오류 | 없음 |
| `git diff --check` | 문제 없음 |

- 생략·실행 불가 항목과 이유: Android 에뮬레이터·실기기는 확인하지 않았다(이름 변경·칸 삭제라 웹 확인으로 대신함). 확인 중 Browser 패널 너비가 바뀌어 첫 팝오버 위치가 어긋나 보였는데, 측정 뒤 화면 너비가 바뀐 탓이고 이번 변경과 무관하다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `git fetch origin`, `git rebase origin/develop`(`f13cc62`, -353·-325·-204·-363·-365 머지 포함)을 했다. `docs/README.md`가 양쪽에서 바뀌어 충돌했고, 이번 명세 행과 -353이 추가한 「공고 목록·지역 계약」(`docs/api/notice-list-api.md`) 행을 둘 다 남겼다. 새 `notice-list-api.md`가 옛 앵커 `#17-a11-공고-목록`을 가리켜 `#a11-공고-목록`으로 고쳤다(첫 커밋에 포함). develop에서 들어온 코드에 「n장」 주석은 없었다. rebase 뒤 `npm run typecheck`·`lint`·`format:check`, `./gradlew compileJava compileTestJava`, `git diff --check`를 다시 돌려 모두 통과했다.
- push 뒤 -356(A4 순위·가점, `b294944`)이 develop에 머지되어 MR이 충돌로 막혔다. 다시 rebase했다. -356이 명세 A4에 고친 세 줄(`pendingHigherRanks` 행, 「A4 추가 확인」 두 행)은 Git이 재배치된 A4 섹션에 자동으로 합쳤다. 판정 `README.md` 패키지 표는 -356 쪽 행(A4 추가)을 기준으로 하고 「명세 5장」 → 「명세 A3」만 얹었다. -356이 새로 넣은 코드 주석 「명세 6장」 6곳(`README.md`, `AssessmentRankingService`, `RankingAssembler`, `RankingResponse` 2곳, `RankingAssemblerTest`)을 「명세 A4」로 바꿔 첫 커밋에 넣었다. 이후 `./gradlew compileJava compileTestJava`, `git diff --check` 통과(FE 파일은 develop에서 바뀌지 않아 FE 검사는 다시 돌리지 않았다).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「BE 담당자와 합의한 계약이 팀 참조 문서에 반영된다」: Notion·저장소에 초안 계약을 넣었고, -247 담당(홍석호님) 합의는 아직이다. 합의로 바뀌면 두 곳을 같이 고친다.
  - 나머지 세 기준(요소별 필드, 정상·빈 값·판정 상태·오류 구분, -247과 겹치지 않게 보완)은 A20~A22의 필드 표·「빈 값·상태」 표·「화면·기획과 다르게 정한 것」 표로 충족했다.
- Notion에 없는 저장소 내용: -251·-355·-356 때 BE가 저장소에만 반영한 것들이다. 이번에는 Notion을 고치지 않았다.
  - A1 최상위 `failureReason` 칸, `defaultTrack` `null` 설명, 재사용 키·동시 POST 설명
  - A3 `noticeDate`·`profileUpdatedAt`·`itemCode` `null`, `scope` `TIER`, `linkAction` 규칙
  - 예시 `assessmentId` 모양(Notion은 `eval-youth-example`, 저장소는 `1024:track-youth`)
  - A4 `pendingHigherRanks` 모양(`{rank, missingFields}`)·만드는 규칙, 가점 계산 전 `points` `null`(-356)
  - A6 저장 위치, A7·A8 공고 버전 설명
- 남은 작업·위험:
  - 홈 API 연결·mock 응답(-332), 카드 요약 문자열을 `applicantType`·`supplyClass`로 나누는 일(-332), 관심 지역 기기 저장(-354)
  - 신청 상태 변경·종료·「신청 이력으로 옮기기」는 여전히 화면 안 상태로만 바뀐다(-186·-208)
  - BE 주석 21파일을 건드려 진행 중인 BE 브랜치와 주석 줄이 충돌할 수 있다. 충돌하면 그때 해결한다(사용자 결정)
- 전달 상태: 커밋 3개를 push했다. MR은 사용자가 만든다. 머지는 사람이 한다. Jira -361은 진행 중.

## 6. Jira 본문 수정

사용자 허락을 받아 11/02에 아래대로 반영했다. 다른 사람이 맡은 티켓이라 본문 맨 앞에 바뀐 이유를 붙였다(-353 형식). 완료된 -195는 본문을 두고 댓글을 달았다. -351 제목(「…관심 지역 조회·저장 API와 홈 필터 연동」)은 바꾸지 않았다.

### S15P31A303-247 [BE] Home 화면 API (홍석호 · 해야 할 일)

맨 앞에 추가:

> **(11/02 -361) 홈 API를 다른 화면처럼 컴포넌트별로 나눴다.** 계약은 `docs/api/notice-analysis-api.md`·Notion 명세서의 「홈 호출 구성」, A20~A22를 따른다. 아래 1~4는 이렇게 바뀐다.
>
> - 결과 3칸 → **A20 `GET /me/home/notice-counts?region=`**: 접수 예정·접수 중 공고 수. 종합 결과로 세지 않으므로 `UPDATING`·`NOT_EVALUATED` 처리가 필요 없다. 공급계획 칸은 없다
> - 내 공고 → **A22 `GET /me/home/applications`**: 진행 중 신청 기록 카드(신청 상태 코드·`statusFlow`·예상 순위·다음 일정·정정 배지·중복신청 검토 한 줄). 서류 준비 n/m은 화면에 없어 1차 제외
> - 정정 카드 → 카드의 `corrected` 배지만. 별도 정정 카드는 디자인이 나오면 추가
> - 달력 바로가기 여부 → 제외. 대신 **A21 `GET /me/home/schedules?from=&to=&region=`**(홈 주간 달력, 관심 지역 공고 접수 일정 + 신청 기록 공고의 확정 일정) 추가
> - 관심 지역은 서버에 저장하지 않고 FE가 `region`으로 보낸다(-351 저장 API 없음)

완료 기준 첫 줄 「Home API 한 번 호출로 결과 3칸·내 공고·정정 카드·바로가기 여부」 → 「A20·A21·A22 API(건수·일정·신청 기록 카드)」.

### S15P31A303-332 [FE] Home 화면 API 연동 (김예원 · 해야 할 일)

맨 앞에 추가:

> **(11/02 -361) Home API가 컴포넌트별 A20(건수)·A21(일정)·A22(신청 기록 카드)로 나뉘었다.** 각 컴포넌트를 따로 부르고, 하나가 실패하면 그 자리만 「다시 시도」를 띄운다. 공급계획 칸·「스크랩만 보기」는 -361에서 화면에서 뺐고, 홈 코드 이름(`statusFlow`·`status`·`multipleApplicationNotice`)을 계약에 맞춰 두었다. 관심 지역은 기기 저장값을 `region`으로 보낸다(-354).

작업 내용 「결과 3칸(지원 가능·정보 입력 필요·확인 필요). 프로필이 없으면 등록 안내」 → 「건수 두 칸(접수 전·접수 중, A20). 판정과 무관」. 「Home API 한 번 호출로 연결한다」 → 「A20~A22로 연결한다」.

### S15P31A303-351 [BE] 지역 목록·관심 지역 API (홍석호 · 해야 할 일)

맨 앞에 추가:

> **(11/02 -361) 관심 지역은 서버에 저장하지 않고 FE가 기기에 저장하기로 했다.** 이 티켓은 **지역 목록 조회 API만** 남는다. 회원별 관심 지역 테이블·조회·저장 API와 저장값을 홈 필터에 연결하는 일은 하지 않는다. 홈 API(A20·A21)는 FE가 보낸 `region`(A11과 같은 지역 이름)으로 거른다.

완료 기준에서 관심 지역 테이블·조회·저장·조합 거부·저장 후 조회 테스트 항목을 지운다.

### S15P31A303-354 [FE] 홈 관심 지역 필터 연동과 선택 유지 (홍석호 · 해야 할 일)

맨 앞에 추가:

> **(11/02 -361) 관심 지역은 서버 대신 기기에 저장한다.** 「적용」을 누르면 기기에 저장하고 홈 A20·A21을 `region`으로 다시 부른다. 지역 목록은 -351 API에서 받는다.

완료 기준 「홈 진입 시 저장된 관심 지역을 불러와」 → 「기기에 저장된 관심 지역을 불러와」, 「관심 지역 저장 API를 호출하고, 성공 후」 → 「기기에 저장하고」, 「실패하면 이전 선택을 유지하고 알린다」 삭제.

### S15P31A303-195 [FE] NTC-03 Home 화면 (김예원 · 완료) — 댓글

> (11/02 -361) 홈 API 계약을 정하며 3칸이 「접수 전·접수 중」 두 칸으로 바뀌었다(공급계획 칸 제거, 판정 결과로 세지 않음). 그래서 완료 기준의 「3칸 숫자」·「판정 상태 변형 3종」·「'지원 가능'을 눌러 01로」는 이제 해당하지 않는다. 판정 상태는 내 공고 카드의 예상 순위에만 반영한다. 계약: `docs/api/notice-analysis-api.md` A20~A22.
