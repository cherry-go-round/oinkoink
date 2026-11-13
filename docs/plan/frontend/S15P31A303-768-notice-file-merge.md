# S15P31A303-768 — 공고 정보 탭에서 따로 온 공고문 PDF·HWPX를 한 줄로 합치고 기관 파일도 받기로 보이기

## 티켓·완료 기준

- 티켓: [S15P31A303-768](https://ssafy.atlassian.net/browse/S15P31A303-768)
- 브랜치: `fix/S15P31A303-768-notice-file-merge`
- 크기: 보통(버그 수정). 계획서는 짧게 쓴다.
- 완료 기준:
  - [ ] 공고문 PDF와 다른 형식(HWP·HWPX) 공고문이 따로 오면 「공고문 / PDF · HWPX ⤓」 한 줄로 합친다
    - 누르면 「공고문 받기」 창에서 형식을 고른다.
    - HWPX를 고르면 기관 파일 주소를 연다.
  - [ ] 기관 원문 파일 줄도 ⤓와 형식 이름으로 보인다(「기관 사이트에서 열기」 문구 삭제)
  - [ ] 단위 테스트(실서버 모양 데이터), 웹 mock 확인, 배포 뒤 실서버 확인

## 왜 필요한가

- -758은 PDF에 원본이 붙어 오는 경우(`originalFile`)에만 「공고문 받기」 창을 띄운다.
- 11/13 실서버 공고 71개를 보면 이런 경우는 0개다.
  - 61개: 공고문 PDF(`PDF_VIEWER`)와 HWP·HWPX(받지 않은 기관 원문 `EXTERNAL_LINK`)가 따로 온다.
  - 10개: 공고문 PDF 하나만 온다.
- 그래서 실서버에서는 「공고문 PDF ⤓」·「공고문 HWPX › 기관 사이트에서 열기」 두 줄로 나온다.
- 그 기관 원문 주소는 사이트가 아니라 파일 직접 받기 주소다(LH `lhFile.do?fileid=…`). 「기관 사이트에서 열기」·›가 동작과 맞지 않다.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/labels.ts`
  - `getNoticeFileSections`에서 문서 줄을 만들기 전에 짝을 합친다.
  - 짝을 합치는 조건: 같은 종류(`kind`)이고, 확장자를 뺀 파일 이름이 같고, 형식이 하나는 보기용 PDF(`PDF_VIEWER`, `originalFile` 없음)·하나는 HWP·HWPX다.
    - 실서버 61건은 모두 이 조건을 만족한다. 이름까지 같다.
  - 합치는 방법: HWP·HWPX 파일을 PDF의 `originalFile`로 붙이고, 따로 있던 줄은 뺀다.
    - 그러면 -758의 「PDF · HWPX」 설명과 「공고문 받기」 창이 그대로 쓰인다.
  - 기관 원문(`EXTERNAL_LINK`) 줄의 설명도 형식 이름으로 바꾼다(「기관 사이트에서 열기」 삭제).
- `frontend/src/features/noticeDetail/components/noticeInfo/NoticeInfoTab.tsx`
  - 기관 원문 줄도 오른쪽 내려받기 아이콘으로 바꾼다. 누르면 지금처럼 기관 파일 주소를 연다(`handleNoticeFileDownload`).
  - 형식이 둘인지 볼 때 원본이 기관 원문이어도 창을 띄운다. 지금은 PDF가 기관 원문이 아닐 때만 띄운다.
- 테스트
  - `labels.test.ts`: 실서버 모양(같은 이름의 PDF + 기관 원문 HWPX) 합치기, 이름이 다르면 안 합침, 기관 원문 설명
  - `NoticeInfoTab.test.tsx`: 따로 온 두 파일이 한 줄 + 창으로 열리고, HWPX를 고르면 기관 원문을 받는다
- 결과 문서: `docs/result/frontend/S15P31A303-768-notice-file-merge.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사(frontend): `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹 mock(8085 임시): mock 제주 공고에 따로 온 공고문 HWP가 없어서, 단위 테스트로 확인한다. 화면은 기존 「PDF · HWP」 줄과 창이 그대로인지만 본다.
- 실서버(배포 뒤): N-LH-2015122300020979·…0916 공고 정보 탭에서 한 줄 + 창 + HWPX 받기를 본다.

## 하지 않을 것

- 백엔드가 HWP·HWPX를 `originalFile`로 붙이게 바꾸기. API 문서 「검토 필요」 그대로 두고 FE에서 합친다. 백엔드가 붙여 주면 이 합치기는 할 일이 없어진다.
- 제출 양식 짝 합치기. 실서버 양식에는 PDF·HWPX 짝이 없다.
- Figma 화면 변경. 확정 화면(「PDF · HWPX」 한 줄 + 창)과 같아진다.
  - 확정 메모(`2230:3203`)의 「기관 사이트로만 가는 파일은 ›와 「기관 사이트에서 열기」」 한 줄만 코드보다 먼저 고친다.

## 열린 질문

- 없음
