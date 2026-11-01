# S15P31A303-202 — [FE][ELG] ELG-04·05·06 순위·가점·선정 방식 화면

## 1. 머리말

- 티켓: [S15P31A303-202](https://ssafy.atlassian.net/browse/S15P31A303-202)
- 브랜치: `feat/S15P31A303-202-rank-points` (-200 브랜치 a69dfdc 위에서 분리)
- 계획서: [S15P31A303-202 계획](../../plan/frontend/S15P31A303-202-rank-points.md)
- 한 줄 요약: 선정 과정 2단계 이후를 A4·A5 목 데이터로 구현했다. 공고의 선정 단계(`stepCodes`) 순서대로 순위(1~n순위 막대)·가점(범위·막대·항목 줄)·추첨·우선공급·신청 순서·기타 단계가 붙고, 공고에 없는 단계는 카드를 만들지 않는다. 판정이 없을 때는 같은 A5로 회색 선정 방식을 보여 준다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | A4(`RankingResponse`·`PointsItem`), A5(`SelectionMethodsResponse`·`SelectionMethodTrack`), 선정 단계 코드 |
| `frontend/src/features/announcementDetail/labels.ts` | 단계 이름, 우선공급·추첨·신청 순서 등 결과 문장, 예비 순번 기간, 순위 결과·설명·막대 상태, 가점 범위·막대·항목 점수 표기, 조사(으로/로) 처리. 1단계의 더 높은 순위 안내를 빼고, 순위 조건에서만 막힌 경우 1단계를 통과로 표시 |
| `frontend/src/features/announcementDetail/mocks.ts` | 경로별 A4·A5, 시나리오 7개(순위 미확정·순위 없음·추첨만·순위 없이 가점·선착순·우선공급·기타 단계·감점) |
| `frontend/src/features/announcementDetail/api.ts` | `getRanking`(A4), `getSelectionMethods`(A5) |
| `frontend/src/features/announcementDetail/hooks/` | 새 파일: `useKeyedRequest`(요청 키별 불러오기 공통), `useRanking`, `useSelectionMethods`. `useConditions`를 공통 훅으로 바꿈 |
| `frontend/src/features/announcementDetail/components/journey/` | 새 파일: `RankLadder`(1~n순위 막대), `ScoreGauge`(가점 막대) |
| `frontend/src/features/announcementDetail/components/ranking/` | 새 파일: `RankStep`, `PointsStep`, `SelectionMethodSteps` |
| `frontend/src/features/announcementDetail/components/JourneyArea.tsx` | `JourneyAreaPlaceholder`에서 이름을 바꾸고 1단계 + `stepCodes` 단계 + 계약 조건을 그림 |
| `frontend/src/features/announcementDetail/components/AnalysisStatePanel.tsx` | 선정 방식 자리를 `SelectionMethodSteps`로 |
| `frontend/src/features/announcementDetail/components/eligibility/EligibilityStep.tsx` | 1단계 문구 함수 인자 정리 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | A4·A5 훅 연결, 가점 [입력하기] 연결, 판정이 없을 때 쓸 선정 방식(기본 경로 → 첫 경로) |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 막대 연파랑, 막대 높이 |

계획서의 `PlainStep.tsx`는 따로 만들지 않고 `JourneyArea` 안에서 `JourneyStep`으로 그렸다(문장 함수만 `labels.ts`에 둠).

4.6 와이어프레임(완료 기준 1): Figma `06 최종 Wireframes` › `721:755`의 `760:1116`, `784:1166`, `760:2012`, `760:1597`, `792:1195`, `773:1103`.

## 3. 코드

- **단계는 공고 순서대로 만든다**: `JourneyArea`가 A5 `stepCodes`를 돌며 단계를 만든다. `ELIGIBILITY`는 1단계와 겹쳐 건너뛴다. 순위는 `rank.state`가 LOTTERY·NO_RANK_STEP이면, 가점은 `points`가 null이면 카드를 만들지 않는다(완료 기준 "추첨제·순위 단계 없음 공고에 순위 카드 없음, 가점제 없는 공고에 가점 카드 없음"). 번호는 실제로 그린 단계 순서로 매긴다.
- **막히면 뒤는 흐리게**: 해당 유형이 아니거나 공통 조건 미충족으로 신청 불가면 2단계 이후는 이름만 회색. 순위 조건에서만 막혀 `rank.state`가 NONE이면 1단계는 "신청 자격은 충족해요"로 통과시키고 순위 단계를 빨강으로 보여 준 뒤 그다음부터 흐리게 한다(열린 질문 2 결정).
- **순위**: RANKED는 "예상 n순위"와 `basisConditions` 원문으로 설명("제주특별자치도에 거주하는 사람으로 1순위예요."). `pendingHigherRanks`가 있으면 "부모 소득을 입력하면 2순위가 될 수도 있어요."와 막대의 "2순위 확인 중" 칸. 막대 칸 수는 A5 `rankLevels` 수. 순위 조건 입력이 남았거나 더 높은 순위를 확인 중이면 연파랑, 아니면 남색 ✓. 목록은 A3 순위 조건 중 내 순위·확인 중인 순위만.
- **가점**: 결과 줄은 엔진 값(`knownTotal`)과 미확정 항목의 `maxPoints` 합으로 범위만 만든다("예상 5~8점"). 총점(`maxTotal`)이 없으면 막대를 그리지 않고 "예상 5점 이상". 감점은 "−1점 감점", 미충족은 "0점". 점수를 FE에서 계산하지 않는다.
- **판정이 없을 때 선정 방식**: 미지원·프로필 없음·비로그인 패널에서 A5로 회색 단계를 그린다. 순위·가점은 사용자 결과 대신 공고 기준 설명("1순위부터 먼저 뽑아요.")만.
- **더 높은 순위 안내 이동**: -200에서 1단계에 붙였던 안내를 2단계 순위로 옮겼다(같은 문장 반복 방지, 열린 질문 3).
- **불러오기 공통 훅**: A3·A4·A5 훅이 "요청 키가 바뀌면 다시 부르고, 지금 키의 결과가 오기 전에는 null"을 똑같이 하므로 `useKeyedRequest`로 묶었다.
- **`pendingHigherRanks` 모양**: 명세에는 빈 배열만 있어 `{ rank, missingFields }`로 두었다. 백엔드 확정 시 맞춘다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npx eslint src/features/announcementDetail src/theme` | 성공 |
| `npm run lint` | 실패 1건, 이번 변경과 무관(기존 `PdfViewer.tsx`) |
| `npm run format:check` | 성공 |
| iOS 시뮬레이터(iPhone 17) · 우선공급 청년 | 2단계 "예상 1순위" 남색 ✓, 3단계 "예상 5~8점 / 최대 9점"·막대(남색+연파랑)·청약통장 [입력하기]·거주 기간 3점·가구 소득 2점, 4단계 "가점까지 같으면 추첨해요 / (6개월 유효)" 회색, 스크롤하면 탭 아래 고정 바 |
| 웹 375×812 · 시나리오별 화면 글자 확인 | 순위 미확정 "순위를 아직 몰라요 / 현재 거주지 전입일을 입력하면 순위를 알 수 있어요", 순위 없음 "해당하는 순위가 없어요"+1단계 "신청 자격은 충족해요", 추첨만 순위·가점 카드 없음 + "자격을 갖춘 신청자 중에서 추첨해요", 순위 없이 가점 순위 카드 없음 + "예상 5점 이상"·"가점이 높은 순서로 뽑아요", 선착순 "신청한 순서대로 뽑아요", 우선공급·기타 단계 "우선공급으로 30%를 먼저 뽑아요"·"기타 단계", 감점 "−1점 감점"·"0점"·"예상 4점", 소득 초과 2단계 이후 흐림, 미지원 회색 선정 방식 |
| 일반공급 청년으로 변경 | "예상 3순위 / 부모 소득을 입력하면 2순위가 될 수도 있어요", 막대 "2순위 확인 중", 가점 "예상 7점", 1단계에 같은 안내 없음 |
| 브라우저 네트워크에서 `api` 검색 | 요청 없음 |

- 생략·실행 불가 항목과 이유: Android 확인은 하지 않았다.
- 최신 기준 브랜치 반영 여부: -200 브랜치 위에서 작업했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 이번 범위 밖(Jira와 같음): A4·A5 실제 호출(-179·-239), FE 순위·가점 계산, 4.4 추가 질문 화면(`입력하기`는 연결 지점만), 4.8 근거 화면(원문 뷰어 이동만), 가점 증빙 서류에서 10 화면 이동(PRE), 신청 기록 버튼(APP). 동점 처리 원문(`tieBreakerSourceText`)은 단계 문장과 내용이 같아 넣지 않았다.
- 남은 작업·위험:
  - 선정 단계 코드 목록이 추출 쪽 임시 목록이다(명세 7장 "검토 중").
  - `pendingHigherRanks` 항목 모양, 가점 항목 `title` 정리(230)는 백엔드·추출 확정 후 맞춘다. 가점 실데이터는 -275 이후.
  - 개발용 시나리오 칩이 17개로 늘었다. API를 연결하면 지운다.
  - 이 브랜치는 -197·-199·-200 위에 쌓여 있다. 앞 브랜치가 머지되면 develop으로 rebase한다.
- 전달 상태: 커밋·push·MR 전.
