# S15P31A303-466 — 공고 정보 첨부 줄 이름에 원래 파일명 보이기

## 1. 머리말

- 티켓: [S15P31A303-466](https://ssafy.atlassian.net/browse/S15P31A303-466)
- 브랜치: `fix/S15P31A303-466-attachment-file-name`
- 계획서: [S15P31A303-466-attachment-file-name.md](../../plan/frontend/S15P31A303-466-attachment-file-name.md)
- 디자인: Figma 「공고 정보 · 원문·첨부파일 줄 문구 시안 (-466 · 11/05)」 시안 C-1(`1341:5432`)
- 한 줄 요약: 양식은 정정 내역 아래 '제출 양식 N개' 묶음으로 모아 '번호. 이름'과 「필수」 배지로 보이고, 같은 종류 공고문은 'PDF'·'HWPX'로 구분한다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/labels.ts` | `getNoticeFileName`·`getNoticeFileDescription`을 `getNoticeFileSections(files, noticeDate)`로 바꿈. 반환 `{ documents, forms }`, 줄마다 `title`·`description`·`isRequired`. 파일명 정리는 내부 `parseNoticeFileName` |
| `frontend/src/features/announcementDetail/components/noticeInfo/NoticeInfoTab.tsx` | 줄 순서(양식 아닌 첨부 → 정정 내역 → 양식 묶음), 묶음 머리 줄, 묶음 안 줄 들여쓰기, 「필수」 배지(`Badge`) |
| `frontend/src/features/announcementDetail/labels.test.ts` | 첨부 줄 문구 테스트 7개 |
| Figma `06 최종 Wireframes` | 시안 구역 `1335:5424` 추가(A·B·C·C-1·C-2). 기존 화면은 고치지 않음 |

## 3. 코드

- **파일명 정리**: 확장자와 맨 앞 `[…]` 머리말을 뺀다. 머리말의 숫자는 번호로, '필수'는 배지로 쓴다. 머리말을 빼서 이름이 비면 머리말을 그대로 둔다.
- **제출 양식 묶음**: '번호. 이름', 설명은 'HWPX · 내려받기'. 모든 양식에 머리말 번호가 있으면 그 번호, 하나라도 없으면 받은 순서로 번호를 매긴다.
- **양식이 아닌 첨부**
  - 하나뿐인 종류는 종류 이름을 쓴다.
  - 같은 종류가 여럿이고 형식이 다르면 '공고문 PDF'처럼 쓰고, 설명에서 형식을 뺀다.
  - 같은 종류인데 형식이 겹치면 정리한 파일명을 쓰고, 설명 앞에 종류 이름을 붙인다.
  - 기타는 정리한 파일명을 쓴다.
- **파일명이 빈 경우**: 기관 라벨 → 종류 이름으로 돌아간다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 성공. 333개 통과(첨부 줄 문구 7개 포함) |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 에뮬레이터(실서버 공주 국민임대, 공고 정보) | 홈페이지 → 신청 페이지 → '공고문 PDF / 현재 버전 · 2026.11.02' → '공고문 HWPX / 기관 사이트에서 열기' → 정정 내역 → '제출 양식 6개' 순서. 양식은 '1. 개인정보수집이용및제3자제공동의서(개정)'부터 '4. (예비)입주자중복선정불가사항확인서'까지 「필수」 배지, '5. 예비신혼부부신청확인서및세대구성확인서', '6. 위임장(대리인신청시)'은 배지 없음. 묶음 안 줄 들여쓰기·긴 이름 줄바꿈 확인 |

- 생략·실행 불가 항목과 이유: 실기기는 USB가 연결되지 않아 에뮬레이터로 확인했다(같은 Android·실서버). 빌드(EAS)는 하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`ea9d4c9`)에서 분리했다. 그 뒤 develop에 머지가 더 있어 커밋 승인 뒤 최신 develop으로 rebase하고 검사를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - 내려받은 파일이 해시 이름·확장자 없이 저장돼 열리지 않는 문제는 BE(A9 서명 URL `Content-Disposition`, -301 담당)에 요청이 필요하다.
  - 기관 파일명의 띄어쓰기는 고치지 않는다('개인정보수집이용및…'). 긴 이름은 줄바꿈된다.
  - 머리말 형식이 기관마다 달라 `[…]`가 아닌 머리말은 정리되지 않는다.
- 전달 상태: 미커밋. 커밋·rebase·push·MR은 각각 승인이 필요하다.
