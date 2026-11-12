# S15P31A303-706 — [FE][NTC] 공고 카드를 윗줄 마감 구조로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-706](https://ssafy.atlassian.net/browse/S15P31A303-706)
- 브랜치: `feat/S15P31A303-706-notice-card` (`origin/develop` 6258cc3에서 분리)
- 계획서: [S15P31A303-706-notice-card.md](../../plan/frontend/S15P31A303-706-notice-card.md)
- 한 줄 요약: 공고 카드가 배지 줄 대신 맨 위 한 줄로 마감·시작을 보여 주는 흰 그림자 카드가 됐어요. 검색 결과도 같은 카드예요(공고 목록 11/12 새 버전 6개 중 5번).

## 2. 구조

- `frontend/src/features/announcements/receipt.ts`: 새 `getNoticeTopLine`(윗줄 글자·색), `getReceiptLine`에 날짜 앞말 선택 인자, 쓰지 않게 된 `getNoticeBadges` 삭제
- `frontend/src/features/announcements/receipt.test.ts`: 윗줄·앞말 테스트
- `frontend/src/features/announcements/components/AnnouncementCard.tsx`: 새 카드 모양, 선착순 칩, `isBorderless` 삭제
- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`: `isBorderless` 빼기
- `frontend/src/features/announcements/types.ts`: `NoticeBadge`를 접수 D-day 네 종류로 줄임(카드 전용 `firstComeFirstServed`·`canceled`·`corrected` 삭제)
- `frontend/src/features/announcements/mocks.ts`: 선착순 공고 예 하나(계획에 없던 변경, 아래 4절)

## 3. 코드

- **카드.** 흰 바탕, 외곽선 없음, 모서리 20, `cardShadow`(홈 카드와 같음), 여백 16. 윗줄 → 6 → 제목(Body/16 Bold) → 4 → 메타(Caption/12 Medium) → 4 → 접수 줄(Caption/12 Regular, 「접수 2026.10.26 ~ 2026.10.28」).
- **윗줄(Caption/12 Bold).** 취소 → 「공고 취소」 빨강, 접수 마감 → 「접수 마감」 회색, 오늘 마감 → 「오늘 17:00 마감」 빨강, 마감 D-n → D-2 이하 빨강·그 밖 남색, 「내일 접수 시작!」·「접수 시작 D-n」 남색, 일정 미확정 접수 전 → 「접수 예정」 회색, 마감일 없는 접수 중(수시 등) → 「접수 중」 남색(열린 질문 2 추천안).
- **선착순(결정 B).** 윗줄 글자 옆 6에 작은 칩 「선착순」(바탕 `bgInfo`, Caption/11 Medium 남색, 여백 6·1, 모서리 4). 취소 공고에는 달지 않아요. Figma 시안 `2093:796`(세 안 비교)에서 B를 골랐어요.
- **정정.** 카드에서 뺐어요. 공고 상세 공고 정보 탭에 「정정 있음」이 있어요.
- **접수 줄 앞말.** 카드만 「접수 …」, 공고 상세 요약·카카오 공유는 지금처럼 「접수일 …」이에요. 「접수일 추후 공지」처럼 날짜가 없는 문구는 그대로예요.
- **검색 결과.** 연회색 바탕 위 흰 그림자 카드, 검색어 강조 그대로.

## 4. 검증 결과

| 명령·확인 방법                                  | 결과                                                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                             | 성공                                                                                                                      |
| `npm run lint`                                  | 성공(경고·오류 없음)                                                                                                      |
| `npm run format:check`                          | 성공                                                                                                                      |
| `npm test -- --ci`                              | 성공. 73개 묶음, 890개 테스트. `receipt.test.ts`에 윗줄 11개·앞말 1개 추가                                                |
| 웹 mock(`frontend-web-mock`, 375×812) — 접수 중 | 「오늘 17:00 마감」·「마감 D-2」 빨강, 「마감 D-5」 남색, 선착순 칩. 모서리 20, 외곽선 0, 여백 16, 그림자 `cardShadow`    |
| 웹 mock — 접수 전                               | 「내일 접수 시작!」·「접수 시작 D-6」·「접수 시작 D-8」 남색                                                              |
| 웹 mock — 접수 마감                             | 「접수 마감」 회색, 취소 공고 「공고 취소」 빨강                                                                          |
| 웹 mock — 검색 「매입임대」                     | 같은 흰 카드 2개, 제목 검색어 강조 유지, 선착순 칩 표시                                                                   |
| Figma 01-2(`2047:502`) 대조                     | 카드 높이 148·124·124로 Figma와 같음. 카드 위치는 목록 머리 영역 차이로 1px 아래(1px 이내). 캡처를 나란히 사용자에게 전달 |

- 생략·실행 불가 항목과 이유
  - Figma 01-1·01-3·03-1은 웹 화면 글자·색으로 대조했고 나란히 캡처는 01-2만 전달했어요. 확인 중 Browser 창 폭이 좁아져 웹 캡처가 화면 일부만 찍혀서요.
  - 「접수 예정」·「접수 중」(날짜 없음)은 mock에 예가 없어 단위 테스트로만 확인했어요.
  - Android는 확인하지 않았어요. adb에 사용자 실제 폰이 연결돼 있어 미리 보기를 Android로 띄우면 폰의 Expo Go를 건드릴 수 있어요(-711). `boxShadow`는 홈 카드가 이미 같은 방식으로 Android에서 쓰고 있어요.
- 계획과 달라진 점: mock에 선착순 공고 예가 없어 칩을 화면으로 볼 수 없었어요. `mocks.ts`에 `firstComeFirstServed` 선택 값을 더하고 「서울지역 청년 매입임대」를 선착순으로 바꿨어요.
- 최신 기준 브랜치 반영 여부: `origin/develop` 6258cc3에서 분리했어요. 커밋 뒤 다시 확인해요.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 스크랩 버튼은 티켓대로 BE API 전까지 그리지 않아요.
- 남은 작업·위험
  - Figma 원본 카드(01-1·01-2·01-3)에는 선착순 칩이 없어요. 결정 B는 시안 비교 프레임(`2093:796`)에만 있어요
  - 판정 배지 자리(498)는 이 카드 위에서 다시 정해요
- 전달 상태: 커밋·push·MR 전이에요. 커밋 승인이 필요해요.
