# S15P31A303-204 — 근거 시트·원문 뷰어에 공통 오류 화면 적용

## 티켓·완료 기준

- 티켓: [S15P31A303-204](https://ssafy.atlassian.net/browse/S15P31A303-204)
- 브랜치: `fix/S15P31A303-204-evidence-error-state`
- 완료 기준(티켓):
  - [x] 4종 컴포넌트 — 1차(`f13cc62`)
  - [ ] 01·02·07에 적용 — 01·02 상세는 1차에서 적용. 02의 근거 시트·원문 뷰어가 남았다(이번). 07은 아래 '하지 않을 것'
  - [x] 네트워크를 끊었다가 '다시 시도'로 복구됨 — 1차(01에서 확인)

## 왜 필요한가

1차 때는 근거·원문 뷰어(-321)가 아직 머지 전이어서, 두 곳에 `TODO(S15P31A303-204·342)`와 임시 오류 문구가 남았다. 이 두 곳은 네트워크 오류·처리 실패·점검 중을 구분하지 않고 같은 문구를 보인다.

- `features/evidence/components/EvidenceSheet.tsx:119` — 근거(A7·A8) 불러오기 실패: '근거를 불러오지 못했어요.' + 다시 시도
- `features/evidence/screens/DocumentViewerScreen.tsx:106` — 같은 실패의 전체 화면판

원문 뷰어에서 파일 주소(A9)를 받지 못한 경우도 같은 임시 문구('원문을 불러오지 못했어요')를 쓴다.

## 할 일 — 파일 단위

- `frontend/src/features/evidence/components/EvidenceSheet.tsx`
  - 근거 불러오기 실패를 `<ErrorState size="inline" error={evidences.error} onRetryPress={evidences.reload} />`로 바꾼다.
- `frontend/src/features/evidence/screens/DocumentViewerScreen.tsx`
  - 근거 불러오기 실패를 `ErrorState`(화면 크기)로 바꾼다.
  - A9 요청 자체가 실패했을 때(404 제외)도 `ErrorState`로 바꾼다. 다시 시도는 지금처럼 A9부터 다시 부른다.
  - 그대로 두는 것: 업무 상태와 파일 그리기 실패는 오류 종류가 아니라 고유 안내라 지금 블록을 유지한다.
    - 404 '파일을 찾을 수 없어요'
    - '앱에서 열 수 없는 파일이에요' + 기관 원문 열기
    - PDF를 그리다 난 실패
- `docs/result/frontend/S15P31A303-204-evidence-error-state.md` — 결과와 -204 남은 것

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 화면 → mock 웹(`expo start --web`)에서 근거 요청과 A9 요청을 임시로 실패시켜 확인한다. 네트워크(상태 0)면 '인터넷에 연결되지 않았어요.', 500이면 '잠시 문제가 생겼어요.'가 뜨는지 본다. 임시 코드를 되돌린 뒤 '다시 시도'로 정상 화면이 되는지 본다. 임시 코드는 커밋하지 않는다.

## 하지 않을 것

- 07 신청 관리 적용: 화면이 아직 빈 자리(-206, 조은진)다. -206에서 `ErrorState`·`EmptyState`를 쓰도록 Jira 댓글로 넘긴다.
- 「내 분석」 판정 영역 오류: 판정 화면 규칙(-325·-342) 범위라 1차 때처럼 두고, 이번에도 손대지 않는다.
- 점검 응답 형식(-342)과 최종 문구(-160): 정해지면 `ErrorState` 한 곳만 고친다.

## 열린 질문

- 이 MR이 머지되면 -204를 완료로 바꿀지: 07 적용을 -206으로 넘기는 조건이다. → 추천: 넘기고 완료. 07 화면이 생길 때 공통 컴포넌트를 쓰면 되고, 컴포넌트 자체는 끝났다.
