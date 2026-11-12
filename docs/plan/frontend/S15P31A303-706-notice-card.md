# S15P31A303-706 — [FE][NTC] 공고 카드를 윗줄 마감 구조로 바꾸기

## 티켓·완료 기준

- 티켓: [S15P31A303-706](https://ssafy.atlassian.net/browse/S15P31A303-706)
- 브랜치: `feat/S15P31A303-706-notice-card` (`origin/develop` 6258cc3에서 분리, 686·708 머지 포함)
- 완료 기준:
  - [ ] 카드: 흰 바탕, 외곽선 없음, 모서리 20, 그림자 `cardShadow`(홈 카드와 같음), 안쪽 여백 16
  - [ ] 윗줄: 배지 대신 Caption/12 Bold 글자 한 줄. 빨강 `#BB3449` = 오늘 마감·마감 D-2 이하·공고 취소 / 남색 = 그 밖의 마감 D-n·접수 시작 D-n·내일 접수 시작! / 회색 = 접수 예정(일정 미확정)·접수 마감
  - [ ] 제목 Body/16 Bold 남색, 메타 「기관 · 지역 · 총 n호」 Caption/12 Medium, 접수 줄 「접수 2026.10.26 ~ 2026.10.28」 Caption/12 Regular(두 날짜 모두 연도). 간격 윗줄→제목 6, 제목→메타 4, 메타→접수 4
  - [ ] 스크랩 버튼과 오른쪽 여백(44)은 BE 스크랩 API가 생길 때까지 그리지 않는다
  - [ ] 검색 결과도 같은 카드(테두리 없는 모양 대신 흰 바탕 + 그림자), 검색어 강조 유지
  - [ ] 윗줄 글자·색 단위 테스트: 오늘, D-1, D-2, D-3, 접수 시작, 일정 없음, 취소, 마감
  - [ ] Figma 01-1·01-2·01-3·03-1과 웹 mock을 나란히 캡처, 1px 넘는 차이는 이유를 적는다

크기: 보통. 카드 한 개와 윗줄 계산 함수, 검색 화면 한 줄. 공고 목록 11/12 새 버전 6개 중 5번.

## 왜 필요한가

- 지금 카드는 외곽선 + 아래쪽 배지 줄이라, 11/12 시안(`2047:545` 등)의 「윗줄에 마감을 먼저 보는」 구조와 다르다. 사용자가 가장 먼저 봐야 할 마감·시작 정보를 맨 위 한 줄로 올린다.

## 할 일 — 파일 단위

- `frontend/src/features/announcements/receipt.ts`
  - 새 `getNoticeTopLine(notice, today)` → `{ text, tone }`(`tone`: `urgent` 빨강 / `normal` 남색 / `muted` 회색). 순서:
    1. 취소 → 「공고 취소」 urgent
    2. 접수 상태 `CLOSED` → 「접수 마감」 muted (마감 탭 카드)
    3. 지금 `getReceiptBadge` 결과로: 오늘 마감 → 「오늘 17:00 마감」/「오늘 마감」 urgent, 마감 D-n → n ≤ 2면 urgent 아니면 normal, 「내일 접수 시작!」·「접수 시작 D-n」 normal
    4. 그 밖에 접수 전(일정 미확정·유형별 상이 등) → 「접수 예정」 muted
    5. 그 밖에 접수 중(수시·마감일 없음) → 「접수 중」 normal (열린 질문 2)
  - 접수 줄 앞말: 카드는 「접수 …」. `getReceiptLine`은 공고 상세 요약·카카오 공유도 쓰므로 앞말만 고르는 선택 인자를 더하고, 상세·공유는 지금 「접수일 …」 그대로 둔다
  - 카드가 더 쓰지 않는 `getNoticeBadges`는 지운다(다른 사용처 없음). `getReceiptBadge`는 상세가 쓰므로 둔다. 선착순 칩은 카드가 `!canceled && firstComeFirstServed`로 직접 정한다
- `frontend/src/features/announcements/receipt.test.ts`: `getNoticeTopLine` 테스트(오늘, D-1, D-2, D-3, 접수 시작 D-n·내일, 일정 미확정, 취소, 마감), 접수 줄 앞말
- `frontend/src/features/announcements/components/AnnouncementCard.tsx`
  - 외곽선·`Badge` 줄을 빼고 흰 바탕 + `cardShadow`, 모서리 20, 여백 16
  - 윗줄(Caption/12 Bold, 색 = `statusError`/`textPrimary`/`textSecondary`) → 6 → 제목 → 4 → 메타 → 4 → 접수 줄
  - 선착순 공고는 윗줄 글자 옆 6에 작은 칩 「선착순」(결정 B, Figma 시안 `2093:899`): 바탕 `bgInfo`, Caption/11 Medium `textPrimary`, 여백 좌우 6·위아래 1, 모서리 4. 취소 공고에는 붙이지 않는다(지금 배지와 같음)
  - `isBorderless` prop 삭제. 누르면 `bgSubtle`은 그대로
- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`: `isBorderless` 빼기
- `frontend/src/features/announcements/types.ts`: 카드가 쓰던 `NoticeBadge` 중 `firstComeFirstServed`·`canceled`·`corrected`는 `getNoticeBadges`를 지우면 쓰이지 않아, 상세가 쓰는 접수 배지 종류만 남긴다

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test -- --ci`
- 웹 mock(`frontend-web-mock`, 375×812) → 접수 전·접수 중·접수 마감 탭과 검색 결과에서 윗줄 글자·색, 카드 모양, 검색어 강조
- Figma 01-1·01-2·01-3·03-1과 웹 mock 캡처를 나란히 사용자에게 전달하고 1px 넘는 차이를 결과 문서에 적는다
- Android 확인은 실제 폰이 adb에 연결돼 있어 하지 않는다(-711). 결과 문서에 적는다

## 하지 않을 것

- 스크랩 버튼·오른쪽 여백 44(BE 스크랩 API 이후)
- Figma에 숨겨진 단지 이미지(74×72)·조회수(데이터 없음·보류)
- 목록 카드 사이 간격·개수 줄 등 화면 바깥 배치(지금 그대로)
- 판정 배지(498에서 다시 정함)

## 열린 질문

1. ~~「선착순」「정정」 표시~~ → **결정(11/12): B안.** 「선착순」은 윗줄 옆 작은 칩(Figma `2093:796` 시안 비교). 「정정」은 상세 공고 정보 탭에 「정정 있음」이 있어 카드에서는 뺀다.
2. **날짜 없는 접수 중 공고.** 수시 접수처럼 마감일이 없는 접수 중 공고는 Figma에 예가 없어요. 추천: 윗줄 「접수 중」(남색). 다른 안: 윗줄을 그리지 않기.
