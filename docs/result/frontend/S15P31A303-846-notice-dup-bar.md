# S15P31A303-846 — 공고 상세 내 분석 중복신청 안내를 신청 관리 줄 모양으로 바꾸기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-846
- 브랜치: `feat/S15P31A303-846-notice-dup-bar` (`origin/develop` 934450ee에서 땄다)
- 계획서: [S15P31A303-846-notice-dup-bar.md](../../plan/frontend/S15P31A303-846-notice-dup-bar.md)
- 한 줄 요약: 내 분석 「중복신청 안내」의 하늘색 상자를 신청 관리 카드와 같은 빨간 줄로 바꾸고, 누르면 같은 중복신청 안내 바텀시트를 이 공고 기준 문장으로 연다(Figma 05-1 A안 확정 `2926:1942`).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `multipleApplication/cardBar.ts` | 공고 상세 줄 문장 `getNoticePlaceBarText`, 줄 목록 `listNoticePlaceBars`(같은 문장은 하나), 시트 내용 `getNoticeSheetContent`에 자리(`'card' \| 'notice'`) |
| `multipleApplication/cardBar.test.ts` | 공고 상세 줄·시트 테스트 10개 |
| `multipleApplication/hooks/useMultipleApplicationNotices.ts` | `useNoticeLines` → `useNoticeBars`(B14 원본 + 줄 문장, 같은 쿼리 키) |
| `multipleApplication/components/MultipleApplicationNoticeBar.tsx` | 줄 글자를 바깥에서 받는 `message`, `status`는 선택 |
| `multipleApplication/components/NoticeMultipleApplicationSection.tsx` | 「중복신청 안내」 아래 빨간 줄(사이 8). 3줄 이상이면 2줄 + 「외 n건 더 보기」는 그대로 |
| `multipleApplication/components/MultipleApplicationNoticeSheet.tsx` | 문장 자리 `place`(기본 카드) |
| `noticeDetail/hooks/useNoticeMultipleApplication.tsx` | 줄을 누르면 시트(`place="notice"`), 「공고문에서 확인하기 ›」는 근거(A8 `DUPLICATE_RESTRICTION`)를 연다. `sheet`를 돌려준다 |
| `noticeDetail/screens/NoticeDetailScreen.tsx` | `multipleApplication.sheet`를 화면 맨 아래에 그린다 |
| `multipleApplication/components/MultipleApplicationNoticeRow.tsx` | 지움(하늘색 상자, 이제 쓰는 곳 없음) |

## 3. 코드

- **신청 관리 부품을 그대로.** 빨간 줄(`MultipleApplicationNoticeBar`)과 시트(`MultipleApplicationNoticeSheet`)를 같이 쓰고, 문장만 자리에 따라 다르게 만든다. 카드는 그 기록이 주어(「서류를 내면 다른 공고에 신청할 수 없어요」), 공고 상세는 이 공고가 주어(「다른 공고에 서류를 내면 이 공고에 신청할 수 없어요」)다. 카드 문장은 그대로다.
- **시트 문장(이 공고 기준).** 막히는 때는 조항이 있는 다른 공고 이름으로 쓴다(❎ 「제주 청년 매입임대에 서류 제출 후 · 이 공고에 신청할 수 없어요」 → ✅ 「12월 14일 당첨자 발표 후 · 다시 신청할 수 있어요」). 경우별 문장이 없는 안내는 기존 공고 상세 문장(B14 `notice` 자리)을 본문으로 쓴다.
- **상태 확인 줄은 숨김(열린 질문 1).** 신청 관리 카드와 같다(11/15 결정). 상태 등록은 신청 관리·공고 상세 신청 기록 칩이 맡는다.
- **같은 문장은 한 줄(구현 중 추가 결정).** 이 공고를 막는 기록이 여럿이면 문장이 겹쳐서, 같은 문장은 BE 순서의 첫 줄만 남기고 시트도 그 안내로 연다.
- **원본 안내.** 시트가 원본(`MultipleApplicationNotice`)을 써서 훅이 꼬리표 줄 대신 원본 + 줄 문장을 돌려준다. 같은 B14 쿼리라 요청은 늘지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 112개 묶음 1248개 통과(`cardBar.test.ts`에 10개 추가) |
| 웹 목(8087) 「중복신청 모음」 + 서울 청년 매입임대 내 분석 | 빨간 줄 5개(지금 신청 불가·막힐 수 있음·함께 신청 불가·서류를 내면 막힘·막힐 수 있음), 같은 문장 4줄 → 1줄. 하늘색 상자·꼬리표 없음 |
| 웹 목 줄 누름 | 「서류 제출 전에 확인해 주세요」 시트(❎ 제주 청년 매입임대에 서류 제출 후 · 이 공고에 신청할 수 없어요 → ✅ 12월 14일 당첨자 발표 후) |
| 웹 목 「공고문에서 확인하기 ›」 | 공고문 뷰어 8쪽 + 근거 「다른 공고 신청 안내」 |

- 생략·실행 불가 항목과 이유
  - 실기기(안드로이드) 확인은 하지 않았다
- 최신 기준 브랜치 반영 여부: `origin/develop` 934450ee 위에서 작업했다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - 내 분석 세션(-802)이 같은 화면을 새 시안으로 바꾸는 중이다. 머지 순서에 따라 `NoticeDetailScreen`·중복신청 부품에서 충돌할 수 있다
  - `openApplicationStatusEdit`(「상태 등록하기」 이동)는 이제 화면에서 쓰지 않는다(신청 관리 테스트 mock만 남음). 정리는 따로
- 전달 상태: 커밋·push·MR 전
