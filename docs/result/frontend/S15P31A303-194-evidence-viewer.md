# S15P31A303-194 — [FE][EVD] 근거 시트·원문 뷰어 6종 구현

## 1. 머리말

- 티켓: [S15P31A303-194](https://ssafy.atlassian.net/browse/S15P31A303-194)
- 브랜치: `feat/S15P31A303-194-evidence-viewer` (`origin/develop` 788b7ea에서 분리, 4b396a6 위로 rebase)
- 계획서: [S15P31A303-194-evidence-viewer.md](../../plan/frontend/S15P31A303-194-evidence-viewer.md)
- 한 줄 요약: 근거 시트(공고 상세 위)와 원문 뷰어(쪽 이어 스크롤 + 형광펜)를 제주 청년매입 공고 예시 데이터로 구현했다. 원문 뷰어는 WebView(앱)·iframe(웹) 안의 pdf.js로 그리고, 형광펜 색 선택·근거 시트 접기·뷰어 안 확대를 넣었다. 실제 API(A7·A8·A9)는 부르지 않는다.

## 2. 구조

| 경로 | 내용 |
| --- | --- |
| `frontend/src/utils/pdfViewerHtml.ts` | 뷰어 HTML(pdf.js), 앱 ↔ 뷰어 메시지 형식, 메시지 읽기·만들기 함수 |
| `frontend/src/components/PdfViewer.tsx` | 원문 뷰어(앱). WebView + 에셋 PDF를 base64로 읽어 넘김 |
| `frontend/src/components/PdfViewer.web.tsx` | 원문 뷰어(웹). 같은 HTML을 iframe으로 띄움 |
| `frontend/src/hooks/usePdfViewerCommands.ts` | 앱·웹 뷰어가 같이 쓰는 open·focus·color 메시지 보내기 |
| `frontend/src/components/TopBar.tsx` | 뒤로 가기 + 제목 + 오른쪽 내용 상단 바(`700:704`) |
| `frontend/src/components/Badge.tsx` | develop(-196)의 Badge에 `success`·`neutral` 색을 더함 |
| `frontend/src/features/evidence/types.ts` | API v0.3 A7·A8 응답 모양의 타입, 근거 대상(EvidenceSubject) |
| `frontend/src/features/evidence/mocks.ts` | 제주 공고 예시 8개, 예시 PDF 목록 |
| `frontend/src/features/evidence/location.ts` | 위치 단계 고르기, 뷰어 대상 쪽·형광펜, 인용 카드 머리, 엑셀 행 나누기, 결과 배지 |
| `frontend/src/features/evidence/hooks/useHighlightColor.ts` | 형광펜 색(앱이 켜져 있는 동안만 기억) |
| `frontend/src/features/evidence/components/EvidenceSheet.tsx` | 공고 상세 위 근거 시트(근거 1개·여러 개·위치 미확인·엑셀 행) |
| `frontend/src/features/evidence/components/EvidencePanel.tsx` | 원문 뷰어 아래 근거 시트, 끌어서 접기·펼치기 |
| `frontend/src/features/evidence/components/EvidenceQuoteCard.tsx` | 원문 인용 카드 |
| `frontend/src/features/evidence/components/SheetRowCard.tsx` | 엑셀 행 근거 카드 + 파일 내려받기(버튼만) |
| `frontend/src/features/evidence/components/HighlightColorMenu.tsx` | 형광펜 색 선택 팝오버(`700:909`) |
| `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx` | 공고 원문 뷰어 화면 |
| `frontend/src/features/evidence/screens/EvidenceDevScreen.tsx` | 개발용 임시 진입 화면 |
| `frontend/src/app/documents/[documentId].tsx` | 원문 뷰어 라우트. 근거로 열 때 `evaluationId`·`subjectType`·`subjectId`·`evidenceId` 쿼리 |
| `frontend/src/app/dev/evidence.tsx` | 개발용 임시 라우트 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | `__DEV__`에서만 보이는 "개발용 · 근거 화면 확인" 링크 |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 형광펜 3색, 팝오버·시트 그림자, 근거 화면 크기 |
| `frontend/assets/mock/jeju-youth-purchase-notice.pdf` | 제주 청년매입 공고문(29쪽, 914KB, 해시 `b40127b8…` = 샘플의 문서 해시) |
| `frontend/assets/icons/*.svg` (7개) | 뒤로·형광펜·색 원 3개·팝오버 체크·근거 선택 체크. Figma 원본 |
| `frontend/package.json`, `package-lock.json`, `app.json` | `react-native-webview` 13.16.1, `expo-asset` ~57.0.20, `expo-file-system` ~57.0.7. `npx expo install`이 `app.json` plugins에 `expo-asset`을 넣었다 |

## 3. 코드

- **원문 뷰어(pdf.js)**: 쪽마다 비율에 맞는 빈 자리를 먼저 깔고 `IntersectionObserver`로 화면 근처(위아래 1.5화면) 쪽만 그린다. 멀어진 쪽은 canvas를 버려 메모리를 아낀다. 다 그린 canvas를 바꿔 끼워 다시 그릴 때 빈 화면이 보이지 않는다.
- **형광펜**: 좌표는 0~1 비율이라 `%`로 놓아 확대해도 따라간다. Figma처럼 불투명도 85% + 곱하기 혼합. 시트가 넘긴 문구를 조항 상자 안에서 찾으면 그 문구만 줄마다 하나의 띠로 칠한다(띄어쓰기 사이 포함). 못 찾으면 조항 상자. 표 전체 상자(행 좌표 없음)면 상자 위에 "N행"을 붙인다.
- **지금 쪽**: 형광펜을 화면 위쪽 1/3에 맞추므로, 같은 높이에 있는 쪽을 지금 쪽으로 본다. 처음엔 화면 가운데로 쟀더니 3쪽 아래쪽 각주로 이동했을 때 "4 / 29"가 나와 고쳤다.
- **확대**: 뷰어 안 두 손가락 확대(viewport 최대 4배). `visualViewport` 배율이 바뀌면 0.2초 뒤 보이는 쪽을 그 배율(최대 3배)로 다시 그린다. 별도 "원문 확대" 화면과 "원문 확대해서 보기" 버튼은 Figma에서 숨김이라 만들지 않았다.
- **PDF 넘기기**: 앱은 `expo-asset`으로 에셋을 받고 `expo-file-system`으로 base64를 읽어 메시지로 넘긴다. WebView가 주소로 직접 읽으면 출처 제한(CORS·file 접근)에 걸릴 수 있어서다. 웹은 같은 출처 에셋을 `fetch`해 ArrayBuffer로 넘긴다.
- **WebView `baseUrl`**: pdf.js 패키지 주소(jsDelivr)로 둬서 pdf.js 작업자(worker)를 같은 출처의 별도 스레드로 돌린다. 이 주소로 요청이 가는 것은 pdf.js 파일을 받을 때뿐이다.
- **근거 시트 접기**: RN `PanResponder`로 손잡이·머리를 위아래로 24px 넘게 끌면 접고 펼친다. 손잡이를 눌러도 바뀐다. 루트 레이아웃에 `GestureHandlerRootView`를 새로 감싸지 않으려고 RN 기본 기능을 썼다.
- **돌아오기**: RN `Modal`은 다음 화면 위에 남으므로 원문 뷰어로 가기 전에 시트를 숨기고, 돌아오면(`useFocusEffect`) 보던 시트를 다시 연다.
- **Q&A 참조 근거**: 시트는 "위치 미확인"(배지 없음), 원문 뷰어는 공고문 3쪽 각주의 "… Q&A Ⅰ-1 참조" 문장을 칠한다. 이를 위해 `EvidenceItem.referenceLocation`을 두었는데 **API 명세서 v0.3에 없는 칸**이다(5절).
- **develop 반영 중 맞춘 것**: -196이 `Badge`(info·error)와 `Button`의 Light 변형을 먼저 넣었다. `Button`은 내 변경을 버리고 develop 것을 쓰고, `Badge`는 develop 것에 근거 판정용 `success`·`neutral`만 더했다. 확인 필요·정보 입력 필요는 `info`(하늘색)다.
- **함수 네이밍**: [함수 네이밍 컨벤션](../../conventions/frontend/function-naming.md)대로 동사 + 대상(`getViewerTarget`, `splitSheetRowText`, `findMockEvidenceSubject`), 이벤트는 `handle`·`on`을 썼다.

## 4. 검증 결과

아래 표 중 웹·폰 확인은 rebase 전 상태에서 했다. 명령 검사는 rebase 뒤 다시 돌렸다(마지막 행).

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci`, `npx expo install react-native-webview expo-asset expo-file-system` | 성공 |
| `npm run typecheck` | 성공(exit 0). 처음엔 `.expo/types`가 10/28 것이라 타입 라우트 오류가 났고, `expo start`로 다시 만든 뒤 통과 |
| `npm run lint` | 성공(exit 0) |
| `npm run format:check` | 성공. 처음 8개 파일이 어긋나 `prettier --write`로 맞춤 |
| `npx expo export --platform android` | 성공. Hermes 번들 2.9MB, 예시 PDF가 에셋에 들어감 |
| `npx expo export --platform web` | 성공. 우리 코드는 웹에서 `react-native-webview`를 불러오지 않음 |
| 웹(`expo start` + Browser 패널 375×812) · 근거 시트 | 근거 여러 개(소득·무주택), 위치 미확인(공고 원문 보기 Light 버튼), 엑셀 행 카드가 Figma와 같은 배치 |
| 웹 · 원문 뷰어 | 29쪽 이어 스크롤, 화면 근처 2쪽만 그림. 3순위 문구 두 줄 형광펜(표 안에서만), 다음 근거 → 4쪽 문구, 표 상자 + "4행", 쪽만 근거(5쪽 이동·형광펜 없음), 이전 공고 기준(09.18) 배너, Q&A 참조 문장(3쪽), 첨부 열기(1쪽) |
| 웹 · 형광펜 색·시트 접기·돌아오기 | 주황으로 바꾸면 형광펜과 버튼 막대가 바뀜, 손잡이로 접힘, 뒤로 가면 보던 시트가 다시 열림 |
| Android 폰 Expo Go(SDK 57용 57.0.9) + `expo start`(같은 와이파이) | 사용자가 확인. 근거 화면 목록 → 근거 시트 → 원문 뷰어가 앱 WebView에서 열리고 형광펜이 보임. 개발용 목록의 마지막 카드("공고 원문 열기")가 아래 시스템 바에 가려 잘림 → 아래 안전 영역을 띄우도록 고침(첨부 열기 뷰어도 같이) |
| rebase 뒤 `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx expo export --platform android`·`--platform web`, `git diff --check` | 모두 성공. Android 번들 2.9MB |

- 생략·실행 불가 항목과 이유:
  - 폰 연결 과정: 처음엔 Windows 방화벽(공용 네트워크의 Node.js 수신 차단)으로 폰이 Metro에 붙지 못했다. 사용자가 네트워크를 "개인"으로 바꾸고 Node.js를 허용해 연결했다. 그다음 플레이스토어 Expo Go가 SDK 58용이라 열리지 않아, expo.dev 안내대로 SDK 57용 Expo Go(57.0.9)를 깔았다. **팀원이 Expo Go로 확인할 때도 SDK 57용을 깔아야 한다.**
  - 폰에서 이어 스크롤·형광펜 색·시트 접기·두 손가락 확대·확대 뒤 다시 그리기를 하나씩 확인했는지는 사용자 보고("잘 보임")로만 받았다. 항목별로 다시 확인할 것.
  - 웹 Browser 패널이 숨겨진 상태라 pdf.js 렌더링·애니메이션이 느리게 보였다. 렌더링 속도는 웹 결과로 판단하지 않았다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `git fetch origin`, `git rebase origin/develop`으로 4b396a6 위에 올렸다. develop에 들어온 -196(공고 목록)과 `Badge.tsx`(둘 다 새로 만듦), `spacing.ts`가 충돌했다. `Badge.tsx`는 develop 것에 `success`·`neutral`만 더한 내 쪽을, `spacing.ts`는 양쪽 토큰을 모두 남겼다. `Button.tsx`의 Light 변형은 develop 것을 쓴다(내 변경은 커밋 전에 버림). -196 화면의 `Badge` 사용(`info`·`error`)은 색이 그대로라 바뀌지 않는다. rebase 뒤 웹·폰 화면은 다시 보지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준(Jira 본문 기준):
  - 다섯 기준 모두 웹에서 확인했고, Android 앱에서도 기본 흐름이 열리는 것을 사용자가 확인했다. 폰에서의 항목별(확대·시트 접기·색 바꾸기) 확인과 아래 여백 수정 뒤 재확인이 남아 있다.
- 남은 작업·위험:
  - **Expo Go 버전**: 플레이스토어 Expo Go는 이제 SDK 58용이라 우리(SDK 57) 프로젝트를 열지 못한다. SDK 58 업그레이드나 development build 전환은 v1(11/5) 이후 별도 티켓으로 정할 일이다.
  - **쪽만 아는 근거**(Figma `525:752` 3단계)는 설계대로 형광펜 없이 그 쪽으로만 이동하고 원문은 시트 카드로 보여 준다.
  - **실데이터 연결 전 선행 조건**: S3 버킷 CORS(GET·HEAD, Range 헤더)는 인프라 담당에게 요청했고 처리됐다는 확인을 받았다(11/01, 사용자 전달. 서명 URL로 직접 열어 보는 확인은 A9가 생긴 뒤에 한다). A9에는 로그인 확인·요청 수 제한·짧은 만료가 필요하다. A9(S15P31A303-180)는 아직 시작 전이다. 연결할 때 `PdfViewer`가 주소를 받도록 넓히고(앱은 파일을 내려받아 넘김), 공통 응답(-53)의 `data`를 꺼내는 API 클라이언트를 둔다.
  - **API 칸 부족**: Q&A처럼 위치를 모르는 근거를 공고문에서 열 때 칠할 참조 문장(`referenceLocation`)이 명세서 v0.3에 없다. BE와 맞춰야 한다.
  - **새 APK 필요**: 세 패키지 모두 네이티브 모듈이라 `runtimeVersion`(fingerprint)이 바뀐다. master에 릴리스되면 preview APK를 새로 빌드해 다시 설치해야 OTA를 받는다.
  - **pdf.js를 jsDelivr에서 받는다**: 인터넷·jsDelivr가 막히면 뷰어가 열리지 않는다("원문을 불러오지 못했어요"). 버전은 4.10.38로 고정.
  - **번들 용량**: 예시 PDF 914KB가 앱·OTA에 들어간다. 실데이터 연결 때 `assets/mock`과 `mocks.ts`를 지운다.
  - **임시 진입점**: 홈의 개발용 링크와 `dev/evidence`는 공고 상세(S15P31A303-197)가 생기면 지운다.
  - 시트 머리의 결과·내 정보 문장은 표시용 문자열을 그대로 받는다. A3 `comparison`으로 문장을 만드는 것은 4.5 범위다.
  - 엑셀 "파일 내려받기"는 버튼만 있다.
  - 로컬 `.claude/launch.json`(웹 확인용 서버 설정)은 커밋하지 않는다.
- 전달 상태: 커밋 4개(chore 1, feat 2, docs 1)를 만들고 rebase했다. 미push·MR 없음. Jira는 '진행 중'.
