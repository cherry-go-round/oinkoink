# S15P31A303-486 — 확인 필요 조건을 사유별로 나눠 표시

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-486
- 브랜치: `fix/S15P31A303-486-condition-reason-display`
- 크기: 보통. FE 화면 동작만 바뀌고 API 계약은 그대로다.
- 완료 기준:
  - [x] -418과 범위를 나눈다: 최소 목록은 이 티켓에서 만들고, 나머지는 -418에 남긴다
  - [ ] `DIRECT_CHECK` 조건을 일반 조건 목록에서 뺀다
  - [ ] 「확인할 조건이 N개 있어요」와 단계 상태 개수에서 `DIRECT_CHECK`를 뺀다
  - [ ] 뺀 조건이 화면에서 사라지지 않고 「신청 전에 직접 확인하세요」 목록에 원문 보기와 함께 남는다
  - [ ] 남는 확인 필요는 명세 `reasonCode` 표의 사유별 문구를 쓴다. 모르는 코드는 「공고문 또는 기관 확인이 필요해요」로 보여 준다
  - [ ] `USER_UNKNOWN` 줄의 [입력하기]는 그대로 동작한다
  - [ ] 공주·익산·김제·든든주택에서 줄어든 개수를 앱으로 확인한다
  - [ ] labels 테스트를 추가한다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

A3가 조건마다 `reasonCode`를 주지만 FE는 `result`만 보고 문구를 고른다. 그래서 종합에서 빠져 결과에 영향이 없는 `DIRECT_CHECK` 조건까지 「확인 필요」로 세고, 「공고 문장을 자동으로 정리하지 못했어요」라고 안내한다. 11/06 측정에서 확인 필요 16개 중 12개가 `DIRECT_CHECK`였고, 「지원 가능」인 김제에도 확인 필요가 2개 보였다. 직접 확인 조건은 판정 할 일에서 분리하되 화면에는 남기고, 나머지는 실제 사유를 보여 준다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/labels.ts`
  - `isDirectCheckCondition`을 추가한다(`reasonCode === 'DIRECT_CHECK'`).
  - `getConditionReason`: `NEEDS_REVIEW`는 `checkGuide.text` → `reasonCode` 표 문구 → 「공고문 또는 기관 확인이 필요해요」 순서로 고른다. `DIRECT_CHECK`는 표에 문구가 없어 FE 문구를 둔다(열린 질문 3).
  - `getEligibilityStepCopy`: 개수와 상태에서 `DIRECT_CHECK`를 뺀다. 직접 확인 조건이 남아 있으면 「모든 조건을 충족했어요」를 쓰지 않는다(열린 질문 3).
  - `getDisplayComparison`을 추가한다. 직접 확인 줄과 비교 칸이 없는 줄은 비교값 대신 공고 원문을 보여 준다(개발 서버 확인에서 추가).
- `frontend/src/features/announcementDetail/components/eligibility/ConditionDetails.tsx`: 펼친 줄이 `getDisplayComparison`을 쓰게 한다.
- `frontend/src/features/announcementDetail/components/eligibility/EligibilityStep.tsx`: 일반 목록·충족 개수·빈 상태 판단에서 `DIRECT_CHECK`를 빼고, 아래 목록을 붙인다.
- `frontend/src/features/announcementDetail/components/eligibility/DirectCheckList.tsx`(새 파일): 「신청 전에 직접 확인하세요」 제목과 줄 목록. 줄은 기존 `ConditionRow`·`ConditionDetails`를 그대로 써서 공고 기준·안내·「공고문에서 보기」를 보여 준다.
- `frontend/src/features/announcementDetail/components/JourneyArea.tsx`: `RankStep`에 넘기는 `rankConditions`에서 `DIRECT_CHECK`를 뺀다. 그래야 순위 단계의 상태와 목록에도 섞이지 않는다.
- `frontend/src/features/announcementDetail/types.ts`: `reasonCode`의 「값 목록이 정해지면」 TODO 주석을 고친다.
- `frontend/src/features/announcementDetail/mocks.ts`: `DIRECT_CHECK` 줄과 사유별 `NEEDS_REVIEW` 줄을 넣어 mock 서버에서 볼 수 있게 한다.
- `frontend/src/features/announcementDetail/labels.test.ts`: 아래 검증의 문구·개수 사례를 추가한다.

## 검증 — 단계 → 확인 방법

- 타입·린트·테스트 → `frontend`에서 `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check`
- 사유 문구 → labels 테스트: 표의 코드별 문구, 모르는 코드, `reasonCode` null, `checkGuide.text` 우선
- 개수·상태 → labels 테스트: `DIRECT_CHECK`만 남은 `ELIGIBLE`은 할 일 0개·`done`이고 「모든 조건을 충족했어요」가 아니다. 다른 확인 필요가 섞이면 그 개수만 센다
- 직접 확인 목록 → mock 서버로 앱을 열어 목록 표시, 펼치기, 「공고문에서 보기」로 근거 시트가 열리는지 확인
- `USER_UNKNOWN` → 질문이 있는 줄에서 [입력하기]가 추가 질문 시트를 여는지 확인
- 실제 공고 → 개발 서버에서 공주·익산·김제·든든주택의 수정 전후 개수를 비교해 결과 문서에 적는다. 회원 프로필에 따라 측정값과 다를 수 있어 사용한 계정 조건을 함께 적는다

## 하지 않을 것

- 판정 결과 변경, BE·명세 변경
- 직접 확인 조건에 답하기(-485), 예·아니요 비교 문구(-482), 추출로 남은 4개 줄이기(-415·-412)
- Figma 시안과 그에 맞춘 목록 디자인, 히어로·유형 시트의 「지원 가능 · 확인할 사항 n건」, `check_guides[]` 연동(-418)
- 「확인 필요」 배지 이름 변경

## 열린 질문

1. -418과 범위: 결정됨. 이 티켓은 A3 `DIRECT_CHECK` 줄로 최소 목록을 만들고, -418은 Figma 시안, 시안에 맞춘 목록 정리, 「지원 가능 · 확인할 사항 n건」, 전용 API 연동을 맡는다.
2. 목록 위치: 결정됨. 1단계 「신청 자격」 안, 일반 조건 목록 아래에 둔다. 시안이 없어 기존 줄 모양을 그대로 쓴다. 순위 범위의 `DIRECT_CHECK`도 내 순위와 상관없이 이 목록에 모은다.
3. 문구: 결정됨. 아래 문구로 진행한다.
   - 직접 확인 줄 안내: 「해당하면 신청이 제한될 수 있어요. 앱에서는 판정하지 않으니 공고문에서 확인해 주세요.」
   - 직접 확인만 남았을 때 1단계 설명: 「자동으로 확인한 조건은 모두 충족했어요」
   - 직접 확인 줄과 근거 시트: 배지 없음. 목록 제목이 같은 뜻을 전하고, 「확인 필요」 줄과 구분된다
   - 남은 `NEEDS_REVIEW` 줄 배지: 「확인 필요」 유지. 「판정 못 함」을 화면에서 검토했지만 표현이 강해 쓰지 않는다(11/06 사용자 결정)
