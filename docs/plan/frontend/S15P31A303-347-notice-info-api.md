# S15P31A303-347 — [FE][NTC] 공고 상세 공고 정보 탭 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-347](https://ssafy.atlassian.net/browse/S15P31A303-347)
- 브랜치: `feat/S15P31A303-347-notice-info-api` (`origin/develop` 5d53d5e에서 분리)
- 완료 기준(Jira):
  - [ ] 공고 정보·유의사항이 실제 데이터로 보인다
  - [ ] 첨부를 누르면 실제 파일이 PDF 뷰어 또는 내려받기로 열린다
  - [ ] 판정 미지원·분석 실패 공고도 첨부가 열린다
- 추가로 지킬 것
  - 원문 뷰어 안의 근거 이동·강조는 -321(은진)이 맡는다. 이 티켓은 탭의 첨부 목록과 파일 열기까지만 한다.
  - lint·typecheck·format:check를 통과한다.

크기: 보통. 공고 정보 탭 타입·호출 함수·mock과 탭 컴포넌트 하나가 바뀐다.

## 왜 필요한가

공고 정보 탭은 아직 TS 목 데이터(`findMockNoticeInfo`)를 읽는다. 그래서 같은 공고라도 다른 탭(A14 요약)과 값 출처가 다르다.

BE -301이 머지돼 아래 두 API가 생겼으므로 연결한다.
- A10 `GET /notices/{noticeId}/files`: 첨부 목록
- A9 `GET /files/{fileId}/access`: 파일 열기

## 지금 API로 채울 수 있는 것과 없는 것

| 화면 칸 | 출처 | 이번 처리 |
| --- | --- | --- |
| 공급기관 | A14 `agency`(코드) | 코드 → 기관 이름은 FE 표(LH 한국토지주택공사·SH 서울주택도시공사·GH 경기주택도시공사) |
| 공급유형·전체 모집호수 | A14 `supplyTypeName`·`totalUnits` | 그대로 |
| 공고일 | A10 `noticeDate`(현재 버전) | 그대로. null이면 「공고일 미확인」 |
| 공식 신청 페이지 | A14 `applyUrl` | 그대로 |
| 원문·첨부파일 | A10 `files[]` | 그대로 |
| 모집지역 | **없음**(A11 카드에만 있음) | 줄을 뺀다(열린 질문 1) |
| 문의처 | **없음** | 줄을 뺀다(열린 질문 1) |
| 공급기관 홈페이지 | **없음** | 기관 코드별 FE 고정 주소(열린 질문 1) |
| 유의사항·중복신청 규정 원문 | **없음**(A14·A10 모두) | 이번에는 보이지 않는다. 이유와 BE 질문을 기록(열린 질문 2) |
| 정정 내역 | -214(정정 요약) | 지금처럼 누를 수 없는 줄. `corrected`로 「정정 있음/없음」만 |
| 이전 버전 공고문 | A10 명세상 CHG-03(-246) 범위 | 줄을 뺀다 |

## 할 일 — 파일 단위

### 1. 타입 (`features/announcementDetail/types.ts`)

- A10 `NoticeFilesResponse`·`NoticeFile` 추가
  - 칸: `fileId`·`kind`·`format`·`categoryLabel`·`fileName`·`openAction`·`sourceUrl`·`originalFile`
- A9 `FileAccessResponse` 추가
  - 칸: `fileId`·`openAction`·`available`·`url`·`expiresAt`·`unavailableReason`·`sourceUrl`
- `NoticeOpenAction = 'PDF_VIEWER' | 'DOWNLOAD' | 'EXTERNAL_LINK'`
- 임시 타입 `NoticeInfo`·`NoticeAttachment`를 지운다.

### 2. 호출 함수·mock

- `api.ts`
  - `listNoticeFiles(noticeId)` → A10
  - `getFileAccess(fileId)` → A9
  - `getNoticeInfo(noticeId)`는 A14 요약과 A10 목록을 묶는다. 요약은 이미 상단에서 불렀지만, 탭 하나를 독립적으로 다시 시도할 수 있게 함께 부른다.
- `src/api/mocks/index.ts`: `/notices/:noticeId/files`, `/files/:fileId/access` 경로를 추가한다.
- `mocks.ts`: A10 목 목록과 A9 목 응답을 만든다.
  - 공고문 PDF(`PDF_VIEWER`), 주택목록 XLSX(`DOWNLOAD`), 카탈로그(`EXTERNAL_LINK`), 원본 HWP가 붙은 줄(`originalFile`)을 넣는다.
  - 목 공고문 `fileId`는 원문 뷰어 목 PDF와 같은 값을 쓴다.

### 3. 공고 정보 탭 (`components/noticeInfo/NoticeInfoTab.tsx`, 화면 연결)

- 공고 정보 카드: 위 표의 칸만 보여 준다.
- 원문·첨부파일
  - `files[]`를 기관 첨부 순서대로 한 줄씩 그린다.
  - 줄 이름: `kind`로 FE가 만들고(예: 공고문·주택목록), 모르면 `categoryLabel` → `fileName` 순으로 쓴다.
  - 설명: 형식과 현재 버전 공고일(예: 「PDF · 현재 버전 · 2026.10.16」)
  - `originalFile`이 있으면 그 줄 아래에 「원본(HWP) 받기」 보조 줄을 붙인다.
- 누르면 `openAction`대로 연다.
  - `PDF_VIEWER`: 원문 뷰어(`/documents/[documentId]`)로 이동한다(`documentId` = `fileId`).
  - `DOWNLOAD`: A9를 불러 `available`이면 서명 주소를 외부 브라우저로 연다. 열 수 없으면 `sourceUrl`을 열고 「앱에서 열 수 없는 파일이에요. 기관 원문으로 열게요」 알림을 띄운다.
  - `EXTERNAL_LINK`: A9를 부르지 않고 `sourceUrl`을 바로 연다(명세).
- 서명 주소는 5분이면 만료된다. 그래서 누를 때마다 A9를 새로 부르고, 받아 둔 주소를 다시 쓰지 않는다.

### 4. 원문 뷰어

- 뷰어가 A9 서명 주소로 실제 PDF를 읽는 일은 -321(은진) 범위다. 티켓 설명에 「원문 파일 접근 정보와 페이지·강조 위치를 뷰어에 연결」이 들어 있다.
- 이 티켓에서는 뷰어 코드를 바꾸지 않는다. `PDF_VIEWER` 줄은 뷰어로 `fileId`를 넘기기까지만 한다(열린 질문 3).

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹(375×812) mock 모드
  - 공고 정보 카드 값이 A14·A10 목 데이터와 같은지 확인한다.
  - 첨부 세 종류를 누른다.
    - PDF: 원문 뷰어로 이동한다.
    - XLSX: A9 목 주소가 새 탭으로 열린다.
    - 카탈로그: `sourceUrl`이 열린다.
  - A9가 `available: false`인 목 파일은 기관 원문 주소로 열리고 알림이 뜨는지 확인한다.
  - 판정 「미지원」·「공고 분석 실패」 시나리오에서도 공고 정보 탭과 첨부가 그대로인지 확인한다.
- 실 API 모드 전환 확인은 웹 CORS 때문에 생략한다. 실데이터 확인은 로그인 연동(-322) 뒤에 -325~-346과 함께 한다.

## 하지 않을 것

- 원문 뷰어의 실제 파일 로딩·근거 이동·강조(-321)
- 정정 요약·이전 버전 공고문(-214·-246)
- 유의사항·중복신청 규정 원문 API 요청(BE 결정 필요)

## 열린 질문

1. **API에 없는 칸**: 모집지역·문의처는 줄을 빼고, 공급기관 홈페이지는 기관 코드별 고정 주소로 두려고 합니다. 괜찮을까요?
2. **유의사항·중복신청 규정 원문**
   - 완료 기준 1번 「공고 정보·유의사항이 실제 데이터로 보인다」의 '유의사항'을 내려 주는 API가 지금 없습니다.
   - 이번에는 기록만 남기고 BE에 칸을 요청하는 걸 제안합니다. 지금 탭에도 유의사항 영역은 없습니다.
3. **PDF 뷰어로 실제 파일 열기**
   - 뷰어가 A9 주소로 PDF를 읽는 부분은 -321(은진) 범위입니다. 그래서 완료 기준 2번의 'PDF 뷰어로 열린다'는 -321이 머지돼야 실제로 확인됩니다.
   - 겹치지 않도록 이 티켓에서는 뷰어 코드를 건드리지 않는 걸 제안합니다.
