# S15P31A303-486 — 확인 필요 조건을 사유별로 나눠 표시

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-486
- 브랜치: `fix/S15P31A303-486-condition-reason-display`
- 계획서: [S15P31A303-486-condition-reason-display.md](../../plan/frontend/S15P31A303-486-condition-reason-display.md)
- 한 줄 요약: `DIRECT_CHECK` 조건을 「확인 필요」 개수에서 빼 「신청 전에 직접 확인하세요」 목록으로 옮기고, 남은 확인 필요는 `reasonCode`별 문구로 보여 준다.

## 2. 구조

- `frontend/src/features/announcementDetail/labels.ts`: 사유 문구 표, `isDirectCheckCondition`, `getDisplayComparison`, 1단계 개수·설명 변경
- `frontend/src/features/announcementDetail/components/eligibility/DirectCheckList.tsx`: 새 직접 확인 목록
- `frontend/src/features/announcementDetail/components/eligibility/ConditionDetails.tsx`: 비교값을 믿을 수 없는 줄은 공고 원문 표시
- `frontend/src/features/announcementDetail/components/eligibility/EligibilityStep.tsx`: 일반 목록과 직접 확인 목록 분리
- `frontend/src/features/announcementDetail/components/JourneyArea.tsx`: 순위 단계에 넘기는 조건에서 `DIRECT_CHECK` 제외
- `frontend/src/features/announcementDetail/types.ts`: `reasonCode` 주석 정리
- `frontend/src/features/announcementDetail/mocks.ts`: `DIRECT_CHECK`(공통·순위)와 `REF_UNRESOLVED` 줄 추가
- `frontend/src/features/announcementDetail/labels.test.ts`: 사유 문구·개수·상태 테스트 추가

## 3. 코드

- `DIRECT_CHECK`는 `reasonCode`로 가른다. develop의 A1·A3에는 `directChecks` 같은 별도 칸이 없어서다.
- `getConditionReason`의 `NEEDS_REVIEW`는 `checkGuide.text` → 명세 표 문구 → 「공고문 또는 기관 확인이 필요해요」 순서로 고른다. 질문 도움말이 더 구체적이라 기존 우선순위를 유지했다.
- `getEligibilityStepCopy`는 직접 확인 조건을 받아도 할 일로 세지 않는다. 다만 직접 확인이 남아 있으면 「모든 조건을 충족했어요」 대신 「자동으로 확인한 조건은 모두 충족했어요」를 쓴다. 개수만 빼면 확인할 조건이 남았는데도 다 끝난 것처럼 보이기 때문이다.
- `EligibilityStep`은 공통 조건과 모든 범위의 직접 확인 조건을 함께 넘겨, 순위 범위의 직접 확인도 1단계 설명에 반영한다. `hasNotMet`은 직접 확인 조건이 `NEEDS_REVIEW`라 영향을 받지 않는다.
- 목록 줄은 기존 `ConditionRow`·`ConditionDetails`를 그대로 쓴다. 디자인은 -418 시안에서 정한다.
- 「확인 필요」와 「직접 확인」 배지는 둘 다 공고문을 보라는 말로 읽혀 구분이 어려웠다. 그래서 직접 확인 줄과 그 근거 시트에는 배지를 달지 않고, 안내 문구는 왜 봐야 하는지 드러나게 「해당하면 신청이 제한될 수 있어요…」로 바꿨다. 남은 줄의 「확인 필요」 배지는 유지한다. 「판정 못 함」도 화면에서 봤지만 표현이 강해 쓰지 않기로 했다.
- `getDisplayComparison`은 직접 확인 줄과 `comparison.field`가 null인 줄의 비교값을 쓰지 않는다. 개발 서버에서 직접 확인 규칙은 「적발 4년 미경과 시 선정 불가」처럼 해당하면 막는 규칙인데 비교값 `== true`가 「있어야 해요」로 나와 뜻이 반대가 됐다. `UNSUPPORTED` 줄은 칸 없는 비교가 「예」로 나왔다. 두 경우 모두 공고 원문을 보여 준다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend`) | 성공 |
| `npm run lint` (`frontend`) | 성공 |
| `npm test` (`frontend`) | 성공. 33개 스위트, 500개 테스트. 최신 develop rebase 뒤 실행 |
| `npm run format:check` (`frontend`) | 성공 |
| mock 서버, 375px, 공고 상세(표기 변경 전) | 일반 목록에 확인 필요 2개, 설명 「확인할 조건이 2개 있어요」. 「신청 전에 직접 확인하세요」에 공통·순위 직접 확인 2개. 순위 단계에는 직접 확인 줄이 없음 |
| mock 서버, 줄 펼치기(표기 변경 전) | `REF_UNRESOLVED`는 표 문구, 직접 확인 줄은 전용 안내 표시. 옛 문구 「자동으로 정리하지 못했어요」 없음 |
| mock 서버, 「공고문에서 보기」 | 직접 확인 줄에서 근거 시트가 열림(화면 내용으로 「국적」·「근거 1 / 1」 확인). 콘솔 오류 없음 |

개발 서버, qx05 계정, 공고별 처음 열리는 유형 기준(11/06 웹, CORS 프록시 사용). 「수정 전」은 수정 후 두 값을 더해 계산한 값이다.

| 공고 | 수정 전 확인 필요 | 수정 후 확인 필요 | 직접 확인 |
| --- | --- | --- | --- |
| 공주 덕성그린시티빌·신한1차 | 2 | 0 | 2 |
| 익산 한스빌 | 3 | 1 | 2 |
| 인천논현2단지 | 4 | 2 | 2 |
| 전북 일반 매입임대 | 1 | 0 | 1 |
| 제주 청년 매입임대 | 2 | 0 | 2 |
| [QA] 공고 17 | 1 | 1 | 0 |
| 정선사북, [QA] 공고 7·13, 청년 전세임대 | 0 | 0 | 0 |

- 표기 변경 뒤 인천논현2단지를 다시 열어 「확인 필요」 2줄, 배지 없는 직접 확인 2줄, 새 안내 문구, 배지 없는 근거 시트를 확인했다. 줄 펼치기와 링크는 페이지 스크립트로 눌렀다.
- 남은 확인 필요 4줄(익산 1, 인천 2, [QA] 공고 17 1)은 모두 「이 조건은 자동으로 확인하지 못했어요」로 나왔다. 익산은 응답에서 `UNSUPPORTED`를 확인했고, 나머지는 문구로만 확인했다.
- 익산 직접 확인 줄과 `UNSUPPORTED` 줄은 수정 후 공고 원문으로 나오는 것을 확인했다.
- 생략·실행 불가 항목과 이유:
  - 김제·든든주택은 qx05의 접수 전·중·마감 목록에 없어 확인하지 못했다.
  - `REF_UNRESOLVED`·`CLAUSE_UNCERTAIN` 문구는 위 공고의 기본 유형에서 나오지 않아 실서버 화면으로 보지 못했다. `REF_UNRESOLVED`는 mock으로, 두 코드 모두 테스트로 확인했다.
  - 직접 확인만 남은 「자동으로 확인한 조건은 모두 충족했어요」는 qx05에 해당 공고가 없어 테스트로만 확인했다.
  - `USER_UNKNOWN`의 [입력하기]는 mock과 위 공고에 해당 줄이 없어 화면으로 확인하지 않았다. 입력 줄 분기 코드는 그대로이고, `isDirectCheckCondition` false·`hasInputQuestions` true를 테스트로 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `f9c838e`로 rebase했다. -479와 `labels.test.ts`에서 충돌이 나 양쪽 테스트를 모두 남겼다. 타입·린트·테스트·포맷은 rebase 뒤 다시 실행했다. 위 mock·개발 서버 화면 확인은 rebase 전 결과다.

## 5. 남은 것·위험

- 미충족 완료 기준: 김제·든든주택의 줄어든 개수 앱 확인(qx05 목록에 없음), 리뷰와 develop Merge
- 남은 작업·위험:
  - 순위 범위 직접 확인은 내 순위와 상관없이 모두 보인다. 조사한 공고에서는 순위 범위 직접 확인 줄을 보지 못했다.
  - 일부 직접 확인 줄의 공고 기준은 「12. 공통 유의사항 - 신청방법」처럼 항목 제목만 나온다. 추출된 `sourceLabel` 그대로이고, 내용은 「공고문에서 보기」로 확인한다.
  - 히어로·유형 요약의 「지원 가능」 단독 표기는 -418에서 다룬다.
- 전달 상태: 커밋·push 완료, MR은 사용자가 생성, 미머지
