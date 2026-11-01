# S15P31A303-199 — [FE][ELG] ELG-01 신청 경로 선택 화면 (02-3)

## 1. 머리말

- 티켓: [S15P31A303-199](https://ssafy.atlassian.net/browse/S15P31A303-199)
- 브랜치: `feat/S15P31A303-199-track-select` (-197 브랜치 fc6ef36 위에서 분리)
- 계획서: [S15P31A303-199 계획](../../plan/frontend/S15P31A303-199-track-select.md)
- 한 줄 요약: 공고 상세 「내 분석」의 신청 유형 선택을 목 데이터로 구현했다. 신청 유형 카드, 처음 1회 팝업, 변경 시트, 다시 고르기 시트, 해당 아님 경고, 스크롤 고정 바, 변경 토스트가 동작하고, 유형 상태(공고 확인 필요·정보 부족·해당 아님)에 따라 선정 과정 1단계 자리 내용이 바뀐다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | `tracks[]` 전체 칸(allocation·trackResult·blockingConditions·nextAction), 비교 재료(`Comparison`), A6 요청·응답, 시트 모드 |
| `frontend/src/features/announcementDetail/labels.ts` | 시트 행 요약, 자동 전환 문장, 걸린 조건 이름, 공고 기준·내 정보 문구(비교 방식·단위·코드 값 표기) |
| `frontend/src/features/announcementDetail/mocks.ts` | 경로별 trackResult(자동 전환, 대학생 학업 상태 걸린 조건, 공고 확인·입력 nextAction), 시나리오 '내 유형 지정됨'·'내 유형 없어짐', 없어진 유형 이름 |
| `frontend/src/features/announcementDetail/api.ts` | `updateMyTrack`(A6 목), 저장한 내 유형을 A1 응답에 반영, `getRemovedMyTrackName`(임시) |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts` | 내 유형, 시트 모드(처음·변경·다시 고르기), 해당 아님 확인, 토스트 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 카드·시트·고정 바·확인 창·토스트 연결, 탭 고정과 스크롤 위치로 고정 바 표시 |
| `frontend/src/features/announcementDetail/components/` | 새 파일 6개: `TrackCard`, `TrackSelectSheet`, `StickyTrackBar`, `NoMatchConfirmDialog`, `Toast`, `TrackIdentificationBlock`. `TrackAreaPlaceholder` 삭제. `JourneyAreaPlaceholder`에 1단계 대체 내용 자리 추가 |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 토스트 바탕색, 비교 줄 라벨 너비 |

4.3 와이어프레임(완료 기준 1): Figma `06 최종 Wireframes` › 섹션 `721:755`의 `760:1116`, `739:869`, `790:1182`, `752:1215`, `752:1522`, `795:2065`, `795:1224`, `795:1646`, `760:1597`.

## 3. 코드

- **시트 하나에 세 모드**: 처음 1회 팝업·유형 바꾸기·다시 고르기는 목록과 라디오가 같고 제목·설명·버튼·처음 선택만 다르다. 그래서 `TrackSelectSheet`의 `mode`로 나눴다. 바꾸기는 지금 유형 그대로면, 다시 고르기는 아무것도 안 골랐으면 버튼이 비활성이다. 시트는 모드가 바뀔 때 `key`로 새로 그려 고르던 값을 버린다.
- **카드 라벨 삭제**: 화면 확인 후 사용자 요청으로 카드의 "현재 분석 중인 유형 · 내가 고른 유형/내 조건으로 골라둠" 줄을 지웠다. 앱이 고른 유형은 시트의 '추천'으로만 보여 준다(Jira "내 조건으로 골라둠 표시"를 이것으로 충족).
- **처음 1회 팝업 조건**: 판정 READY, 신청 가능 유형 2개 이상, `defaultTrack.source`가 MY_TRACK이 아님. ✕로 닫으면 저장하지 않아 다음에 다시 뜬다. 고르면 A6(목)로 저장하고, 목 `getAnalysis`가 서버처럼 `defaultTrack`을 MY_TRACK으로 돌려준다.
- **해당 아님도 고를 수 있음**: 명세 4.3대로 시트에서 막지 않고, 적용 전에 `NoMatchConfirmDialog`로 한 번 묻는다. 확인 창 문구는 걸린 조건 이름을 넣어 만든다.
- **비교 요약**: 시트 행마다 결과 한 줄(신청 가능 · 예상 n순위 / 공고 확인이 필요해요 / 정보를 입력하면 알 수 있어요 / ○○ 미충족 · 신청 불가). 점수는 넣지 않았다.
- **유형 상태별 1단계 내용**: `TrackIdentificationBlock`이 `idStatus`로 나눈다. 공고 확인 필요는 명세의 FE 고정 문구 + '공고문에서 보기 ›'(원문 뷰어), 정보 부족은 '입력하기'(4.4 연결 지점), 해당 아님은 `blockingConditions`의 공고 기준·내 정보다. MATCH면 아무것도 그리지 않아 -200이 채울 자리를 그대로 둔다.
- **걸린 조건 문구**: 명세 3장 비교 재료를 FE가 문장으로 바꾼다. `in`은 "A 또는 B", `<=`는 "이하", `KRW/month`는 "월 n만 원". 칸·코드 값 표기는 아직 U1(필드 사전) 확정 전이라 아는 것만 표에 두고, 모르는 칸은 원문 대상(`subjectLabel`)을 쓴다.
- **자동 전환 안내**: `autoTransferTrackId`가 가리키는 경로 이름으로 카드에 "떨어지면 ○○으로 함께 신청돼요"를 붙인다(Figma에 없어 계획서 추천안).
- **고정 바**: 탭을 `stickyHeaderIndices`로 고정하고, 신청 유형 카드 아래 끝이 탭 뒤로 지나가면 탭 아래에 `StickyTrackBar`를 붙인다. 스크롤마다 상태를 바꾸지 않고 보일지 말지가 바뀔 때만 바꾼다.
- **다시 고르기**: 정정으로 없어진 내 유형 이름이 A1에 없어서 `getRemovedMyTrackName`을 임시로 두었다. 백엔드가 칸을 정하면 이 함수를 지운다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npx eslint src/features/announcementDetail src/theme` | 성공 |
| `npm run lint` | 실패 1건, 이번 변경과 무관(기존 `PdfViewer.tsx` `react-native-webview` import/no-unresolved) |
| `npm run format:check` | 성공 |
| 웹 375×812 · 처음 방문 | 처음 팝업이 뜨고 '우선공급 · 청년'에 추천 표시. ✕로 닫으면 카드에 기본 유형과 자동 전환 문장 표시 |
| 처음 팝업에서 '우선공급 · 대학생' 고르고 확인 | 해당 아님 확인 창이 먼저 뜸("학업 상태 조건을 충족하지 않아요"). 확인하면 1단계에 "이 유형으로는 신청할 수 없어요 / 공고 기준 대학 재학 또는 대학 휴학 / 내 정보 직장인", 카드가 그 유형으로 바뀜 |
| 카드 [변경] → 시트 | 지금 유형이면 [이 유형으로 변경하기] 비활성(`aria-disabled`), '일반공급 · 청년' 고르면 활성, 바꾸면 "신청 유형을 변경했어요" 토스트와 카드·선정 과정 값 변경 |
| '내 유형 없어짐' 시나리오 | "신청 유형을 다시 골라 주세요 / '우선공급 · 청년' 유형이 없어졌어요", 고르기 전 버튼 비활성. '기타 유형'을 고르면 1단계에 공고 확인 고정 문구와 '공고문에서 보기' |
| '내 유형 지정됨' 시나리오 | 팝업이 뜨지 않음 |
| '우선공급 · 신혼부부'로 변경 | 1단계에 "이 유형에 해당하는지 아직 몰라요"와 [입력하기] |
| iOS 시뮬레이터(iPhone 17) Expo Go | 처음 팝업 표시·선택, 탭 고정 확인. 지금은 화면이 짧아 고정 바까지 스크롤되지 않아, 하단 여백을 잠시 늘려 고정 바("우선공급 · 청년 예상 1순위 [변경]")가 탭 아래 붙는 것을 확인하고 되돌림 |
| 브라우저 네트워크에서 `api` 검색 | 요청 없음 |

- 생략·실행 불가 항목과 이유: Android 에뮬레이터 확인은 하지 않았다.
- 최신 기준 브랜치 반영 여부: -197 브랜치(e9338bd 위로 rebase된 fc6ef36) 위에서 작업했다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 이번 범위 밖(Jira와 같음): A6 실제 호출·저장·재조회(-179), 4.4 추가 질문 화면(`입력하기`는 연결 지점만), 4.8 근거 화면(`공고문에서 보기`는 원문 뷰어 이동만), 07-3 신청 기록 기본값(APP), 4.5·4.6 실제 화면(-200·-202).
- 남은 작업·위험:
  - 백엔드 질문: 정정으로 없어진 내 경로를 알려 주는 칸, `UPDATING`의 처음 분석·정정 구분, NEED_USER_INFO 경로의 빠진 칸(엔진 D22 `missing_fields`)을 A1에 줄지. 지금 정보 부족 블록은 빠진 칸 이름 없이 "유형 확인에 필요한 정보"로 쓴다.
  - 칸·코드 값 표기(`FIELD_LABELS`·`VALUE_LABELS`)는 U1 필드 사전이 정해지면 맞춘다.
  - 내 유형 저장은 메모리 목이라 앱을 다시 켜면 비워진다.
  - 해당 아님 경고·자동 전환 안내는 Figma에 없이 계획서 추천안으로 만들었다.
  - -197이 아직 머지되지 않아 이 브랜치는 -197 위에 쌓여 있다. -197 머지 후 develop으로 rebase한다.
- 전달 상태: 커밋·push·MR 전.
