# S15P31A303-758 — 공고 상세 공고 정보 탭을 새 확정 시안으로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-758](https://ssafy.atlassian.net/browse/S15P31A303-758)
- 브랜치: `feat/S15P31A303-758-notice-info-redesign`
- 계획서: [S15P31A303-758-notice-info-redesign.md](../../plan/frontend/S15P31A303-758-notice-info-redesign.md)
- 시안: Figma 「↳ 05-4 공고 정보」 「NTC-04-4 공고 상세 · 공고 정보 · 확정 (11/13 새 버전)」(`2230:3109`)
- 한 줄 요약: 공고 정보 탭을 카드·구분선 없는 흰 바탕 줄로 바꿨다.
  - 파일 줄은 모두 오른쪽 내려받기로 받는다. 형식이 둘인 공고문은 「공고문 받기」 창에서 고른다.
  - 읽고 내는 문서만 보이고 「기타」 첨부는 뺐다.
  - 정정 내역·「공식 신청 페이지」·「필수」를 정리했다.

## 2. 구조

| 경로                                                                              | 변경                                                                                                                                            |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/features/noticeDetail/components/noticeInfo/NoticeInfoTab.tsx`      | 화면 다시 쓰기: 공고 정보 → 원문·첨부파일 → 제출 양식, 줄(`LinkRow`), 형식 고르는 창 띄우기                                                     |
| `frontend/src/features/noticeDetail/components/noticeInfo/FileFormatDialog.tsx`   | 새로 만듦: 「{문서} 받기」 창                                                                                                                   |
| `frontend/src/features/noticeDetail/labels.ts`                                    | 줄 설명(받을 형식), 공고문 앞으로, `OTHER` 빼기, 양식이 받을 파일(`target`), 「필수」·「현재 버전」 삭제, `NoticeFileTarget` 타입을 여기로 옮김 |
| `frontend/src/features/noticeDetail/screens/NoticeDetailScreen.tsx`               | `handleNoticeFileDownload`로 받기. 쓰지 않게 된 `handleNoticeFileOpen`·`handleDocumentOpen` 삭제                                                |
| `frontend/src/components/Icon.tsx`, `frontend/assets/icons/lucide/download.svg`   | Lucide `download`(lucide-static 1.72.0, 다른 아이콘과 같은 형식)                                                                                |
| `frontend/src/features/noticeDetail/labels.test.ts`                               | 줄 문구 테스트를 새 규칙으로                                                                                                                    |
| `frontend/src/features/noticeDetail/components/noticeInfo/NoticeInfoTab.test.tsx` | 새 화면 테스트                                                                                                                                  |

## 3. 코드

- **줄 규칙**
  - 파일 줄은 모두 오른쪽 내려받기 아이콘이고, 누르면 받는다. 설명은 받을 수 있는 형식(「PDF」, 「PDF · HWP」, 「XLSX」)이다.
  - 형식이 둘이면 `FileFormatDialog`를 띄운다.
    - 형식이 둘인 경우: 보기용 PDF + 원본 `originalFile`. 기관 원문뿐인 줄은 빼고 센다.
    - 고르면 창을 닫고 그 파일을 받는다.
    - 원본의 열기 방식이 기관 원문이면 받기 처리에서 기관 원문을 연다. mock 제주 원본 HWP가 이 경우다.
  - 기관 원문으로만 가는 파일은 ›, 설명 「기관 사이트에서 열기」
  - 같은 종류가 형식만 다르게 여럿이면 제목이 「공고문 PDF」처럼 형식을 품는다. 그래서 설명은 빼서 겹치지 않게 했다.
- **보이는 첨부(결정 1)**
  - 읽고 내는 문서(공고문·정정·변경 안내·Q&A·별표·주택목록)와 제출 양식만 보인다.
  - 기관이 「기타」로 붙인 첨부(`OTHER`)는 뺀다.
    - 11/13 실서버 공고 71개를 모아 보니 첨부 407개 중 205개가 `OTHER`였다. 동탄 공고 하나에 44개였다.
    - 대부분 수집이 표시용(`DISPLAY`, 이미지)이나 링크만(`LINK_ONLY`, 카탈로그)으로 둔 파일이다.
- **순서**: 공고문 → 나머지 읽는 문서(받은 순서) → 「기관 공고 페이지」(`applyUrl`, 없으면 줄 없음) → 「공급기관 홈페이지」
- **제출 양식**
  - 누르면 받는다. 원본이 있으면 원본(채울 HWP·HWPX)을 받는다.
  - 원본이 없는 PDF 양식은 그 PDF를 받는다(`DOWNLOAD`로 바꿔 A9).
- **받기 처리**
  - `handleNoticeFileDownload`가 기관 원문이 아니면 열기 방식과 관계없이 A9 서명 주소를 브라우저로 연다.
  - 열 수 없으면 기존과 같이 「앱에서 열 수 없는 파일이에요…」 안내 후 기관 원문을 연다.
  - 앱 안 보기는 아래 「공고 원문 보기」(`handleNoticeOpenPress`)가 그대로 맡는다.
- **모양(Figma 확정 값)**
  - 묶음 제목 `title18Bold`. 제목 → 첫 줄 14, 묶음 사이 40
    - 링크 묶음 위 40, 양식 묶음 위 26(앞 줄 아래 14 포함)
  - 공고 정보: 줄 사이 12, 값 `body14Bold`(KV Row 컴포넌트와 같음)
  - 줄: 위아래 14, 이름 `body14Medium`(같은 공고 상세 다른 탭 목록과 같은 14), 설명 `caption12Regular`, 아이콘 16 보조색
  - 창
    - `DeleteConfirmDialog`와 같은 바탕·모서리 20·안쪽 24·제목 `title18Bold`
    - 버튼은 `Button` light·medium과 같은 높이 52·모서리 16·`button16Bold` 남색에 내려받기 아이콘 18
  - 누르면 투명도 0.6. 좌우 여백이 없는 줄이라 바탕색 대신 썼다.
- **지운 것**
  - 정정 내역 줄과 `TODO(-214)`
  - `Badge`(필수), 파일명 머리말의 「필수」 읽기
  - `getNoticeFileSections`의 `noticeDate` 인자
  - 공고문 아래 회색 받기 버튼(처음 확정안 A2)

## 4. 검증 결과

| 명령·확인 방법                                            | 결과                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                  | develop에 새로 들어온 의존성(`expo-clipboard`·`expo-haptics` 등) 설치. 이 설치 전에는 typecheck가 그 모듈을 찾지 못했다 |
| `npm run typecheck`                                       | 성공                                                                                                                    |
| `npm run lint`                                            | 성공                                                                                                                    |
| `npm run format:check`                                    | 성공                                                                                                                    |
| `npx jest`                                                | 성공. 92개 묶음, 1005개 통과                                                                                            |
| 웹 mock(8085 임시 실행, 375×812) · 제주 공고 공고 정보 탭 | 확인 결과 아래                                                                                                          |

웹 mock 확인 결과:

- 공고 정보 값 `Pretendard-Bold 14px/22px`, 줄 이름 `Pretendard-Medium 14px/22px`
- 원문·첨부파일
  - 공고문 「PDF · HWP」 ⤓
  - 주택목록 「XLSX」 ⤓
  - 기관 공고 페이지 ›
  - 공급기관 홈페이지 ›
- 제출 양식 「1개」, 「HWP」 ⤓
- 단지카탈로그(기타)·정정 내역·필수 없음
- 공고문을 누르면 가운데 「공고문 받기」 창에 「⤓ PDF」「⤓ HWP」가 뜬다. Figma 확정 화면과 대조했다.
- 콘솔 오류: 껐던 이전 서버로 보낸 요청 하나(`ERR_CONNECTION_REFUSED`)뿐이다. 같은 파일을 다시 받은 요청은 200이다.

- 생략·실행 불가 항목과 이유
  - 받기 버튼을 누른 뒤의 실제 파일 받기
    - mock은 A9가 기관 원문 주소를 돌려줘서 웹에서는 새 탭이 열릴 뿐이다.
    - 어떤 파일로 받기를 부르는지는 `NoticeInfoTab.test.tsx`로 확인했다.
  - 실서버 「⤓ PDF」: 배포 전이라 못 봤다. API 문서상 `PDF_VIEWER` 문서 id도 A9가 PDF에 서명한다. 배포 뒤 확인한다.
  - 안드로이드 폰: 폰이 연결되어 있지 않다. 로컬 릴리스 APK로 받기 동작·창·줄바꿈을 본다.
- 최신 기준 브랜치 반영 여부
  - `origin/develop`(`01907713`)에서 브랜치를 만들었다.
  - 커밋 뒤 `origin/develop`(`8d456344`)으로 rebase했다.
  - -730(도메인 용어 맞추기)이 `announcementDetail` 폴더를 `noticeDetail`로, `AnnouncementDetailScreen`을 `NoticeDetailScreen`으로 바꿔 이 작업 파일도 새 경로로 옮겨졌다.
  - 새로 만든 두 파일은 충돌 표시만 있었고 내용 충돌은 없었다.
  - rebase 뒤 검사 4종을 다시 돌렸다: 모두 성공, 93개 묶음 1009개 통과.

## 5. 남은 것·위험

- 미충족 완료 기준: 「PDF 받기 실서버 확인」, 「폰 확인」
- 남은 작업·위험
  - LH처럼 공고문 HWP가 따로 오는 공고는 「공고문 PDF」·「공고문 HWP」 두 줄로 보인다.
    - HWP를 PDF 줄로 합치는 일은 BE가 `originalFile`로 붙이기로 한 일이다(API 문서 「검토 필요」).
  - 받기는 폰 브라우저로 서명 주소를 연다. 브라우저에 따라 PDF가 받아지지 않고 보이기만 할 수 있다. 바로 저장하려면 공유 시트 같은 새 라이브러리가 필요하다(이번 범위 밖).
  - 정정 내역 줄이 없어져 정정 요약(-214)으로 가는 길이 없다. -214를 할 때 들어갈 자리를 다시 정해야 한다.
  - 다른 종류인데 `OTHER`로 빠진 6개는 화면에서 같이 빠진다.
    - AI 수집 분류 규칙을 고쳐야 다시 보인다.
    - 규칙이 못 잡는 낱말: 「QA」, 「서류」, 「동호수표」, 「공급대상주택」
  - Figma 시안의 공급기관 값은 「GH」뿐이지만, 코드는 지금처럼 「LH 한국토지주택공사」로 둔다.
- 전달 상태: 커밋 3개(코드 `8b9e6e52`, 문서 `8d0f199f`, rebase 뒤 문서 경로 수정), 미push. push·MR은 별도 승인 필요.
