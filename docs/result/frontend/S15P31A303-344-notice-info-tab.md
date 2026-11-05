# S15P31A303-344 — [FE][NTC] 공고 상세 공고 정보 탭 (02)

## 1. 머리말

- 티켓: [S15P31A303-344](https://ssafy.atlassian.net/browse/S15P31A303-344)
- 브랜치: `feat/S15P31A303-344-notice-info-tab`
- 계획서: [S15P31A303-344 계획](../../plan/frontend/S15P31A303-344-notice-info-tab.md)
- 한 줄 요약: 공고 상세의 '공고 정보' 탭을 Figma `385:354`대로 목 데이터로 만들었다. 공고 정보 카드와 원문·첨부 목록이 보이고, PDF는 앱 원문 화면으로, 기관 페이지·비PDF는 외부 브라우저로 연다. 하단 '신청하러 가기'를 켜서 공식 신청 페이지를 연다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | `NoticeInfo`(공고 정보 칸·기관 홈페이지·공식 신청 URL·첨부·정정 수·이전 버전), `NoticeAttachment`(열기 방식 `VIEWER`/`DOWNLOAD`) |
| `frontend/src/features/announcementDetail/mocks.ts` | `findMockNoticeInfo` — 제주 청년 매입임대 공고 기준 목 데이터 |
| `frontend/src/features/announcementDetail/api.ts` | `getNoticeInfo` — 목 데이터. TODO(-347) |
| `frontend/src/features/announcementDetail/hooks/useNoticeInfo.ts` | 새 파일. `useKeyedRequest`로 공고가 바뀔 때만 다시 부름 |
| `frontend/src/features/announcementDetail/components/noticeInfo/NoticeInfoTab.tsx` | 새 파일. 공고 정보 카드 + 원문·첨부 목록 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | '공고 정보' 탭 연결, 원문 화면 열기·외부 브라우저 열기, 하단 '신청하러 가기' 활성화, 링크 열기 실패 알림 |

## 3. 코드

- **Figma대로**: 공고 정보 카드(공급기관·공급유형·공고일·모집지역·전체 모집호수·문의처)와 원문·첨부 목록(공급기관 홈페이지·공식 신청 페이지·공고문 PDF·주택목록·제출양식·첨부파일·정정 내역·이전 버전 공고문). 유의사항 섹션은 Figma에 없어 만들지 않았다(11/02 결정).
- **줄을 누르면**: `VIEWER` 첨부는 원문 화면 `/documents/[documentId]`(-203), `DOWNLOAD` 첨부와 기관 페이지는 `Linking.openURL`로 외부 브라우저(웹은 새 탭). 정정이 없거나 이전 버전이 없으면 그 줄은 누를 수 없고 `›`도 그리지 않는다. 정정 요약(09-1, -214)은 아직 없어 TODO로 둔다.
- **목의 내려받기 주소**: 실제 파일 주소가 아직 없어 기관 원문 주소로 대신했다. 연동(-347) 때 서명 URL로 바뀐다.
- **판정과 분리**: 공고 정보는 판정 결과와 무관하게 부른다. 판정 상태가 실패·미지원이어도 탭은 그대로 보인다. 불러오기 실패 시 탭 자리에 '다시 시도'(공통 오류 컴포넌트 -204·-342 전까지 임시).
- **하단 '신청하러 가기'**: 공고 정보의 공식 신청 URL이 있으면 켜지고 외부 브라우저로 연다. 링크 열기가 실패하면 "페이지를 열지 못했어요" 알림(기존 토스트를 같이 씀).
- 토스트의 `onHide`가 바뀌면 타이머가 다시 걸리므로 화면의 숨기기 함수를 `useCallback`으로 고정했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| 웹 미리보기(mock, 375×812) 공고 정보 탭 | Figma `385:354` 구성대로 공고 정보 6칸, 원문·첨부 8줄, 정정 없음·이전 버전 없음 줄은 누를 수 없음 |
| 공고문 PDF 줄 | `/documents/DOC-b40127b8ea0f0d07`로 이동 |
| 신청하러 가기·주택목록 | `window.open`을 가로채 확인 — 둘 다 `https://apply.lh.or.kr/`를 `_blank`로 연다(외부 사이트는 실제로 열지 않음) |
| 판정 시나리오 '분석 실패' | 히어로는 실패 문구, 공고 정보 탭은 그대로 보임 |

- 생략·실행 불가 항목과 이유: 실제 기기(Android)에서 외부 브라우저 열기는 확인하지 않았다(웹 미리보기만). 실제 API 연동은 -347.
- 확인 중 본 기존 경고: 「내 분석」 가점 항목(`ConditionRow` 안의 `InputButton`)에서 웹 개발 모드가 "버튼 안에 버튼" 경고를 낸다. 이번 변경과 무관해 고치지 않았다.
- 최신 기준 브랜치 반영 여부: origin/develop(`ecd91ce`)에서 분리, 작업 직후 새 커밋 없음.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(목 데이터 기준). 실제 데이터 확인은 연동 티켓 -347.
- 남은 작업·위험: 공고 상세 API 계약(-316)이 정해지면 `NoticeInfo` 모양을 맞춰야 한다. 정정 요약 연결은 -214.
- 전달 상태: 커밋·push·MR 전. Jira 진행 중.
