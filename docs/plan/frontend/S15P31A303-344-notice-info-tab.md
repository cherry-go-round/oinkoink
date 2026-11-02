# S15P31A303-344 — [FE][NTC] 공고 상세 공고 정보 탭 (02)

## 티켓·완료 기준

- 티켓: [S15P31A303-344](https://ssafy.atlassian.net/browse/S15P31A303-344)
- 브랜치: `feat/S15P31A303-344-notice-info-tab`
- 완료 기준(Jira):
  - [ ] 공고 정보와 원문·첨부 목록이 탭에 보인다
  - [ ] 신청 바로가기가 외부 브라우저로 기관 페이지를 연다
  - [ ] 첨부를 누르면 PDF는 뷰어로, 비PDF는 내려받기로 열린다
- 크기: 보통.

## 왜 필요한가

공고 상세의 '공고 정보' 탭이 "다음 작업에서 만들어요."로 비어 있다(-197에서 범위 밖으로 둠). 명세 4.2의 공고 원문·첨부(NTC-07)와 신청 바로가기를 여기서 제공한다. 하단 '신청하러 가기'도 지금은 비활성이다.

## Figma 기준 (`06 최종 Wireframes` › `384:161`)

| 화면 | 프레임 |
| --- | --- |
| 공고 상세 · 공고 정보 | `385:354` |

- 공고 정보 카드: 공급기관 / 공급유형 / 공고일 / 모집지역 / 전체 모집호수 / 문의처.
- 원문·첨부파일 목록: 공급기관 홈페이지(기관 이름) · 공식 신청 페이지 · 공고문 PDF(현재 버전 · 공고일) · 주택목록 · 제출양식 · 첨부파일(별표·Q&A) · 정정 내역(정정 없음) · 이전 버전 공고문. 줄마다 `›`.
- 유의사항 섹션은 Figma에 없어 만들지 않는다(11/02 결정).

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/types.ts`: `NoticeInfo`(공고 정보 칸, 기관 홈페이지·공식 신청 URL, 첨부 목록, 정정 수·이전 버전 수)와 `NoticeAttachment`(종류·이름·보조 문구·열기 방식 `VIEWER`/`DOWNLOAD`·문서 id·내려받기 URL). BE 계약(-316) 전 임시 모양이라고 주석에 적는다.
- `frontend/src/features/announcementDetail/mocks.ts`: 제주 청년 매입임대 공고 기준 공고 정보·첨부 목 데이터. 공고문 PDF는 원문 뷰어 목 문서 id(`DOC-b40127b8ea0f0d07`)를 쓴다.
- `frontend/src/features/announcementDetail/api.ts`: `getNoticeInfo(noticeId)` — 목 데이터. TODO(-347).
- `frontend/src/features/announcementDetail/hooks/useNoticeInfo.ts`: `useKeyedRequest`로 감싼다.
- `frontend/src/features/announcementDetail/components/noticeInfo/NoticeInfoTab.tsx`(새 파일): 공고 정보 카드 + 원문·첨부 목록. 실패 시 '다시 시도'.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: '공고 정보' 탭에 연결. 하단 '신청하러 가기'를 켜서 공식 신청 페이지를 외부 브라우저(`Linking.openURL`)로 연다. 신청 URL이 없으면 계속 비활성.
- 결과 문서: `docs/result/frontend/S15P31A303-344-notice-info-tab.md`.

### 줄을 누르면

| 줄 | 동작 |
| --- | --- |
| 공급기관 홈페이지·공식 신청 페이지 | 외부 브라우저 |
| 공고문 PDF·별표·Q&A 등 `VIEWER` | 원문 화면 `/documents/[documentId]`(-203) |
| 주택목록(XLSX)·제출양식(HWP) 등 `DOWNLOAD` | 내려받기 URL을 외부 브라우저로 연다(목에서는 기관 원문 주소) |
| 정정 내역 | 정정이 없으면 "정정 없음"으로 누를 수 없다. 있으면 정정 요약(09-1, -214)으로 가는 자리만 둔다 |
| 이전 버전 공고문 | 이전 버전이 없으면 누를 수 없다. 있으면 그 버전 공고문을 원문 화면으로 연다 |

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check` (`frontend/`).
- 웹 미리보기(mock) → 공고 정보 탭이 Figma `385:354`와 같은 구성으로 보인다.
- 공고문 PDF를 누르면 원문 화면이 열린다. 비PDF·외부 링크를 누르면 새 브라우저 탭이 열린다(웹 기준).
- 하단 '신청하러 가기'가 공식 신청 페이지를 연다.
- 판정 시나리오를 '분석 실패'·'미지원'으로 바꿔도 공고 정보 탭은 그대로 보인다.

## 하지 않을 것

- 유의사항·중복신청 규정 원문 섹션(Figma에 없음)
- 정정 요약 화면(09-1, -214)
- 실제 API 연동(-347), 파일 서명 URL 처리
- 공유·북마크 버튼(상단 오른쪽)

## 열린 질문

- 없음(11/02 범위 결정 반영).
