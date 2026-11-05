# S15P31A303-347 — [FE][NTC] 공고 상세 공고 정보 탭 API 연동

## 1. 머리말

- 티켓: [S15P31A303-347](https://ssafy.atlassian.net/browse/S15P31A303-347)
- 브랜치: `feat/S15P31A303-347-notice-info-api` (`origin/develop` 5d53d5e에서 분리)
- 계획서: [S15P31A303-347 계획](../../plan/frontend/S15P31A303-347-notice-info-api.md)
- 한 줄 요약
  - 공고 정보 탭이 공고 요약(A14)과 첨부 목록(A10)을 부르게 했다.
  - 첨부는 열기 방식(`openAction`)대로 연다: 원문 뷰어, A9 서명 주소 내려받기, 기관 원문.
  - API에 없는 칸(모집지역·문의처·유의사항)은 빼고 기록했다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | 임시 `NoticeInfo`·`NoticeAttachment`를 지우고 A10 `NoticeFilesResponse`·`NoticeFile`, A9 `FileAccessResponse`, `NoticeOpenAction`·`NoticeFileFormat` 추가. `NoticeInfo`는 A14 + A10 묶음. 문서 종류는 근거 화면의 `DocumentKind`를 가져다 씀 |
| `frontend/src/features/announcementDetail/api.ts` | `listNoticeFiles`(A10), `getFileAccess`(A9), `getNoticeInfo`(A14·A10을 함께 부름) |
| `frontend/src/api/mocks/index.ts` | `/notices/:noticeId/files`, `/files/:fileId/access` 경로 추가 |
| `frontend/src/features/announcementDetail/mocks.ts` | `findMockNoticeInfo`를 `findMockNoticeFiles`(A10)·`findMockFileAccess`(A9)로 바꿈. 열기 방식 세 가지, 원본 파일 줄, 서명할 수 없는 파일 하나 |
| `frontend/src/features/announcementDetail/labels.ts` | 기관 코드 → 이름·홈페이지(고정 표), 첨부 줄 이름·설명 |
| `frontend/src/features/announcementDetail/components/noticeInfo/NoticeInfoTab.tsx` | 공고 정보 카드 4줄(공급기관·공급유형·공고일·전체 모집호수), 첨부 줄과 「원본(HWP) 받기」 보조 줄, 정정 내역은 `corrected`로 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | `handleNoticeFileOpen`: 열기 방식별로 원문 뷰어 이동, A9 호출 뒤 외부 열기, 기관 원문 열기와 안내 알림 |

## 3. 코드

- **열기 방식은 서버가 정한 값대로**
  - `PDF_VIEWER`: 원문 뷰어(`/documents/[documentId]`)로 `fileId`를 넘긴다.
  - `DOWNLOAD`: 누를 때마다 A9를 불러 서명 주소를 연다. 서명 주소가 5분이면 만료돼서 받아 둔 주소를 다시 쓰지 않는다.
  - `EXTERNAL_LINK`: A9를 부르지 않고 `sourceUrl`을 바로 연다(명세).
  - A9가 `available: false`면 「앱에서 열 수 없는 파일이에요. 기관 원문으로 열게요」 알림과 함께 `sourceUrl`을 연다. A9 요청 자체가 실패하면 「파일을 열지 못했어요. 다시 시도해 주세요」.
- **원본 파일 줄**: `originalFile`이 있으면 같은 첨부 아래에 들여 쓴 「원본(HWP) 받기」 줄을 붙인다. 원본도 같은 규칙으로 연다.
- **첨부 줄 이름**: 문서 종류로 FE가 붙인다(공고문·별표·Q&A·변경 안내·주택목록·양식). 기타(`OTHER`)면 기관 라벨 → 파일명 순으로 쓴다.
- **API에 없는 칸**(열린 질문 1 제안대로)
  - 모집지역·문의처: 줄을 뺐다.
  - 공급기관 이름·홈페이지: 기관 코드(LH·SH·GH)별 고정 표로 만들었다.
  - 이전 버전 공고문: A10 명세상 정정 이력(-246) 범위라 줄을 뺐다.
- **정정 내역**: 정정 횟수 칸이 없다. 그래서 A14 `corrected`로 「정정 있음/없음」만 보이고, 누를 수는 없다(-214).
- **탭은 따로 다시 시도**: `getNoticeInfo`가 A14와 A10을 함께 부른다. 상단 요약을 이미 불렀더라도, 이 탭만 실패했을 때 따로 다시 시도할 수 있다.
- **근거 화면 코드는 건드리지 않음**
  - 문서 종류 타입만 가져다 쓰고, 이름 표는 공고 상세 쪽에 따로 뒀다. -321(은진)이 바꾸는 파일과 겹치지 않게 하려는 것이다.
  - 뷰어가 실제 파일을 읽는 부분도 -321 범위라 바꾸지 않았다(열린 질문 3).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 웹 mock · 공고 정보 탭 | 「LH 한국토지주택공사 / 매입임대 / 2026.10.02 / 23호」. 첨부: 공고문(PDF · 현재 버전 · 2026.10.02)과 「원본(HWP) 받기」, 주택목록(XLSX · 내려받기), 양식(HWP · 내려받기), 단지 카탈로그(PDF · 기관 사이트에서 열기). 정정 내역 「정정 없음」 |
| 웹 mock · 첨부 누르기(`window.open`을 가로채서 확인) | 주택목록: A9 목 주소가 열림. 카탈로그: A9 없이 `sourceUrl`이 열림. 양식(서명 불가 목): 「앱에서 열 수 없는 파일이에요」 알림과 함께 기관 원문이 열림. 공고문: `/documents/DOC-b40127b8ea0f0d07`로 이동 |
| 웹 mock · 판정 「미지원」 시나리오 | 공고 정보 탭과 첨부 목록이 그대로 보임 |

- 생략·실행 불가 항목과 이유
  - 실 API 모드는 웹 CORS 때문에 띄우지 않았다(-328 결과 참고).
  - 실데이터 확인은 로그인 연동(-322) 뒤에 한다.
  - 기기(iOS·Android)에서 외부 열기는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 5d53d5e에서 분리했고, 그 뒤로 develop은 바뀌지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「공고 정보·유의사항이 실제 데이터로 보인다」
    - 공고 정보는 A14·A10으로 연결했다(실데이터 확인은 로그인 뒤).
    - **유의사항·중복신청 규정 원문은 내려 주는 API가 없다.** A14·A10 어디에도 칸이 없다. BE에 칸 추가를 요청해야 한다(열린 질문 2).
  - 「첨부를 누르면 실제 파일이 PDF 뷰어 또는 내려받기로 열린다」
    - 내려받기와 기관 원문은 연결했다.
    - PDF 뷰어는 `fileId`를 넘기기까지만 했다. 뷰어가 A9 주소로 실제 PDF를 읽는 일은 -321(은진) 범위다. 지금 뷰어는 목 PDF 하나(제주 공고문)만 연다.
  - 「판정 미지원·분석 실패 공고도 첨부가 열린다」: mock으로 확인했다. 첨부 탭은 판정과 별개로 부른다.
- 남은 작업·위험
  - **웹에서 내려받기 줄을 누르면 팝업 차단에 걸릴 수 있다**: A9 응답을 기다린 뒤 새 탭을 열기 때문이다. 앱(iOS·Android)에서는 영향이 없다. 웹 확인 때 차단되면 탭을 먼저 열고 주소를 넣는 방식으로 바꾼다.
  - 기관 홈페이지 주소는 FE 고정값이라 기관 주소가 바뀌면 고쳐야 한다.
  - 공용 코드 변경: `src/api/mocks/index.ts`(mock 경로 2개)
- 전달 상태: 커밋·push·MR 전.
