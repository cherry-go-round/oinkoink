# S15P31A303-321 — [FE][EVD] 근거·원문 조회 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-321](https://ssafy.atlassian.net/browse/S15P31A303-321)
- 브랜치: `feat/S15P31A303-321-evidence-api` (-193을 마친 뒤 최신 `develop`에서 분리)
- 완료 기준(Jira):
  - [ ] 판정 결과에서 실제 근거 데이터를 조회해 시트에 표시한다
  - [ ] 복수 근거 전환이 서버 데이터 기준으로 동작한다
  - [ ] 원문 보기에서 실제 파일·페이지·강조 위치로 이동한다
  - [ ] 근거 없음·위치 없음·접근 오류 상태가 화면에서 처리된다
- 크기: 큼. 공고 상세 여러 컴포넌트, 근거 기능 전체, 공용 `PdfViewer`가 바뀐다.
- 이번 범위: **BE 구현 전 연결 준비.** 명세(`docs/api/notice-analysis-api.md`) 9~12장의 A7·A8·A9 계약대로 호출 구조·mock·화면 상태를 모두 만든다. mock 모드에서 위 완료 기준을 확인하고, 실 API 확인은 BE 구현 뒤에 한다.

## 왜 필요한가

근거 시트·원문 뷰어(-194)는 예시 데이터로만 동작하고, 공고 상세에서는 열리지도 않는다. 지금 「공고문에서 보기」는 어느 조건에서 눌러도 근거 없이 공고문 1쪽을 연다(`handleNoticeOpenPress`). 근거 시트는 개발용 화면(`dev/evidence`)에서만 뜬다. 원문 뷰어는 앱에 넣은 제주 PDF만 열 수 있다(`PdfViewer`의 `source: number`).

A7·A8·A9는 BE 구현 전이지만 경로·요청·응답 모양(A9 제외)은 명세에 있다. -325와 같이 계약대로 호출 구조를 먼저 만들어 두면, BE가 나왔을 때 실 API 모드로 확인하고 고치기만 하면 된다.

## 결정

1. **계약 기준은 명세 9~12장이다.** A7 `GET /me/assessments/{assessmentId}/evidences?subjectType&subjectId`, A8 `GET /notices/{noticeId}/evidences?subjectType&subjectId`, A9 `GET /files/{fileId}/access`. A7·A8 응답은 11장 모양 그대로다(`features/evidence/types.ts`의 `EvidenceList`가 이미 같다).
2. **A9 응답은 명세 A9 JSON을 따른다.** 처음에는 명세에 JSON이 없어 FE 가정안(`canOpen` 등)으로 만들었다. 11/03 develop 반영 때 명세 A9에 응답 JSON(`fileId`·`openAction`·`available`·`url`·`expiresAt`·`unavailableReason`·`sourceUrl`)이 생겼고, -347이 같은 모양의 `FileAccessResponse`·`getFileAccess`(`features/announcementDetail`)와 A9 mock을 먼저 넣었다. 근거 화면도 이 타입·함수를 그대로 쓰고 가정안은 지웠다.

3. **mock 처리는 -325 방식을 따른다.** 호출은 모두 `requestApi`를 거치고, mock 모드면 `src/api/mocks`의 경로 표가 응답한다. A7·A8은 -194 예시 근거(`features/evidence/mocks.ts`)를 공고 상세 목 데이터의 조건·가점 항목·신청 구분 id에 하나씩 붙여 돌려주고, 없는 대상은 기본 근거 1개를 준다. 실패는 mock 응답 함수가 `ApiError`를 던져 흉내 낸다. A9 mock은 앱에 넣은 제주 PDF의 에셋 주소(`Asset.fromModule(...).uri`)를 `url`로 돌려준다. 그러면 mock 모드에서도 「주소를 받아 내려받고 뷰어에 넘기는」 실제 코드 경로가 돈다.
4. **근거 시트 머리(제목·결과)는 FE가 만든다.** A7·A8은 근거 목록만 준다. 시트 제목·결과 배지는 누른 자리의 A3·A4 데이터(조건 이름·`result`)로 만들어 넘긴다. 그래서 `EvidenceSubject`는 조회 값(`subjectType`·`subjectId`·`assessmentId`·`noticeId`)과 머리(`title`·`result`)만 갖고, 근거는 `EvidenceList`(A7·A8 응답)로 따로 받는다. 화면 컴포넌트는 조회 값 없이 `EvidenceTarget`(누른 자리)을 넘기고, 공고 상세 화면이 `assessmentId`·`noticeId`를 붙인다. 명세에 없는 문구 형광펜(`EvidenceItem.focusText`)·복수 근거 안내(`EvidenceList.summary`)·Q&A 참조 문장(`referenceLocation`)은 선택 칸으로 남기고, 실데이터에서는 없음으로 처리한다(조항 상자만 칠함·안내 숨김·첫 쪽). 계속 쓸지는 열린 질문 2.
5. **원문 뷰어는 주소 쿼리만으로 다시 조회한다.** 시트에서 원문 보기를 누르면 `documentId`(=`fileId`)와 조회 키(`assessmentId` 또는 `noticeId`, `subjectType`, `subjectId`, `evidenceId`), 머리(`title`, `result`)를 쿼리로 넘긴다. 뷰어는 그 값으로 A7·A8을 다시 부르고 A9로 파일을 받는다. 메모리로 넘기지 않아 웹 새로고침·직접 주소에서도 같게 동작한다. 근거 없이 첨부만 열 때는 `documentId`만 넘기고 A9만 부른다.
6. **A9는 열 때마다 부른다.** 서명 URL은 만료가 짧으므로 저장해 두지 않는다. 뷰어 진입·다시 시도·엑셀 내려받기 때마다 새로 받는다.
7. **`PdfViewer`가 주소를 받는다.** `source: number | { uri: string }`. 앱은 주소의 파일을 `expo-file-system`으로 캐시에 받아 지금처럼 base64로 넘긴다(WebView 출처 제한 회피, -194 결정 유지). 웹은 주소를 `fetch`해 `ArrayBuffer`로 넘긴다(S3 CORS는 11/01 처리됨). 에셋(`number`) 경로는 그대로 둔다.
8. **열기 방식(`openAction`)별 처리** (명세 13장 `openAction`):
   - `PDF_VIEWER` → 원문 뷰어.
   - `DOWNLOAD`(엑셀 행 근거 등) → A9 `url`을 `Linking.openURL`로 연다(웹은 새 탭).
   - `EXTERNAL_LINK` → 근거에는 `sourceUrl`이 없어서 A9의 `sourceUrl`을 연다. 근거는 받은 파일에서 나오므로 실제로는 거의 없다.
9. **화면 상태(EVD, COM-04)**:

   | 상태 | 판단 | 화면 |
   | --- | --- | --- |
   | 불러오는 중 | A7·A8 응답 전 | 시트 안 로딩 |
   | 근거 없음 | `items`가 빈 배열, 또는 `404 SUBJECT_NOT_FOUND` | 시트에 「공고문에서 이 기준의 근거를 찾지 못했어요」 + 공고 원문 보기 |
   | 위치 없음 | `location: null` | 기존 위치 미확인 모양(-194) 그대로 |
   | 근거 조회 실패 | 그 밖의 오류(네트워크·5xx 등) | 시트에 다시 시도 |
   | 파일 접근 오류 | A9 실패, `available: false`, 파일 받기 실패 | 뷰어에 「앱에서 열 수 없는 파일이에요」 + 기관 원문 열기(`sourceUrl`) + 다시 시도 |
   | 이전 공고 | `isPreviousNotice: true` | 기존 이전 공고 띠(-194) 그대로 |

   문구는 -194·Figma 표기를 우선하고, Figma에 없는 상태만 위 문구로 둔다. 공통 오류 컴포넌트(-204·-342)가 생기면 바꾼다.

   BE(-301) 실제 코드와 맞춘다(11/03 추가): 위치·공고일 칸의 null, A8 `RENT_CONDITION`(주택 상세 임대조건 행의 「공고문에서 보기」, `evidenceCount > 0`일 때), `SUBJECT_NOT_FOUND`·`INVALID_SUBJECT`는 근거 없음, `FILE_NOT_FOUND`는 「파일을 찾을 수 없어요」(다시 시도 없음).

   인용문(`quote`)의 마크다운 표 줄(`| 칸 | 칸 |`)은 시트에서 읽기 어려워 「표로 된 내용이에요. 공고문에서 확인해 주세요.」(회색 작은 글씨)로 바꾸고 앞뒤 문장은 남긴다(11/03 실 데이터 확인 뒤 추가).

## 할 일 — 파일 단위

### 근거 API·타입

- `frontend/src/features/evidence/types.ts`: `EvidenceSubject`에서 근거 목록·명세 밖 칸을 빼고 조회 값과 시트 머리만 남긴다(결정 4). 명세 밖 칸은 `EvidenceItem.focusText`·`EvidenceList.summary`·`referenceLocation` 선택 칸으로 옮긴다. A9 `FileAccess`(가정안) 타입을 더한다. 「v0.3 Notion」 표기 주석을 저장소 명세 기준으로 고친다.
- `frontend/src/features/evidence/api.ts`(새 파일): `listEvidences(query)` — `subjectType`이 `TRACK`·`SELECTION_METHOD`면 A8, 아니면 A7. `RANK`는 `subjectId`를 보내지 않는다. `getFileAccess(fileId)` — A9. 경로 값은 인코딩한다(`assessmentId`에 `:`가 있음).
- `frontend/src/features/evidence/hooks/useEvidences.ts`·`useFileAccess.ts`(새 파일): 조회 키가 바뀌면 다시 부르고, 실패·다시 시도를 돌려준다. 도메인과 무관한 `useKeyedRequest`를 `src/hooks/`로 옮겨 같이 쓴다(옮길 때 import만 바꿈).
- `frontend/src/features/evidence/routeParams.ts`(새 파일): 근거 대상 ↔ 원문 뷰어 쿼리 변환.

### mock

- `frontend/src/api/mocks/index.ts`·`client.ts`·`apiError.ts`(새 파일): A7·A8·A9 경로를 더한다(결정 3). 근거 없음·조회 실패·파일 접근 오류는 특정 대상·파일이 빈 목록·`ApiError`·`canOpen: false`를 돌려준다. mock 응답 함수가 Promise를 돌려주거나 `ApiError`를 던질 수 있게 `client`가 응답을 `await`하고, `ApiError`를 `apiError.ts`로 옮긴다(`client`는 다시 내보내 기존 import 유지).
- `frontend/src/features/evidence/mocks.ts`: 예시 근거를 A7·A8 응답(`EvidenceList`)과 시트 머리로 나눠 둔다. 상단 「A7·A8·A9를 연결하면 지운다」 TODO는 「실 API 확인 뒤 지운다」로 고친다(mock 모드가 계속 쓰므로).
- `frontend/src/api/README.md`: 오류 응답 mock 항목 사용법 한 줄.

### 근거 시트·원문 뷰어

- `frontend/src/features/evidence/components/EvidenceSheet.tsx`: 받는 값을 조회 키 + 머리로 바꾸고, 안에서 `useEvidences`로 근거를 불러 로딩·근거 없음·조회 실패를 그린다(결정 9). 복수 근거 전환은 받은 `items` 순서 그대로. `DOWNLOAD`·`EXTERNAL_LINK` 근거는 A9를 불러 외부로 연다(결정 8).
- `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx`: 목 데이터 대신 쿼리 값으로 A7·A8(근거로 열 때)과 A9를 부른다. 파일 접근 오류 상태(결정 9)를 그린다. 근거 패널 머리는 쿼리의 `title`·`result`를 쓴다. 상단 TODO를 정리한다.
- `frontend/src/app/documents/[documentId].tsx`: 쿼리에 `noticeId`·`title`·`result`를 더하고 화면에 모두 넘긴다(지금은 `subjectType`·`assessmentId`를 받기만 하고 버린다).
- `frontend/src/components/PdfViewer.tsx`·`PdfViewer.web.tsx`: `source`를 `number | { uri: string }`로 넓힌다(결정 7). 받기 실패는 `onError`로 알린다.

### 공고 상세 연결

- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 근거 시트를 띄우는 상태(`openEvidence(query, header)`)를 두고, 시트에서 원문 보기를 누르면 시트를 숨긴 뒤 뷰어로 간다(-194 `EvidenceDevScreen`의 숨김·복귀 방식). 기존 「공고 원문 보기」(근거 없이 공고문 열기)는 그대로 둔다.
- `JourneyArea.tsx`, `eligibility/EligibilityStep.tsx`·`ConditionDetails.tsx`, `ranking/RankStep.tsx`·`PointsStep.tsx`, `TrackIdentificationBlock.tsx`: 「공고문에서 보기」의 `onNoticeOpenPress: () => void`를 근거 대상을 넘기는 `onEvidencePress`로 바꾼다.

  | 자리 | `subjectType` | `subjectId` | 조회 |
  | --- | --- | --- | --- |
  | 조건 상세(신청 자격·순위 조건) | `CONDITION` | A3 `conditionId` | A7 |
  | 순위(보이는 조건이 없을 때) | `RANK` | 없음 | A7 |
  | 가점 항목 | `POINTS_ITEM` | A4 `itemId` | A7 |
  | 공고 확인 필요 신청 구분(`NEED_NOTICE_CHECK`) | `TRACK` | `trackId` | A8 |

  `AnalysisStatePanel`의 「공고 원문 보기」는 판정이 없는 상태라 근거가 아니라 공고문을 그대로 연다(변경 없음).

### 정리·문서

- `frontend/src/features/evidence/screens/EvidenceDevScreen.tsx`, `src/app/dev/evidence.tsx`, 홈의 개발용 링크: 열린 질문 3의 답에 따라 지우거나, 새 시트 props에 맞춰 고친다.
- 결과 문서: `docs/result/frontend/S15P31A303-321-evidence-api.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`. develop에 이미 있는 오류는 이 작업과 구분해 기록한다.
- mock · 근거 시트 → 공고 상세에서 조건 상세·순위·가점·공고 확인 필요 신청 구분의 「공고문에서 보기」를 누르면 시트가 뜨고, 조건 이름·결과 배지가 누른 자리와 같다. 복수 근거 예시에서 근거를 바꾸면 내용이 바뀐다. mock 모드는 네트워크 요청이 없으므로, 자리마다 부르는 경로·쿼리(A7/A8 구분, `subjectType`·`subjectId`)는 `api.ts`와 위 표를 코드로 대조한다.
- mock · 원문 뷰어 → 원문 보기를 누르면 A9 mock 주소의 제주 PDF가 열리고, 근거 쪽·형광펜·표 상자(N행)가 -194와 같은 자리에 나온다. 앱(Expo Go, SDK 57)과 웹(Browser 패널) 모두 확인한다.
- mock · 상태 → `mock-empty`·`mock-error`·접근 오류 `fileId`로 근거 없음·조회 실패·파일 접근 오류 화면과 다시 시도가 동작한다. 위치 미확인·엑셀 행·이전 공고 예시가 -194와 같게 보인다.
- 직접 주소 → 웹에서 뷰어 주소로 새로고침해도 같은 근거·쪽이 열린다.
- 실 API → BE가 A7·A8·A9를 구현하면 `EXPO_PUBLIC_USE_MOCK=false`로 완료 기준 1~3을 확인하고, 앱에서 S3 서명 URL을 실제로 받아 여는지 본다. **BE 구현 전에는 확인할 수 없으며, 결과 문서에 미충족으로 남긴다.**

## 하지 않을 것

- A10 공고 첨부 목록 연동(공고 정보 탭) → S15P31A303-347. 단, 첨부를 누르면 여는 뷰어는 이번에 A9를 쓰게 되므로 함께 바뀐다
- 선정 방식(`SELECTION_METHOD`)·계약 전 조건(`POST_APPLY_CONDITION`)의 근거 진입 링크 새로 만들기 — 지금 화면에 링크가 없다(열린 질문 4)
- 줄 단위 형광펜, HWP·HWPX 변환 PDF(`originalFile`) 처리
- 공통 오류 컴포넌트·전역 오류 매핑 → S15P31A303-204·-342
- 로그인·토큰 저장 → -193·-322. `requestApi`가 이미 붙이는 `Authorization` 헤더를 그대로 쓴다
- A9 응답이 정해지기 전에 실 BE 응답에 맞춘 임시 변환

## 열린 질문

11/02 사용자가 구현 시작을 승인했다(-193 MR 대기 중, `develop`에서 분리). 아래는 추천안으로 진행하고, 다르게 정해지면 고친다.

1. **A9 응답 모양** → 결정 2의 가정안으로 진행했다가, 명세 A9 JSON이 생겨 그 모양으로 맞췄다(11/03).
2. **명세에 없는 근거 칸**(`focusTexts`·`summary`·`referenceLocation`) → 선택 칸으로 남기고 실데이터에서는 없음으로 처리한다(조항 상자만·안내 없음·첫 쪽). 추가 요청 여부는 실 API 확인 때 다시 본다.
3. **개발용 근거 화면(`dev/evidence`)** → 이번에 지운다. 엑셀 행·위치 미확인·이전 공고·복수 근거는 A7 mock이 공고 상세 목 조건 id에 예시 근거를 돌려줘서 공고 상세에서 열어 본다.
4. **선정 방식·계약 전 조건 근거** → 진입 링크를 새로 만들지 않는다. API 함수는 두 대상도 받게 만든다.
5. **완료 처리 시점** → -325와 같이 호출 구조·mock·상태 처리까지 MR하고, 실 API 확인 전까지 티켓은 진행 중으로 둔다. MR 때 다시 확인한다.
