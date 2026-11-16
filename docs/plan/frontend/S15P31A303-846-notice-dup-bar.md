# S15P31A303-846 — 공고 상세 내 분석 중복신청 안내를 신청 관리 줄 모양으로 바꾸기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-846
- 브랜치: `feat/S15P31A303-846-notice-dup-bar` (`origin/develop` 934450ee에서 땄다)
- 완료 기준:
  - [ ] 내 분석 「중복신청 안내」의 줄을 신청 관리 카드와 같은 빨간 줄(`MultipleApplicationNoticeBar` 모양)로 그린다. 하늘색 상자·꼬리표·글자 링크는 없앤다
  - [ ] 줄 문장은 공고 상세에 맞는 짧은 한 줄이다(이 공고가 주어)
  - [ ] 줄을 누르면 중복신청 안내 바텀시트(`MultipleApplicationNoticeSheet`)가 열린다. 시트 문장은 이 공고 기준이고, 「공고문에서 확인하기 ›」는 근거를 연다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

같은 중복신청 안내가 신청 관리 카드에서는 빨간 한 줄 + 바텀시트(-795), 공고 상세 내 분석에서는 하늘색 상자 + 꼬리표 + 긴 문장 + 글자 링크 두 개라 모양과 읽는 법이 다르다. 11/16 비교 시안에서 「신청 관리와 똑같이」(A안)로 정했다.

디자인: Figma 05-1 「NTC-04-1 공고 상세 · 내 분석 · 중복신청 안내를 신청 관리 줄 모양으로 · A안 확정 (11/16)」(`2926:1942`).

## 할 일 — 파일 단위

자료

- B14 응답을 지금은 `useNoticeLines`가 꼬리표·긴 문장 줄(`MultipleApplicationNoticeLine`)로만 바꿔 준다. 시트는 원본 안내(`MultipleApplicationNotice`)가 필요해서, `hooks/useMultipleApplicationNotices.ts`에 공고 상세 줄(`useNoticeBars(noticeId)`: 원본 + 줄 문장)을 더한다. 같은 쿼리 키라 요청은 늘지 않는다

문장(순수 함수 + 테스트)

- `multipleApplication/cardBar.ts`
  - 공고 상세 줄 문장 `getNoticePlaceBarText(notice)`. 카드 문장(기록이 주어)과 달리 이 공고가 주어다. 경우별 문장(열린 질문 2)이 없으면 지금 공고 상세 문장(`getNoticeLine(notice, 'notice')`)을 쓰고, 그것도 없으면 줄을 숨긴다
  - 시트 내용 `getNoticeSheetContent`에 자리(`'card' | 'notice'`)를 받게 해 공고 상세에서는 막히는 때·다시 신청할 수 있는 때를 이 공고 기준으로 쓴다(예: ❎ 「경기 청년 매입임대 2차에 서류 제출 후 · 이 공고에 신청할 수 없어요」 → ✅ 「12월 14일 당첨자 발표 후 · 다시 신청할 수 있어요」). 카드 쪽 문장은 그대로
- `cardBar.test.ts`: 공고 상세 줄 문장·시트 내용 경우를 더한다

화면

- `components/MultipleApplicationNoticeBar.tsx`: 지금은 카드용(`bar` + 기록 `status`로 문장을 만든다). 문장을 바깥에서 받을 수 있게 `message`를 받고, 카드는 지금처럼 쓴다
- `components/NoticeMultipleApplicationSection.tsx`: 「중복신청 안내」 제목 아래 줄마다 `MultipleApplicationNoticeBar`. 줄 사이 8. 3줄 이상이면 2줄 + 「외 n건 더 보기」는 그대로
- `noticeDetail/hooks/useNoticeMultipleApplication.tsx`: 줄을 누르면 `MultipleApplicationNoticeSheet`(자리 `'notice'`)를 열고, 「공고문에서 확인하기 ›」는 지금 「공고문 안내 보기」처럼 근거 시트(A8 `DUPLICATE_RESTRICTION`)를 연다
- `components/MultipleApplicationNoticeRow.tsx`: 카드도 공고 상세도 쓰지 않게 되면 지운다(다른 곳이 쓰면 남긴다)

## 검증 — 단계 → 확인 방법

- 문장 → `cardBar.test.ts`(공고 상세 줄·시트 경우)
- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 목 → 공고 상세 내 분석의 빨간 줄, 누르면 시트, 「공고문에서 확인하기 ›」 → 근거 시트. 신청 관리 카드 줄·시트는 그대로인지

## 하지 않을 것

- 중복신청 안내의 자리 옮기기(-802 내 분석 새 시안이 분홍 결과 카드 아래로 올리는 안을 검토 중. 이 티켓은 지금 자리에서 모양만 바꾼다)
- B14·B15 API 바꾸기
- 신청 관리 카드 줄·시트 문장 바꾸기

## 위험

- 내 분석 세션(-802)이 같은 화면(`NoticeDetailScreen`, 중복신청 영역)을 새 시안으로 바꾸는 중이라 머지 순서에 따라 충돌이 날 수 있다. 이 티켓은 중복신청 부품 안에서만 바꿔 충돌 범위를 줄인다

## 구현 중 추가 결정(11/16)

- 이 공고를 막는 기록이 여럿이면 줄 문장이 겹친다(목 「중복신청 모음」에서 「지금은 이 공고에 신청할 수 없어요」 4줄). **같은 문장은 첫 줄 하나만** 남기고 시트는 그 첫 안내로 연다(`listNoticePlaceBars`)

## 열린 질문

아래 두 가지는 11/16 사용자가 제안대로 정했다.

1. **상태 확인 줄(`STATUS_CHECK`)**: 신청 관리 카드는 상태 확인 안내를 줄로 보이지 않는다(11/15 결정: 같은 카드의 「진행 단계 알려 주기」가 이미 묻는다). 공고 상세도 똑같이 숨길까요, 빨간 줄로 보이고 누르면 시트(「상태 등록하기」 없이)로 할까요? 제안: **숨긴다**(신청 관리와 똑같이). 상태 등록은 신청 관리·공고 상세 신청 기록 칩이 맡는다
2. **줄 문장(이 공고가 주어, 한 줄 목표)**: 제안
   - 서류를 내면 막힘(`WILL_RESTRICT`): 「다른 공고에 서류를 내면 이 공고에 신청할 수 없어요」
   - 막힐 수 있음(`MAY_RESTRICT`): 「다른 공고에 서류를 내면 이 공고 신청이 막힐 수 있어요」
   - 지금 막힘(`RESTRICTED`): 「지금은 이 공고에 신청할 수 없어요」
   - 지금 막힐 수 있음(`MAY_BE_RESTRICTED`): 「지금은 이 공고 신청이 막힐 수 있어요」
   - 공고일이 같은 같은 상품(`SAME_NOTICE_DATE`): 「함께 신청할 수 없는 공고가 있어요」(카드와 같음)
   - 그 밖(예비 지위·입주 대기 등): 지금 공고 상세 문장 그대로(길면 두 줄)
