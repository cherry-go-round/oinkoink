# S15P31A303-200 — [FE][ELG] ELG-02·03·07 자격 판정 화면

## 1. 머리말

- 티켓: [S15P31A303-200](https://ssafy.atlassian.net/browse/S15P31A303-200)
- 브랜치: `feat/S15P31A303-200-eligibility` (-199 브랜치 9815e06 위에서 분리)
- 계획서: [S15P31A303-200 계획](../../plan/frontend/S15P31A303-200-eligibility.md)
- 한 줄 요약: 선정 과정 1단계 신청 자격과 '계약까지 지켜야 해요'를 A3 목 데이터로 구현했다. 조건 줄은 할 일 먼저·충족은 접고, 줄을 누르면 공고 기준·내 정보·차이·사유·공고문에서 보기가 펼쳐진다. 단계 틀(`JourneyStep`)은 -202가 그대로 쓴다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | A3 응답(`ConditionsResponse`·`EligibilityCondition`·`RankGroup`·`PostApplyCondition`), 조건 결과 5값, 빠진 정보, 세대원 관계 |
| `frontend/src/features/announcementDetail/labels.ts` | 항목 코드 표기, 조건 이름, 공고 기준·내 정보·차이(기준표 이름 포함), 빠진 정보 문장(조사 을·를), 사유 한 줄, 조건 배지, 1단계 결과·설명·점 상태, 더 높은 순위 안내. 신청 불가 경로는 자동 전환 문장을 만들지 않음 |
| `frontend/src/features/announcementDetail/mocks.ts` | 경로별 A3 목 데이터(우선공급 청년·일반공급 청년), 시나리오 '소득 초과'. 일반공급 청년 예상 순위를 3순위로 |
| `frontend/src/features/announcementDetail/api.ts` | `getConditions(evaluationId, scenario)`(A3 목) |
| `frontend/src/features/announcementDetail/hooks/useConditions.ts` | 새 파일. 보는 경로의 A3를 불러오고 경로가 바뀌면 다시 부름 |
| `frontend/src/features/announcementDetail/components/journey/JourneyStep.tsx` | 새 파일. 단계 틀(점·세로선·이름·결과·설명·목록) |
| `frontend/src/features/announcementDetail/components/eligibility/` | 새 파일 4개: `EligibilityStep`, `ConditionRow`, `ConditionDetails`, `PostApplyConditions` |
| `frontend/src/features/announcementDetail/components/InputButton.tsx` | 새 파일. 흰 [입력하기] 버튼. `TrackIdentificationBlock`도 이걸 쓰게 바꿈 |
| `frontend/src/features/announcementDetail/components/JourneyAreaPlaceholder.tsx` | 신청 자격 자리를 `EligibilityStep`으로, MATCH가 아닌 경로는 `JourneyStep` 안에 -199 블록. 계약 조건 섹션 추가. 순위 자리는 -202용 임시 유지 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | `useConditions` 연결, 입력·원문 보기 연결 |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 단계 점 연파랑, [입력하기] 그림자, 단계 점·선·펼치기 아이콘 크기 |
| `frontend/assets/icons/row-expand.svg`, `step-check.svg`, `step-fail.svg` | 줄 펼치기 화살표(회색), 단계 점 ✓·✕ |

4.5 와이어프레임(완료 기준 1): Figma `06 최종 Wireframes` › `721:755`의 `760:1116`, `784:1166`, `760:1597`, `746:1306`, `773:1103`.

## 3. 코드

- **결과는 엔진 값 그대로**: 1단계 결과 줄은 경로 `result`(엔진 판정)로 고르고 FE에서 다시 계산하지 않는다. 점 색만 "할 일이 남았는지"(확인 필요·입력 필요 조건 수)로 정한다.
- **1단계는 공통 조건만**: `scope.kind`가 RANK인 조건은 2단계(-202)에서 보여 주려고 1단계에서 뺀다. 다만 더 높은 순위 안내에는 순위 조건의 `missingFields`를 쓴다.
- **더 높은 순위 안내**: `rankGroups`에서 대표(`isBest`)보다 높은 순위가 NEEDS_INPUT이면 그 순위 조건의 빠진 정보로 "부모 소득을 입력하면 2순위 가능 여부를 알 수 있어요"를 만든다(Jira 예시 문장).
- **조건 줄 순서**: 확인 필요 → 정보 입력 필요 → 미충족 → 해당 없음, 충족은 "충족한 조건 n개"로 접는다. 판정 여정 확정안의 "할 일 먼저, 충족은 접기"를 따랐다.
- **[입력하기] 줄은 펼치지 않음**: -199 결정대로 줄 전체가 입력으로 이어진다. 4.4 화면이 없어 연결 지점(`handleInputPress`)만 둔다.
- **비교 문구 일반화**: -199의 걸린 조건 문구 함수를 비교 재료(`Comparison`) 하나를 받도록 바꿔 A1 걸린 조건과 A3 조건이 같이 쓴다. 기준표 값이면 "도시근로자 월평균소득 100% 이하 (월 348만 원)", 숫자 상한을 넘으면 "기준보다 월 172만 원 많아요".
- **배지**: 공통 `Badge`를 그대로 쓴다. 확인 필요는 `info`(Figma Help와 같은 #EEF2F8·#19244D), 해당 없음은 `neutral`. Figma Neutral 배지도 바탕이 회색 목록과 같은 #F7F8FA라 목록 안에서는 글자만 보인다(디자인과 같음).
- **신청 불가 경로의 자동 전환 문장**: 신청할 수 없는 유형에 "떨어지면 ○○으로 함께 신청돼요"가 붙어 어색해서 뺐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npx eslint src/features/announcementDetail src/theme` | 성공 |
| `npm run lint` | 실패 1건, 이번 변경과 무관(기존 `PdfViewer.tsx`) |
| `npm run format:check` | 성공 |
| iOS 시뮬레이터(iPhone 17) · 우선공급 청년 | 1단계 연파랑 1, "신청할 수 있어요 / 확인할 조건이 1개 있어요", 공공임대 계약 이력 [확인 필요], 한부모가족 지원 대상 [해당 없음](흐림), 충족한 조건 4개 [충족], 아래 '계약까지 지켜야 해요' |
| 웹 375×812 · 줄 펼치기 | 확인 필요 줄 → 도움말 문장·'공고문에서 보기', 충족한 조건 4개 → 조건 4개 원문 |
| 일반공급 청년으로 변경 | "모든 조건을 충족했어요"와 "부모 소득을 입력하면 2순위 가능 여부를 알 수 있어요" |
| '소득 초과' 시나리오에서 우선공급 청년 | 빨강 ✕, "이 유형으로는 신청할 수 없어요", 소득 [미충족] 펼치면 공고 기준 "도시근로자 월평균소득 100% 이하 (월 348만 원)", 내 정보 "월 520만 원", 차이 "기준보다 월 172만 원 많아요". 카드에 자동 전환 문장 없음 |
| 분석 중·미지원·프로필 없음에서 화면 글자 검색 | "신청 불가·미충족·신청할 수 없" 없음 |
| 브라우저 네트워크에서 `api` 검색 | 요청 없음 |

- 생략·실행 불가 항목과 이유: Android 확인은 하지 않았다. iOS 시뮬레이터에서 앱을 다시 띄울 때 `simctl openurl`만으로는 Expo Go가 바로 닫혀 `simctl launch` 후 열었다(앱 코드 문제 아님, Metro 로그에 오류 없음).
- 최신 기준 브랜치 반영 여부: -199 브랜치 위에서 작업했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 판정 상태 5종 목 데이터는 -197에서 만들었다.
- 이번 범위 밖(Jira와 같음): A1·A2·A3 실제 호출(-179), 4.4 추가 질문 화면, 4.8 근거 시트·PDF 위치 이동(원문 뷰어 이동만), 공통 오류 화면(-204), 중복신청 줄(DUP -213), 순위·가점(-202).
- 남은 작업·위험:
  - 백엔드 질문: `reasonCode` 값 목록, `missingFields.field`·`comparison.field` 칸 이름(U1), `checkGuide` 출처.
  - A3 불러오기 실패 처리는 실제 API 연결 때(-179) 넣는다.
  - 이 브랜치는 -197·-199 위에 쌓여 있다. 앞 브랜치가 머지되면 develop으로 rebase한다.
- 전달 상태: 커밋·push·MR 전.
