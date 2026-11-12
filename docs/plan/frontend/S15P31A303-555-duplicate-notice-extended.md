# S15P31A303-555 — 중복신청 안내 확장 문형 API 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-555
- 브랜치: `feat/S15P31A303-555-duplicate-notice-extended` (origin/develop `7c1498b0`(-556 머지 포함)에서 분리, worktree `.claude/worktrees/S15P31A303-555`)
- 크기: 보통. FE 문장 생성 규칙과 버튼 연결이 바뀌고, API 계약은 그대로다.
- 완료 기준:
  - [ ] 같은 공고일·같은 상품 신청 제한 안내가 실제 데이터로 보인다
  - [ ] 건설형 예비 지위 교체 안내가 카드와 공고 상세에 실제 데이터로 보인다
  - [ ] 실제 입주에 따른 대기명부 안내가 카드에 실제 데이터로 보인다
  - [ ] -333 표시 규칙(정렬·「외 n건」·모르는 코드 숨김)이 깨지지 않는다

## 왜 필요한가

BE는 -311·-312·-380·-612로 `SAME_NOTICE_DATE`·`RESERVE_REPLACED`·`MOVE_IN_CLEAR` 안내를 이미 내려 주지만, FE `wording.ts`가 `DOC_SUBMITTED`·`RESERVE_HOLD`만 그려서(-333 범위 제한) 이 안내들이 화면에 나오지 않는다. 명세 「중복신청 안내의 문형 코드」대로 문장을 만들고, 상태 확인 문형은 그 기록의 07-6 상태 변경(B4)으로 잇는다.

## 그릴 안내 — 문형 → 자리·문장(초안)

명세 예문을 바탕으로 하고 최종 카피는 열린 질문 1에서 정한다. 이름 필드가 `null`이면 그 줄을 숨긴다. 이름 뒤 조사는 「공고와」처럼 받침과 상관없는 말로 붙인다.

> 구현 중 변경(11/10): -333 문장과 맞춰 「」를 쓰지 않는다. 실데이터에서 BE가 짧은 이름 대신 원문 제목(「…모집 공고」)을 줘 「공고 공고와」가 되어, 「공고」를 빼고 이름의 마지막 한글 받침으로 와·과를 고른다(예: 「경기 행복주택과」, 「○○ 예비로」).

| 제한 코드 · 문형 | 자리 | 꼬리표 | 문장 초안 | 버튼 |
| --- | --- | --- | --- | --- |
| `SAME_NOTICE_DATE` · `RESTRICTED` | 02 | 지금 신청 불가 | 「{recordNoticeName}」 공고와 공고일이 같은 같은 상품이라 이 공고는 함께 신청할 수 없어요 | 없음 |
| 〃 | 카드 | 다른 공고 신청 불가 | 공고일이 같은 같은 상품 공고에는 함께 신청할 수 없어요 | 없음 |
| `SAME_NOTICE_DATE` · `MAY_BE_RESTRICTED` | 02·카드 | 위와 같음 | 위 문장의 「~수 없어요」를 「~제한될 수 있어요」로 | 없음 |
| `SAME_NOTICE_DATE` · `STATUS_UNKNOWN` | 02·카드 | 상태 확인 | 「{recordNoticeName}」 신청이 진행 중이라면 공고일이 같은 같은 상품 공고는 함께 신청할 수 없을 수 있어요 (카드는 이름 없이) | 상태 |
| `RESERVE_REPLACED` · `RESERVE_MAY_BE_REPLACED` | 카드 | 상태 확인 | 「{counterpartNoticeName}」 공고 예비로 이 공고의 예비 지위가 없어졌을 수 있어요 | 상태 |
| `RESERVE_REPLACED` · `RESERVE_ONE_OF_TWO` | 카드 | 상태 확인 | 「{counterpartNoticeName}」 공고와 둘 중 한 곳만 예비 지위가 남을 수 있어요 | 상태 |
| `RESERVE_REPLACED` · `RESERVE_FUTURE_MAY_BE_REPLACED` | 02 | 앞으로 영향 | 이 공고에서 예비로 선정되면 「{affectedNoticeName}」의 예비 지위가 없어질 수 있어요 | 없음 |
| `RESERVE_REPLACED` · `RESERVE_FUTURE_ONE_OF_TWO` | 02 | 앞으로 영향 | 이 공고에서 예비로 선정되면 「{recordNoticeName}」 공고와 이 공고 중 한 곳의 예비 지위가 없어질 수 있어요 | 없음 |
| `MOVE_IN_CLEAR` · `MOVE_IN_WILL_CLEAR` | 카드 | 상태 확인 | 「{counterpartNoticeName}」에 입주하면 이 공고의 대기명부에서 빠져요 | 상태 |
| `MOVE_IN_CLEAR` · `MOVE_IN_MAY_CLEAR` | 카드 | 상태 확인 | 「{counterpartNoticeName}」에 입주하면 이 공고의 대기명부에서 빠질 수 있어요 | 상태 |

- 위 표에 없는 제한 코드·문형 조합, 자리가 맞지 않는 조합(예: 카드에 온 `RESERVE_FUTURE_*`)은 지금처럼 그 줄만 숨긴다.
- `regionCheckRequired`는 기존처럼 「· 적용 지역을 확인해 주세요」를 덧붙인다. 범위 줄은 `sameTypeNames`가 빈 배열이라 나오지 않는다.

## 할 일 — 파일 단위

- `frontend/src/features/multipleApplication/wording.ts`: `SHOWN_RESTRICTION_CODES` 게이트를 5개 제한 코드로 넓히고, 위 표의 문장을 제한 코드별 함수로 나눠 만든다. `APPLICATION_RECORD_END`·`STATUS_END`처럼 「~까지」가 없는 안내도 그린다. 상태 확인 문형의 버튼을 정한다. 머리 주석의 -333 범위 설명을 고친다.
- `frontend/src/features/multipleApplication/types.ts`: 버튼 종류에 상태 확인을 더할 경우(열린 질문 2) `MultipleApplicationNoticeAction`을 넓힌다. `restrictionCode` 주석을 맞춘다.
- `frontend/src/features/multipleApplication/components/MultipleApplicationNoticeRow.tsx`: 열린 질문 2 결과에 따라 버튼 글자를 더한다. 이동은 기존 `openApplicationDetail`(07-6, 상태 수정 카드 → B4)을 그대로 쓴다.
- `frontend/src/features/multipleApplication/mocks.ts`: 「숨어야 하는 안내」의 `SAME_NOTICE_DATE`를 보이는 시나리오로 바꾸고, 모음(07 칩 「중복신청 모음」)에 예비 교체 2종·입주 대기명부 2종, B14에 `RESERVE_FUTURE_*` 2종을 더한다. 모르는 문형 숨김 시나리오는 남긴다.
- `frontend/src/features/multipleApplication/wording.test.ts`, `mocks.test.ts`, `frontend/src/features/home/api.applications.test.ts`: 「-555 코드는 숨긴다」 기대를 문장 기대로 바꾸고, 새 문형·이름 `null`·자리 불일치·모르는 문형 테스트를 더한다.
- `frontend/src/features/applicationRecord/hooks/useApplicationRecordFlow.ts`: 신청 기록 등록 뒤 B15 키(`multipleApplicationKeys.applications()`)도 무효화한다. 지금은 등록 뒤 07로 갈 때의 focus 재조회(`useRefetchOnFocus`)에만 기대고 있어, 이동 대상이 바뀌면 새 기록으로 생긴 짝 안내(예비 교체·같은 공고일)가 늦게 붙을 수 있고 도착 순간 이전 안내가 잠깐 보인다(-333 결과의 남은 빈틈).

## 검증 — 단계 → 확인 방법

- 단위 → `frontend`에서 `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check`
- mock 화면 → mock 서버로 앱을 열어 07 「중복신청 모음」 카드와 02에서 새 문형 줄·꼬리표·버튼, 3줄 이상 「외 n건」, 모르는 문형 숨김 확인. 「상태 확인」 버튼 → 07-6 상태 메뉴가 열리는지 확인
- 실데이터 → 개발 서버 B14·B15·B1 응답 원본을 받아 화면 줄과 필드 하나씩 대조(`counterpart*`·`record*`·`affected*`·`wording`). 데이터 마련 방법은 열린 질문 3
- 등록 뒤 갱신 → 새 기록 등록 직후 07로 돌아왔을 때 B15가 다시 불리는지 네트워크 요청으로 확인

## 하지 않을 것

- BE 규칙·응답 필드 변경, `docs/api` 명세 변경(계약 그대로)
- 안내 줄 디자인(색·배치) 변경, 「제한 내용 확인」 근거 시트 변경
- 상태 자동 변경. 버튼은 07-6으로 보내기만 한다
- -333에서 넘긴 B14 「먼저 신청한 공고에도 신청 불가가 뜨는 문제」(①, BE 담당과 사용자 논의 건)
- 기획서(Notion DUP) 수정

## 열린 질문

1. ~~문장 초안~~ → 결정(11/10): 초안대로 쓴다. 카드의 `SAME_NOTICE_DATE`는 이름 없이 쓰고, 화면에서 이상하면 BE에 상대 공고 이름을 요청한다.
2. ~~버튼 글자~~ → 결정(11/10): 새 글자 「상태 확인하기 ›」를 만든다. 예비 교체(`RESERVE_MAY_BE_REPLACED`·`RESERVE_ONE_OF_TWO`)·입주 대기명부(`MOVE_IN_*`)에 쓴다. 상태를 모르는 `SAME_NOTICE_DATE`·`STATUS_UNKNOWN`은 기존 「상태 등록하기 ›」다. 이동은 둘 다 07-6 상태 메뉴로 같다.
3. ~~실데이터 확인 방법~~ → 결정(11/10): 개발 DB 조회 결과 건설형 공고 대부분에 `RESERVE_REPLACED`·`MOVE_IN_CLEAR`가 검증·근거와 함께 있다. DB는 고치지 않고 qx05로 앱에서 기록을 등록해 시나리오를 하나씩 만들고, 확인 뒤 기록을 지우고 다음 시나리오로 간다(같은 계정에 섞으면 카드 첫 줄이 서로 가린다). 구현과 병행한다.
   - 예비 교체: 행복 `N-LH-2015122300020958`(10.27)·`…20960`(10.28) 둘 다 예비 → `…20958` 카드, 행복 `…20995` 02
   - 둘 중 한 곳: 국민 `…21026`·`…21031`(둘 다 11.05) 예비 → 두 카드, 국민 `…20973` 02
   - 입주 대기명부: 국민 `N-282-LH03` 계약 완료 + 국민 `…20932` 예비 → `…20932` 카드
   - `SAME_NOTICE_DATE` 조항·원문 충돌 조항 유무는 아직 조회하지 않았다. 없으면 같은 공고일 안내와 `MOVE_IN_MAY_CLEAR`는 mock 확인까지만 하고 결과 문서에 미충족으로 남긴다. 세 안내 모두 근거 조항(`SAME_NOTICE_DATE`·`RESERVE_REPLACED`·`MOVE_IN_CLEAR`)이 검증 통과된 공고와 짝이 되는 신청 기록이 있어야 나온다. 추천: 개발 서버에서 조항이 있는 공고를 먼저 찾고, QA 계정으로 앱에서 기록을 등록(B8)해 짝을 만든다. 조항 있는 공고가 없으면 완료 기준 1~3은 mock 확인까지만 하고 결과 문서에 미충족으로 남긴다.
