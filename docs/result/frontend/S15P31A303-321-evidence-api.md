# S15P31A303-321 — [FE][EVD] 근거·원문 조회 API 연동

## 1. 머리말

- 티켓: [S15P31A303-321](https://ssafy.atlassian.net/browse/S15P31A303-321)
- 브랜치: `feat/S15P31A303-321-evidence-api`
- 계획서: [S15P31A303-321 계획](../../plan/frontend/S15P31A303-321-evidence-api.md)
- 한 줄 요약: 공고 상세의 「공고문에서 보기」가 근거 시트를 열고, 시트와 원문 뷰어가 명세 A7·A8(근거)·A9(파일 접근)를 부르도록 연결했다. mock 모드에서 근거 모양·상태를 모두 볼 수 있고, 실 API로는 A8·A9를 확인했다. A7은 BE 임시 프로필 때문에 판정 결과가 없어 사용자·프로필 기능 뒤에 확인한다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/evidence/api.ts` (새 파일) | `listEvidences`(A7 `/me/assessments/{assessmentId}/evidences`, 신청 구분·선정 방식은 A8 `/notices/{noticeId}/evidences`), `getFileAccess`(A9 `/files/{fileId}/access`) |
| `frontend/src/features/evidence/hooks/useEvidences.ts`·`useFileAccess.ts` (새 파일) | 근거·파일 접근 정보 조회 훅(데이터·오류·다시 부르기) |
| `frontend/src/features/evidence/routeParams.ts` (새 파일) | 근거 대상 ↔ 원문 뷰어 주소 쿼리 변환 |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`·`components/housing/HouseTypeCard.tsx` | 임대조건 행에 근거가 있으면(`evidenceCount > 0`) 「공고문에서 보기」 → A8 `RENT_CONDITION` 근거 시트 → 원문 뷰어 |
| `frontend/src/features/evidence/types.ts` | `EvidenceTarget`(누른 자리)·`EvidenceSubject`(조회 값 + 시트 머리)(A9 응답은 공고 정보 탭과 같은 `FileAccessResponse`를 씀). 명세 밖 칸은 `focusText`·`summary`·`referenceLocation` 선택 칸 |
| `frontend/src/features/evidence/mocks.ts` | A7·A8·A9 mock 응답으로 다시 짰다. 공고 상세 목 데이터의 조건·가점 항목·신청 구분 id에 근거 모양을 하나씩 붙임 |
| `frontend/src/features/evidence/components/EvidenceSheet.tsx` | 근거를 직접 불러 로딩·근거 없음·조회 실패를 그림. 뷰어로 열지 않는 파일(엑셀·내려받기·기관 링크)은 A9 주소로 밖에서 엶 |
| `frontend/src/features/evidence/components/SheetRowCard.tsx` | 「파일 내려받기」에 동작 연결 |
| `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx` | 쿼리로 A7·A8과 A9를 부름. 근거 조회 실패·파일 접근 오류(열 수 없는 파일·받기 실패) 화면과 다시 시도·기관 원문 열기 |
| `frontend/src/features/evidence/location.ts` | `getViewerTarget`이 근거의 `focusText`를 읽음. `splitEvidenceQuote`: 인용문을 문장과 마크다운 표 자리로 나눔 |
| `frontend/src/features/evidence/components/EvidenceQuoteText.tsx` (새 파일)·`EvidenceQuoteCard.tsx` | 인용문의 표 자리를 「표로 된 내용이에요. 공고문에서 확인해 주세요.」(회색 작은 글씨)로 그림. 근거 시트 선택지와 뷰어 근거 카드가 같이 씀 |
| `frontend/src/app/documents/[documentId].tsx` | 쿼리를 근거 대상으로 바꿔 화면에 넘김 |
| `frontend/src/components/PdfViewer.tsx`·`PdfViewer.web.tsx` | `source`가 주소(`{ uri }`)도 받음. 앱은 캐시로 내려받아 base64, 웹은 fetch |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 근거 시트 상태·표시, 뷰어로 갈 때 시트 숨김·돌아오면 다시 보임 |
| `frontend/src/features/announcementDetail/components/` (`JourneyArea`·`EligibilityStep`·`ConditionDetails`·`RankStep`·`PointsStep`·`TrackIdentificationBlock`) | `onNoticeOpenPress()` → `onEvidencePress(target)`. 누른 자리의 근거 대상을 넘김 |
| `frontend/src/api/apiError.ts` (새 파일)·`client.ts`·`mocks/index.ts`·`README.md` | `ApiError`를 따로 둠(`client`가 다시 내보냄). mock 응답 함수가 Promise·`ApiError`를 쓸 수 있게 `await`. A7·A8·A9 mock 경로 추가 |
| `frontend/src/hooks/useKeyedRequest.ts` (옮김) | `features/announcementDetail/hooks/`에서 옮김. 공고 상세·공고 목록·근거 훅이 같이 씀(import만 바뀜) |
| 삭제: `frontend/src/app/dev/evidence.tsx`, `frontend/src/features/evidence/screens/EvidenceDevScreen.tsx` | 개발용 근거 화면. 홈의 개발용 링크와 루트 레이아웃의 `dev/evidence` 등록도 지움 |

## 3. 코드

- **계약은 명세 9~12장**: 경로·쿼리(`subjectType`·`subjectId`, `RANK`는 `subjectId` 생략)·응답 모양을 그대로 쓴다. `assessmentId`는 `"{판정 기록 ID}:{trackId}"`라 경로에 넣을 때 인코딩한다.
- **A9는 명세 JSON과 -347 코드를 함께 씀**: 처음에는 명세에 JSON이 없어 FE 가정안(`canOpen` 등)으로 만들었다. 11/03 develop 위로 옮길 때 명세 A9 JSON과 -347의 `FileAccessResponse`·`getFileAccess`(`features/announcementDetail`)가 이미 있어, 가정안을 지우고 그것을 쓴다(`canOpen` → `available`). A9 mock 경로도 하나로 합쳐 공고문 PDF·근거 전용 파일은 근거 mock이, 나머지 첨부는 공고 정보 mock이 답한다.
- **시트 머리는 FE가 만든다**: A7·A8이 제목·결과를 주지 않아서, 화면 컴포넌트가 누른 자리의 조건 이름·결과로 `EvidenceTarget`을 만들고 공고 상세 화면이 `assessmentId`(A7)나 `noticeId`(A8)를 붙인다. 조건·순위·가점 항목은 보는 신청 구분의 `assessmentId`, 공고 확인 필요 신청 구분은 `noticeId`를 쓴다.
- **뷰어는 쿼리만으로 다시 조회**: 시트에서 받은 근거를 메모리로 넘기지 않고, 주소 쿼리로 A7·A8을 다시 부른다. 웹 새로고침·직접 주소에서도 같은 근거·쪽이 열린다. 근거를 받기 전에는 A9를 부르지 않아 엉뚱한 파일이 먼저 열리지 않는다. 근거가 다른 파일에 있으면 그 파일의 A9를 부르고 뷰어를 새로 그린다(`key={fileId}`).
- **A9는 열 때마다**: 서명 URL은 만료가 짧아 저장하지 않는다. 뷰어 진입·다시 시도·내려받기 때마다 새로 받는다. 파일 받기·그리기 실패도 같은 「원문을 불러오지 못했어요」 + 다시 시도로 처리해, URL이 만료돼도 다시 시도로 새 URL을 받는다.
- **`PdfViewer`가 주소를 받음**: 앱은 WebView 출처 제한을 피하려고 지금처럼 앱이 파일을 받아 base64로 넘긴다(`File.downloadFileAsync`, 캐시의 한 파일에 덮어씀). `file:` 주소는 바로 읽는다. 웹은 주소를 fetch한다(S3 CORS 11/01 처리). 주소 객체가 매 렌더 새로 만들어져도 다시 읽지 않게 값(uri)으로 비교한다.
- **mock**: A9 mock은 앱에 넣은 제주 PDF의 에셋 주소를 `url`로 준다. 그래서 mock 모드에서도 「주소 받기 → 파일 받기 → 뷰어」 코드가 실제로 돈다. 근거 모양은 공고 상세 기본 시나리오에서 링크가 보이는 자리에 붙였다(아래 표). 그래서 조건 이름과 근거 내용이 맞지 않는 곳이 있다(모양 확인용, 파일 주석에 적음).

  | 누를 자리 | 근거 모양 |
  | --- | --- |
  | 신청 자격 「공공임대 계약 이력」(확인 필요) | 위치 미확인 + Q&A 참조 문장 |
  | 신청 자격 「한부모가족 지원 대상」(해당 없음) | 근거 없음 |
  | 순위 「거주 지역」 | 근거 2개(3쪽·4쪽, 문구 형광펜) |
  | 가점 「거주 기간」 | 이전 공고 기준 |
  | 가점 「가구 소득」 | 쪽만 아는 근거 + 열 수 없는 파일 |
  | 일반공급 · 청년의 가점 「청약통장 납입 횟수」 | 근거 조회 실패 |
  | 기타 유형(공고 확인 필요) | 공고 근거(A8), 표 상자 + N행 |
  | 개발 시나리오 「소득 초과」의 「소득」(미충족) | 엑셀 행 + 내려받기 |

- **BE(-301) 실제 코드에 맞춤**: 위치 칸(`pageIndex`, 표 `box`·`rowIndex`·`tableIndex`·`boxSource`, 시트 `sheetName`·`rowIndex`)과 `noticeDate`는 null일 수 있다. 쪽을 모르면 위치 미확인, 표 상자가 없으면 쪽만 연다. A8 대상에 `RENT_CONDITION`을 더했다. 근거 대상 오류(`404 SUBJECT_NOT_FOUND`·`400 INVALID_SUBJECT`)는 다시 불러도 같아 근거 없음으로 보이고, 뷰어는 근거 없이 파일만 연다. 없는 파일(`404 FILE_NOT_FOUND`)은 「파일을 찾을 수 없어요」로 보이고 다시 시도를 두지 않는다(공고 정보 탭 첨부 열기도 같음).
- **표 인용은 안내 문구로**: 추출은 표를 마크다운 표(`| 칸 | 칸 |`, `| --- |`)로 조항 원문에 담고 BE는 그대로 `quote`로 준다. 시트에 그대로 찍으면 기호가 보여 읽기 어려워, 표 줄 묶음을 안내 문구 한 줄로 바꾸고 앞뒤 문장은 남긴다. 표 내용은 원문 뷰어 형광펜으로 본다. 머리글 칸을 나열하는 방법도 봤지만 오히려 헷갈려 쓰지 않았다(사용자 결정).
- **개발용 근거 화면 삭제**: 공고 상세에서 모든 모양을 열 수 있게 돼 -194의 임시 진입점을 지웠다(계획서 열린 질문 3).
- 공통 오류 컴포넌트(-204)가 없어 오류·다시 시도는 글과 버튼으로 두고 TODO(-204·342)를 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과(경고·오류 없음) |
| `npm run format:check` (`frontend/`) | 통과 |
| 웹 미리보기(mock 모드) · 신청 자격 「공공임대 계약 이력」 → 「공고문에서 보기」 | 근거 시트(제목·확인 필요 배지·위치 미확인 안내) → 「공고 원문 보기」 → A9 mock 주소의 제주 PDF 3쪽, 참조 문장 형광펜 |
| 같은 뷰어 주소에서 새로고침 | 같은 근거·쪽이 다시 열림 |
| 순위 「거주 지역」 시트 | 「근거 2개」, 안내 문구, A·B 선택지 |
| 뷰어 주소(`R-rank1-residence`)에서 「다음 근거」 | 근거 1/2(3쪽) → 2/2(4쪽)로 바뀜 |
| 「한부모가족 지원 대상」 시트 | 「공고문에서 이 기준의 근거를 찾지 못했어요」 + 공고 원문 보기. 처음에는 위치 미확인 안내가 함께 떠서 고쳤다(근거가 있을 때만 표시) |
| 기타 유형으로 바꾼 뒤 「공고문에서 보기」 | A8 근거 시트(기타 유형·확인 필요, 표 근거) |
| 「소득 초과」 시나리오의 「소득」 시트 | 엑셀 행 카드 + 「파일 내려받기」 |
| 뷰어 주소(가점 「가구 소득」, 받지 못한 파일 `available: false`) | 「앱에서 열 수 없는 파일이에요」 + 기관 원문 열기 |
| 뷰어 주소(청약통장 항목) | 「근거를 불러오지 못했어요」 + 다시 시도 |
| 표 인용(mock 모드, A8 기타 유형 뷰어 근거 카드) | 「3순위 소득·자산 기준」 아래 회색 작은 글씨로 「표로 된 내용이에요. 공고문에서 확인해 주세요.」 |
| BE 맞춤(mock 모드) · 주택 상세 다산 36A 「공고문에서 보기」 | A8 `RENT_CONDITION` 시트: 「임대 조건 · 36A」, 쪽 없는 근거라 위치 미확인 안내, 표 안내 문구. 「공고 원문 보기」 → 뷰어 1쪽, 근거 패널 「위치 미확인」 |
| BE 맞춤(mock 모드) · `/documents/DOC-mock-missing` | 「파일을 찾을 수 없어요」, 다시 시도 없음 |
| `npm test` (`frontend/`, -384 단위 테스트) | 통과(50개) |
| 실 API(개발 서버, 청년 전세임대 `N-YJ26`) · A8·A9 | 사용자가 앱에서 확인: A8 근거 시트와 A9로 연 공고문 PDF가 그려짐. 확인용 임시 화면(커밋하지 않음)으로 열었다 |
| 실 API · A1 | `200 NOT_EVALUATED`(신청 구분 없음). BE가 프로필을 `dev/profiles/<kakao_subject>.json`(지금 `minsu`만)에서 읽어 카카오 로그인 계정은 판정이 없다 |
| 11/03 rebase 뒤 다시 확인(mock 모드): 「거주 지역」 시트 → 원문 보기, 「가구 소득」 뷰어 주소, 첨부로 연 공고문(`/documents/DOC-b40127b8ea0f0d07`) | 합친 A9 mock으로 제주 PDF 3쪽 형광펜, 열 수 없는 파일 화면, 근거 없이 연 공고문 1쪽이 각각 나옴 |

- 생략·실행 불가 항목과 이유:
  - 실 API A7 확인: A1이 `NOT_EVALUATED`라 `assessmentId`가 없다(BE 임시 프로필). 사용자·프로필 기능이 생긴 뒤 확인한다.
  - 앱(Expo Go) 확인: 이번에는 웹 미리보기만 확인했다. 앱의 `File.downloadFileAsync` 경로(서명 URL)는 실 URL이 있어야 의미가 있고, mock은 `file:` 경로를 탄다.
  - 「파일 내려받기」·「기관 원문 열기」 누름: 외부 사이트(LH)를 열게 돼 누르지 않았다.
  - 다시 시도 버튼 누름은 확인하지 않았다(mock의 실패 대상은 항상 실패한다).
- 확인 중 본 콘솔 오류: `<button> cannot contain a nested <button>`(웹). 가점 「청약통장 납입 횟수」 줄(`ConditionRow` 안의 `InputButton`)에서 나며 이번 변경과 관계없는 기존 구조다.
- 최신 기준 브랜치 반영 여부: 11/03 `origin/develop`(`918b8d2`, -384·-275·-387 반영) 위로 rebase했다. -275로 A7 `POINTS_ITEM`의 `subjectId`가 A4 `itemId`(항목 코드)가 됐는데 FE는 원래 `itemId`를 보내 바꿀 것이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 실 API로 A8 근거와 A9 파일은 확인했지만, A7(내 판정 근거)의 「실제 근거 데이터」는 판정 결과가 없어 확인하지 못했다.
- 남은 작업·위험:
  - BE 맞춤 4가지(null 칸·`RENT_CONDITION`·`FILE_NOT_FOUND`·`INVALID_SUBJECT`)는 mock으로만 확인했다. 실 데이터에 해당 근거가 나오면 다시 본다.
  - 명세 밖 칸(`focusText`·`summary`·`referenceLocation`)은 실데이터에 없다. 실데이터에서는 조항 상자만 칠하고, 복수 근거 안내가 없고, 위치 미확인 근거는 첫 쪽부터 연다. BE에 추가 요청할지 실 API 확인 때 정한다.
  - 충족한 공통 조건(「충족한 조건 n개」로 접힌 목록)에는 「공고문에서 보기」가 없다. 화면 설계대로 두었다.
  - 선정 방식(`SELECTION_METHOD`)·계약 전 조건(`POST_APPLY_CONDITION`) 근거는 API 함수만 받을 수 있고 화면 진입점이 없다.
  - 앱에서 서명 URL을 캐시의 한 파일(`pdf-viewer.pdf`)에 덮어쓴다. 뷰어가 동시에 둘 열리는 경우는 지금 없다.
- 전달 상태: 원격 브랜치에 push, MR !137. 확인용 임시 화면(`app/dev/evidence-check.tsx`, 홈 링크, `_layout` 등록)은 커밋하지 않았다. 티켓은 A7 실 API 확인 전까지 진행 중으로 둔다(계획서 열린 질문 5).
