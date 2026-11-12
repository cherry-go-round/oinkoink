# S15P31A303-650 — [FE][APP·PRE] 신청 상세에서 서류 체크 진입 경로 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-650](https://ssafy.atlassian.net/browse/S15P31A303-650)
- 브랜치: `feat/S15P31A303-650-document-entry` (`origin/develop` afb3459에서 분리)
- 완료 기준:
  - [ ] 당첨·예비·계약 단계 기록의 상세에서 서류 체크로 들어갈 수 있다
  - [ ] 서류 제출 단계의 기존 「서류 준비 n / m」 진입은 그대로 동작한다
  - [ ] 진입 위치가 Figma에 반영되어 있다

크기: 보통(작은 편). 신청 상세 한 곳의 표시 조건과 문구, Figma 07 상세 프레임 반영.

## 왜 필요한가

- 지금은 다음 할 일 카드가 서류 제출(`SUBMIT_DOCUMENTS`)·제출 뒤 결과 대기일 때만 「서류 준비 n / m · 서류 체크 ›」를 보인다.
- 당첨·예비·입주대상자 선정·계약이 되면 B20 지금 단계가 계약(`CONTRACT`) 등으로 바뀌어 체크할 서류가 생기는데, 상세에서 서류 체크로 갈 길이 없다. -212의 「상태를 바꾸면 그 단계 서류가 체크 대상으로 옮겨짐」도 볼 수 없다.

## 할 일 — 파일 단위

- `frontend/src/features/application/documentProgress.ts`: 요약에 B22 `stage`를 더한다(`{ stage, prepared, total }`). 「계약 서류 1 / 4」처럼 단계 이름을 붙이는 데 쓴다. 단계 이름은 `documentCheck`의 `DOCUMENT_STAGE_LABELS`(신청·심사·계약·입주 후)를 쓴다(기능 간 import 규칙상 `types`가 아니라 `checklist`라, `application` 쪽에 같은 표를 두거나 `labels`로 옮기는 것 중 하나를 고른다 — 열린 질문 2)
- `frontend/src/features/application/components/NextTaskCard.tsx`:
  - 서류 제출 단계·제출 뒤: 지금과 같다(「서류 준비 n / m」, 제출 뒤 「읽기 전용」)
  - 그 밖의 진행 중 단계에서 B22가 `READY`이면 같은 줄 모양으로 「{단계} 서류 준비 n / m · 서류 체크 ›」(예: 「계약 서류 준비 0 / 4」)
  - B22가 `NO_TARGETS`(지금 단계에 낼 서류 없음)·`DOCUMENT_INFO_MISSING`(직접 입력 등, 10-2)·실패면 줄을 숨긴다
- `frontend/src/features/application/screens/ApplicationDetailScreen.tsx`: 바뀐 prop만 넘긴다(라우트·데이터 호출은 그대로)
- 종료 기록(과거 신청 상세)의 「서류 체크 기록 · 읽기 전용」 줄은 그대로 둔다(누르지 않음)
- mock: 예비(`mock-application-reserve`, 계약 서류 0 / 2)는 이미 있다. 당첨·계약 단계 기록이 상세에서 이 줄을 보이는지 mock으로 맞춘다
- 테스트: 요약 함수(단계 포함), 줄을 보일 조건(가이드·진행률 상태별)
- Figma 07: 신청 상세 · 예비입주자(`985:1975`) 등 당첨·예비·계약 상세 프레임의 다음 할 일 카드에 같은 줄을 넣는다(Pretendard)

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test -- --ci`
- 에뮬레이터 mock → 예비·당첨 기록 상세에 「계약 서류 준비 n / m · 서류 체크 ›」, 누르면 서류 체크(계약 단계). 서류 제출 단계 기록은 지금처럼. 직접 입력 기록은 줄 없음
- 실서버 → 테스트 기록을 만들 수 있으면 당첨 단계로 바꿔 확인(필요하면 그때 여쭤봄)

## 하지 않을 것

- 종료 기록에서 서류 체크(읽기 전용) 열기
- 신청 관리 목록·홈 카드에 계약 서류 진행률 보이기(명세상 목록은 서류제출 대상 카드만 B22)
- 서류 체크 화면 자체 변경

## 열린 질문

1. **지금 단계에 낼 서류가 없을 때(`NO_TARGETS`).** 줄을 숨기는 안을 추천해요. 다음 단계 미리 보기(-212)로 보내는 「다음 단계 서류 보기 ›」를 둘 수도 있지만, 체크할 게 없는데 입구가 생겨 헷갈릴 수 있어요.
2. **단계 이름 표.** `DOCUMENT_STAGE_LABELS`가 `documentCheck/checklist.ts`에 있어 `application`이 가져오면 기능 간 import 규칙(-458)에 어긋나요. `documentCheck/labels.ts`로 옮겨 두 기능이 같이 쓰는 안을 추천해요.
