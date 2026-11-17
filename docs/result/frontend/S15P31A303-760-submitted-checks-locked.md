# S15P31A303-760 — [FE][PRE] 제출한 단계의 서류 체크를 모두 채워 잠근 모양으로 보이기

## 1. 머리말

- 티켓: [S15P31A303-760](https://ssafy.atlassian.net/browse/S15P31A303-760)
- 브랜치: `feat/S15P31A303-760-submitted-checks-locked`
- 계획서: 없음. 서류 체크 화면 한 곳의 표시만 바꾸는 작업이라, 계획서 대신 웹 mock 화면을 보며 사용자와 모양을 정했다(11/13).
- 한 줄 요약: 「제출했어요」 뒤 서류 체크 화면의 모든 서류를 회색 체크로 채우고 줄 전체를 흐리게 해, 체크는 됐지만 바꿀 수 없다는 것을 보인다.

## 2. 구조

- `frontend/src/features/documentCheck/checklist.ts`: `fillSubmittedDocuments` 추가. 제출 뒤 화면에 보일 묶음을 만든다.
- `frontend/src/features/documentCheck/screens/DocumentChecklistScreen.tsx`
  - 제출했으면(`isSubmitted`) B20 묶음 대신 `fillSubmittedDocuments` 결과로 진행률·묶음 수·서류 줄을 그린다.
  - 잠긴 줄 스타일 `rowLocked`(흐리게)와 잠긴 체크 칸 스타일 `checkboxLocked`(회색 채움) 추가.

## 3. 코드

- 화면 표시만 바꾼다. 저장된 체크 상태(B16)는 건드리지 않으므로 「제출 취소」 뒤에는 원래 체크로 그대로 돌아간다.
- 제출 뒤에는 필수 서류와 「해당하면 내는 서류」를 모두 준비 완료로 채운다(사용자 결정). 마이데이터 대체는 그 상태를 두고, 「다시 확인」 표시는 지운다. 그래서 진행률이 n / n이 된다.
- 해당자 서류는 체크해야 진행률에 들어가므로(B22와 같은 기준), 모두 채우면 진행률 분모도 해당자 서류 수만큼 커진다(mock-record-1은 2 / 5 → 14 / 14).
- 누름 막기는 기존대로 체크 칸·상태 칩의 `disabled`(`isReadOnly`)가 맡는다. 이번에는 보이는 모양만 바꿨다. 체크 칸은 남색 대신 회색(`textMuted`)으로 채우고 줄 전체에 불투명도 0.55를 준다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (frontend) | 성공 |
| `npm run format:check` (frontend) | 성공 |
| `npm run typecheck` (frontend) | 성공 |
| `npm test` (frontend) | 91 스위트, 996개 통과 |
| 웹 mock(`EXPO_PUBLIC_USE_MOCK=true`, 375×812) `/applications/mock-record-1/documents` | 「제출했어요」 전 2 / 5. 누른 뒤 14 / 14, 모든 줄이 회색 체크·흐림, 체크 칸을 눌러도 바뀌지 않음. 「제출 취소」 뒤 2 / 5와 원래 체크로 돌아옴 |

- 생략·실행 불가 항목과 이유: 실기기(Android) 확인은 하지 않았다. 웹 mock으로만 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(01907713)에서 브랜치를 따고 위 검사를 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 해당자 서류는 내 경우가 아니어도 제출 뒤 체크된 모양으로 보인다. 사용자가 정한 모양이다.
- 전달 상태: 미커밋·미push·MR 없음
