# S15P31A303-768 — 공고 정보 탭에서 따로 온 공고문 PDF·HWPX를 한 줄로 합치고 기관 파일도 받기로 보이기

## 1. 머리말

- 티켓: [S15P31A303-768](https://ssafy.atlassian.net/browse/S15P31A303-768)
- 브랜치: `fix/S15P31A303-768-notice-file-merge`
- 계획서: [S15P31A303-768-notice-file-merge.md](../../plan/frontend/S15P31A303-768-notice-file-merge.md)
- 한 줄 요약
  - LH처럼 공고문 PDF와 같은 이름의 HWP·HWPX가 따로 오면 한 줄(「PDF · HWPX」)로 합쳐 「공고문 받기」 창에서 고르게 했다.
  - 앱이 받아 두지 못한 기관 원문 줄도 ⤓와 형식 이름으로 보이게 했다.

## 2. 구조

| 경로                                                                              | 변경                                                                                                                           |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `frontend/src/features/noticeDetail/labels.ts`                                    | `attachSeparateOriginals`(같은 종류·같은 이름의 HWP·HWPX를 보기용 PDF의 `originalFile`로 붙임), 기관 원문 설명을 형식 이름으로 |
| `frontend/src/features/noticeDetail/components/noticeInfo/NoticeInfoTab.tsx`      | 파일 줄은 모두 ⤓, 원본이 기관 원문이어도 「공고문 받기」 창                                                                    |
| `frontend/src/features/noticeDetail/labels.test.ts`                               | 실서버 LH 모양 합치기, 안 합치는 경우, 기관 원문 설명                                                                          |
| `frontend/src/features/noticeDetail/components/noticeInfo/NoticeInfoTab.test.tsx` | 따로 온 PDF·HWPX가 한 줄 + 창, HWPX를 고르면 기관 파일 받기                                                                    |

Figma 확정 메모(`2230:3203`)의 기관 원문 문구를 코드보다 먼저 고쳤다. 화면은 그대로다.

## 3. 코드

- **합치는 조건**
  - 같은 종류(`kind`)이고, 확장자를 뺀 파일 이름(소문자)이 같아야 한다.
  - 하나는 보기용 PDF(`PDF_VIEWER`, `originalFile` 없음), 하나는 HWP·HWPX여야 한다.
  - 이름이 빈 파일은 합치지 않는다. 한 원본은 한 번만 붙인다.
- **근거(11/13 실서버 공고 71개)**
  - 61개가 「공고문(PDF)」 + 「공고문(hwp)」(HWPX, `EXTERNAL_LINK`)이다. 두 파일의 확장자를 뺀 이름이 모두 같았다.
  - 10개는 PDF만 있다. PDF에 원본이 붙어 오는 경우는 0개였다.
- **합친 뒤**
  - -758의 「PDF · HWPX」 설명과 「공고문 받기」 창을 그대로 쓴다.
  - HWPX를 고르면 `handleNoticeFileDownload`가 기관 파일 주소(`lhFile.do?fileid=…`)를 연다.
- **기관 원문 줄**
  - 설명은 형식 이름이고 오른쪽은 ⤓다. 주소가 사이트가 아니라 파일 받기 주소라서다.
  - 「기관 사이트에서 열기」는 어디에도 남지 않는다.

## 4. 검증 결과

| 명령·확인 방법                                            | 결과                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`                                       | 성공                                                                                                         |
| `npm run lint`                                            | 성공                                                                                                         |
| `npm run format:check`                                    | 성공                                                                                                         |
| `npx jest`                                                | 성공. 93개 묶음, 1012개 통과                                                                                 |
| 웹 mock(8085 임시 실행, 375×812) · 제주 공고 공고 정보 탭 | 공고문 「PDF · HWP」 줄을 누르면 「공고문 받기」 창(「공고문 HWP 받기」 버튼). 「기관 사이트에서 열기」 없음 |

- 생략·실행 불가 항목과 이유
  - 따로 온 PDF·HWPX 화면: mock 데이터에 이 모양이 없다. 실서버 응답 그대로(`N-LH-2015122300020979`) 단위 테스트로 확인했다.
  - 실서버: 배포 뒤 N-LH-2015122300020979·…0916에서 한 줄 + 창 + HWPX 받기를 본다.
  - 웹 mock 콘솔 오류 하나: 서버가 뜨기 전에 주소를 바꿔 생긴 `chrome-error` 페이지 오류로, 이 변경과 관계없다.
- 최신 기준 브랜치 반영 여부
  - `origin/develop`(`73f36a00`)에서 브랜치를 만들었다.
  - 커밋 뒤 `origin/develop`(`6edf2757`, -764 머지)으로 rebase했다. -764가 같은 `labels.ts`·`labels.test.ts`를 고쳤지만 충돌은 없었다.
  - rebase 뒤 검사 4종을 다시 돌렸다: 모두 성공, 93개 묶음 1013개 통과.

## 5. 남은 것·위험

- 미충족 완료 기준: 배포 뒤 실서버 확인
- 남은 작업·위험
  - SH·GH의 기관 원문 주소(`innoFD.do`·`selectFileDown.do`)는 기관이 Referer를 요구할 수 있어, 브라우저로 바로 열면 받아지지 않을 수 있다. -758 전에도 같은 주소를 열었다.
  - 백엔드가 HWP·HWPX를 `originalFile`로 붙여 주면 합치기는 할 일이 없어진다(API 문서 「검토 필요」).
- 전달 상태: 커밋 3개(코드 `8771cef3`, 문서 `e00efcfb`, rebase 반영), 미push. push·MR은 별도 승인 필요.
