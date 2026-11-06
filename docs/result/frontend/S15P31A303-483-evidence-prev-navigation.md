# S15P31A303-483 — 원문 뷰어 근거 시트에서 이전 근거로 돌아가기

## 1. 머리말

- 티켓: [S15P31A303-483](https://ssafy.atlassian.net/browse/S15P31A303-483)
- 브랜치: `fix/S15P31A303-483-evidence-prev-navigation`
- 계획서: [S15P31A303-483-evidence-prev-navigation.md](../../plan/frontend/S15P31A303-483-evidence-prev-navigation.md)
- 한 줄 요약: 근거 시트 링크 줄 왼쪽에 「‹ 이전 근거」를 더해, 두 번째 근거부터 앞 근거의 쪽·형광펜(다른 파일이면 그 파일)으로 돌아갈 수 있다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/evidence/components/EvidencePanel.tsx` | `onPreviousPress` prop, `hasPrevious`(`itemIndex > 0`), 링크 줄 왼쪽 「‹ 이전 근거」, `previousLink` 스타일 |
| `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx` | `onPreviousPress`로 앞 근거(`itemIndex - 1`)의 id를 고른다 |

S15P31A303-464에서 만든 근거 카드(`EvidenceQuoteCard`)와 근거 시트(`EvidenceSheet`)는 바꾸지 않았다.

## 3. 코드

- **이전 링크 표시**
  - `itemIndex > 0`일 때만 그린다. 첫 근거와 근거 하나뿐인 경우에는 없다.
  - 오른쪽 링크(다음이 있으면 「다음 근거 ›」, 없으면 「닫기」)는 그대로다. 그래서 마지막 근거에서는 「‹ 이전 근거」와 「닫기」가 함께 보인다.
  - 링크 줄은 지금처럼 `justifyContent: 'flex-end'`로 두고, 이전 링크에만 `marginRight: 'auto'`를 줘 왼쪽 끝으로 민다. 이전 링크가 없을 때 오른쪽 링크 위치가 바뀌지 않는다.
  - 글자 모양은 기존 `link` 스타일(caption12Bold·textAccent)을 같이 쓴다. Figma 파일 접근 권한이 없어 이전 버튼 디자인은 확인하지 못했고, 계획서 추천안대로 기존 「다음 근거 ›」와 맞췄다.
  - 접힌 시트에서는 링크 줄 전체가 없는 기존 동작을 그대로 따른다.
- **이전 이동**
  - 다음 이동과 같이 `selectedEvidenceId`만 바꾼다.
  - 쪽·형광펜은 `item` → `getViewerTarget`으로, 다른 파일은 `fileId` → `PdfViewer key={fileId}`로 다시 그려지는 기존 경로를 그대로 탄다. 그래서 다른 파일용 분기를 따로 두지 않았다.
- 콜백 이름은 [함수 네이밍](../../conventions/frontend/function-naming.md)의 이벤트 콜백 prop 규칙(`on + 이벤트/의도`)과 기존 `onNextPress`에 맞춰 `onPreviousPress`로 했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci` (`frontend/`) | 성공. worktree에 `node_modules`가 없어 설치 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공. All matched files use Prettier code style |
| `npm run typecheck` | 성공 |
| `npm test` | 성공. 32 suites, 454 tests |
| 웹 미리보기(mock, `expo start --web`, 375×812) · `CONDITION:R-rank1-residence` | 1/3(3쪽): 「다음 근거 ›」만 있음. 2/3(4쪽): 「‹ 이전 근거」와 「다음 근거 ›」. 이전을 누르면 3쪽 형광펜으로 돌아옴 |
| 같은 대상 + 임시 다른 파일 근거(3/3, `UNCOLLECTED_DOCUMENT`) | 3/3: 별표 파일(앱에서 열 수 없는 파일 화면)과 「‹ 이전 근거」·「닫기」가 함께 보임. 이전을 누르면 공고문 PDF 4쪽 형광펜으로 돌아오고, 한 번 더 누르면 3쪽·1/3으로 돌아와 이전 링크가 사라짐 |
| `CONDITION:R-homeless`(같은 3쪽 근거 2개) | 2/2에서 「‹ 이전 근거」·「닫기」. 이전을 누르면 같은 쪽에서 형광펜만 위 조항으로 옮겨감 |
| 표에 없는 대상(기본 근거 1개) | 1/1: 「닫기」만 보임 |
| 근거 시트 접기 | 접힌 시트에 링크 줄이 없음 |

- 다른 파일 확인용 근거는 mock에 서로 다른 파일 근거가 함께 있는 대상이 없어 `mocks.ts`에 임시로 덧붙였다가 확인 뒤 되돌렸다. 브랜치 diff에 `mocks.ts`는 없다.
- 미리보기용 `.claude/launch.json`도 확인 뒤 지웠다.
- 생략·실행 불가 항목과 이유: Android 에뮬레이터·실기기 확인은 하지 않았다. 바뀐 것은 RN 공통 `Pressable`·`Text`와 상태 변경뿐이고, 쪽 이동·형광펜은 다음 이동과 같은 경로라 웹 확인으로 갈음했다. 실서버 근거로도 확인하지 않았다(웹은 CORS 때문에 mock만 쓴다).
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `git fetch origin` 뒤 HEAD가 `origin/develop`(`07354f7`)을 포함하는 것을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge(사람이 한다).
- 남은 작업·위험
  - 이번 변경과 별개로, 미리보기에서 PDF에서 열 수 없는 파일로 넘어가도 상단 쪽 표시(`4 / 29`)가 앞 파일 값으로 남는 것을 봤다. `pageCount`·`currentPageIndex`를 파일이 바뀔 때 비우지 않는 기존 동작이라 다음 이동에서도 같다. 이 티켓 범위 밖이라 고치지 않았다.
