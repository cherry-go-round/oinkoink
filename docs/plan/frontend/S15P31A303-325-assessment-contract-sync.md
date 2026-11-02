# S15P31A303-325 — 판정 응답 타입을 실제 BE 응답에 맞추기 (후속)

## 티켓·완료 기준

- 티켓: [S15P31A303-325](https://ssafy.atlassian.net/browse/S15P31A303-325) (진행 중. 1차 연동은 머지됨)
- 브랜치: `fix/S15P31A303-325-assessment-contract-sync` (origin/develop `b584f62`에서 분리)
- 이번 범위의 완료 기준:
  - [ ] A1·A3 FE 타입이 개발 서버 OpenAPI(A1)·BE 코드(A3, -251)의 필드·null 여부와 같다
  - [ ] FAILED 화면이 `failureReason`으로 공고 분석 실패와 판정 요청 실패를 다르게 보인다
- 크기: 보통. 타입 정리 + 실패 화면 문구·버튼 분기.

## 왜 필요한가

11/02 개발 서버에 A1·A2가 배포되고 A3(-251)가 develop에 머지됐다. 실제 응답과 FE 타입을 대조하니 세 가지가 어긋난다.

1. A1 `failureReason`(`ANALYSIS_FAILED`·`REQUEST_FAILED`, -355)이 FE 타입에 없다.
2. 그래서 FAILED 화면이 원인과 상관없이 "잠시 후 다시 시도" + '다시 시도'만 보인다. 공고 분석 실패는 다시 시도해도 같은 결과다.
3. A3 `basis.noticeDate`·`basis.profileUpdatedAt`·`conditions[].itemCode`·`postApplyConditions[].itemCode`는 BE에서 null일 수 있는데 FE 타입은 항상 문자열이다(지금 화면 코드는 null에도 안전하다).

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/types.ts`: `AnalysisResponse.failureReason` 추가, A3 null 가능 칸 4개를 `string | null`로.
- `frontend/src/features/announcementDetail/labels.ts`: `getHeroCopy` FAILED를 원인별로 나눈다.
  - `REQUEST_FAILED`(또는 null): 지금 문구 "이 공고를 분석하지 못했어요 / 잠시 후 다시 시도해 주세요"
  - `ANALYSIS_FAILED`: "이 공고를 분석하지 못했어요 / 공고 원문에서 직접 확인해 주세요"
- `frontend/src/features/announcementDetail/components/AnalysisStatePanel.tsx`: FAILED에서 `ANALYSIS_FAILED`면 '다시 시도' 대신 '공고 원문 보기'(분석 미지원과 같은 버튼). 이전 결과 흐리게 보이기는 그대로.
- `frontend/src/features/announcementDetail/mocks.ts`: 시나리오 '분석 실패'에 `failureReason: 'REQUEST_FAILED'`, 공고 분석 실패 시나리오 하나 추가. 다른 시나리오는 `failureReason: null`.
- `frontend/src/features/announcementDetail/components/MockScenarioSwitcher.tsx`: 새 시나리오 칩(필요하면).
- 결과 문서: `docs/result/frontend/S15P31A303-325-assessment-contract-sync.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`.
- 에뮬레이터(mock) → '분석 실패'(요청 실패)는 지금처럼 다시 시도, 새 '공고 분석 실패'는 원문 보기 버튼과 바뀐 문구.

## 하지 않을 것

- 실제 서버 호출 확인: 로그인 토큰을 앱에 넣는 경로와 실제 공고 ID(+ 판정 가능한 회원·프로필)가 아직 없고, A3는 개발 서버에 배포 전이다. develop에 로그인(-193)이 들어왔으니 다음 단계에서 그 토큰으로 확인한다.
- 공고 목록 카드의 `failureReason` 표시(327, 판정 배지 보류).

## 열린 질문

- 공고 분석 실패 문구·버튼은 Figma에 따로 없어 위 문구로 둔다. 다른 문구가 정해져 있으면 알려 주세요.
