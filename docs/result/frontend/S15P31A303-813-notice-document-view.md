# S15P31A303-813 — [FE][EVD·DUP] 공고문 확인 화면(원문 뷰어) 다듬기

## 1. 머리말

- 티켓: [S15P31A303-813](https://ssafy.atlassian.net/browse/S15P31A303-813)
- 브랜치: `feat/S15P31A303-813-notice-document-view`
- 계획서: [S15P31A303-813-notice-document-view.md](../../plan/frontend/S15P31A303-813-notice-document-view.md)
- 기준 시안: Figma 05-1 「EVD 공고 상세 · 공고문(근거) 확인 · 확정 (11/15 새 버전)」(`2734:19618`), 지금까지의 화면은 회색 「… (이전 버전 · ~11/14)」(`2739:14323`)
- 한 줄 요약: 「공고문에서 확인하기 ›」가 근거 시트 없이 공고문을 바로 열고, 노란 형광펜 대신 해당 부분 밖을 어둡게 가린다. 「전체 보기」로 원본, 두 번 탭으로 확대한다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `features/evidence/hooks/useEvidenceOpener.tsx` (새 파일) | 근거를 받아 어디를 열지 정하는 `getEvidenceOpenPlan`과 여는 훅 |
| `utils/pdfViewerHtml.ts`, `hooks/usePdfViewerCommands.ts`, `components/PdfViewer(.web).tsx` | 형광펜·색 명령을 없애고 가림(`spotlight`)·두 번 탭 확대 |
| `features/evidence/screens/DocumentViewerScreen.tsx` | 제목 「공고문」, 「전체 보기 ↔ 해당 부분 보기」 토글, 형광펜 색 버튼 삭제, 관련 내용이 없을 때도 아래 시트 |
| `features/evidence/components/EvidencePanel.tsx` | 머리 「1 / 2」, 결과 배지·「위치 미확인」 삭제, 관련 내용 없음 안내 |
| `features/evidence/components/EvidenceSheet.tsx`, `SheetRowCard.tsx` | 근거 시트(엑셀·HWP일 때만) 문구, 결과 배지 삭제, 남색 「다운로드」 |
| `features/evidence/location.ts`, `routeParams.ts`, `mocks.ts` | 출처 줄 「3쪽 · 입주자격」, 「N행」 이름표·결과 배지 함수 삭제, 위치 못 찾은 근거는 가리지 않음, 관련 내용 없음용 주소, 중복신청 mock 좌표 |
| 근거 시트를 띄우던 다섯 곳 | `useNoticeEvidenceSheet`, `HousingDetailScreen`, `DocumentChecklistScreen`, `DocumentDetailScreen`, `useMultipleApplicationEvidenceSheet`를 새 훅으로 |
| 공고 상세 링크 일곱 곳 | 「공고문에서 확인하기」, 공고문 파일이 없으면 링크를 그리지 않음 |
| 지운 파일 | `HighlightColorMenu.tsx`, `useHighlightColor.ts`, `assets/icons/highlighter.svg` |
| `theme/colors.ts`, `theme/spacing.ts` | `documentDim`·`floatingChipShadow` 추가, 형광펜 주황·초록과 형광펜 버튼 크기 삭제 |

## 3. 코드

- **바로 열기** (`getEvidenceOpenPlan`)
  - 근거 목록(A7·A8)에 공고문(PDF)에서 열 수 있는 근거가 있으면 그 위치로 공고문을 연다.
  - 근거가 없거나 받지 못하면 공고 요약(A14)의 공고문 파일을 처음부터 연다. 아래 시트에는 「이 기준에 해당하는 내용을 찾지 못했어요. 공고문에서 확인해 주세요.」만 둔다.
  - 엑셀·HWP처럼 앱에서 못 여는 파일의 근거만 근거 시트를 띄운다. 공고문 파일도 없는 공고는 시트로 돌아간다.
  - 받는 동안 다시 눌러도 두 번 열리지 않게 막았다.
- **가림**
  - 해당 부분 상자 둘레를 위·아래·왼쪽·오른쪽 네 판(`.dim`)으로 덮어, 쪽 바깥 여백·쪽 사이·다른 쪽까지 가린다.
  - 처음에는 큰 그림자(`box-shadow`) 하나로 그렸는데 웹(Chrome)에서 그려지지 않아 네 판으로 바꿨다.
  - 쪽 너비가 바뀔 때(확대·화면 회전)마다 다시 놓는다.
  - 문구(`focusText`)를 찾으면 그 줄만, 못 찾으면 서버가 준 상자 전체가 해당 부분이다.
- **위치를 못 찾은 근거**: 참조 문장만 있으면 그 쪽으로만 옮기고 가리지 않는다. 토글도, 「위치를 찾지 못했어요」 같은 문구도 두지 않는다(11/15 결정).
- **토글**: 해당 부분이 있을 때만 공고문 오른쪽 아래에 흰 알약 버튼을 띄운다. 다른 관련 내용으로 넘기면 다시 가린다. 끈 상태를 다음 열 때 기억하지 않는다(계획서 열린 질문 1 추천안).
- **두 번 탭 확대**
  - 브라우저의 두 번 탭 확대는 `touch-action: manipulation`으로 막고, `touchend` 두 번(300ms·30px 안)과 `dblclick`을 직접 받는다.
  - 처음 배율이면 누른 자리를 가운데로 2배(최대 4배), 이미 키웠으면 처음 배율로 돌아간다.
  - 터치 뒤 따라오는 `dblclick`은 500ms 안이면 무시한다.
- **문구**: 계획서 문구표대로 바꿨다. 「근거」를 「관련 내용」으로, 머리는 숫자만, 결과 배지와 「N행」은 없앴다.
- **링크 숨김**
  - 공고 상세에서 `summary.noticeFileId`가 없으면 `onEvidencePress`를 넘기지 않는다. 그러면 조건·직접 확인·유형·순위·가점 링크가 그려지지 않는다(prop을 선택으로 바꿈).
  - 주택 상세·서류 체크·신청 관리는 공고 요약을 따로 받지 않아 링크를 그대로 두고, 공고문이 없으면 근거 시트로 돌아간다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공(문제 없음) |
| `npm run format:check` | 성공 |
| `npx jest --ci` | 성공, 106 스위트 · 1174 테스트 |
| 웹 목(375×812) 중복신청 근거 공고문 | 8쪽 해당 부분만 밝고 나머지 가림, 「전체 보기」 → 원본·「해당 부분 보기」, 머리 「1 / 1」·「다른 공고 신청 안내」·「8쪽 · 유의사항」 |
| 웹 목 두 번 탭(더블클릭 이벤트) | 쪽 너비 111.9% → 223.8% → 111.9% |
| 웹 목 공고 상세 조건 줄 「공고문에서 확인하기」 | 근거 시트 없이 공고문으로 바로 이동 |
| 웹 목 위치 못 찾은 근거(Q&A 참조) | 가림·토글 없이 원본, 머리 「1 / 1」 |

- 생략·실행 불가 항목과 이유
  - 실제 기기(Android·iOS)에서의 가림·두 번 탭·두 손가락 확대는 확인하지 못했다. 사용자가 확인한다(완료 기준).
  - 관련 내용이 없을 때 공고문 첫 쪽을 여는 흐름과 엑셀 근거 시트는 웹 목에 해당 데이터가 없어 단위 테스트(`getEvidenceOpenPlan`)로만 확인했다.
- 작업 위치: `~/Desktop` 저장소가 iCloud로 비워져(dataless) git·node_modules가 깨져서 `~/Developer/S15P31A303`에 새로 클론한 저장소에서 작업했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`02be1c39`)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 실제 기기 확인(사용자 몫).
- 남은 작업·위험
  - 주택 상세·서류 체크·신청 관리의 링크는 공고문 파일이 없어도 보인다. 그때는 근거 시트로 열린다.
  - 가림 진하기(55%)는 기기에서 보고 조정할 수 있다.
  - 공고 상세 하단 「공고 원문 보기」 등 근거와 무관한 「공고 원문」 문구는 범위 밖이다(열린 질문 2).
  - `frontend/package.json`의 `android` 스크립트 변경은 이 작업이 아니라 커밋하지 않는다.
- 전달 상태: 커밋·push·MR 전. 공용 컴포넌트(`PdfViewer`·`LinkLabel`)와 테마 토큰을 바꿔 FE 리드 승인이 필요하다.
