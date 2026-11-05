# S15P31A303-332 — 홈 「내 공고」를 B1(옛 A22) 새 계약에 맞추기

## 1. 머리말

- 티켓: [S15P31A303-332](https://ssafy.atlassian.net/browse/S15P31A303-332) (진행 중, 후속 수정)
- 브랜치: `fix/S15P31A303-332-home-applications-b1` (develop `586eb56`에서 분리)
- 계획서: [S15P31A303-332 B1 맞추기 계획](../../plan/frontend/S15P31A303-332-home-applications-b1.md)
- 한 줄 요약: -375에서 바뀐 홈 신청 기록 카드 응답(B1)을 FE가 받도록 고쳤다. 다음 일정이 빠지고, `statusFlow`가 null이거나 `STANDARD_NO_DOC_TARGET`이어도, 순위가 없어도, 직접 입력 기록이어도 카드가 그려진다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/home/types.ts` | `StatusFlow`에서 `WAITLIST` 삭제·`STANDARD_NO_DOC_TARGET` 추가, `statusFlow`는 null 가능. `AWAITING_OCCUPANCY`·`NextSchedule`·`HomeNextScheduleResponse` 삭제. `agency`는 문자열, `rank`는 null 가능 |
| `frontend/src/features/home/statusFlow.ts` | `WAITLIST` 표 삭제, `STANDARD_NO_DOC_TARGET` 표 추가. 상태 이름 `STATUS_LABELS`와 `statusFlow` null용 선택지 `ALL_STATUS_OPTIONS` |
| `frontend/src/features/home/api.ts` | 다음 일정 변환(`toNextSchedule`·`getStatusMessage`) 삭제. 요약 줄의 `rank` null 처리, 직접 입력은 「직접 입력」. 쓰지 않게 된 `today` 삭제 |
| `frontend/src/features/home/components/MyApplicationCard.tsx` | 다음 일정 줄·`today` prop 삭제. `statusFlow`가 null이면 진행 막대 대신 「현재 상태 · ○○」. 아는 기관 코드일 때만 로고 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 카드에 넘기던 `today` 한 줄만 삭제 |
| `frontend/src/features/home/mocks.ts` | B1 모양으로(`nextSchedule` 삭제). 「진행 중 · 대기자」 → 「진행 중 · 직접 입력」 |
| `frontend/src/features/home/api.applications.test.ts` | 새 테스트. 순위 있음·rank null·갱신 중·요청 실패·판정 없음·직접 입력·빈 목록 변환 |

## 3. 코드

- **명세 기준**: 전달 문서는 `statusFlow`를 `STANDARD` · `HOUSING_SEARCH` · `null`로 설명하지만, 명세 B1·「Reference · 신청 관리 코드」에는 -252가 더한 `STANDARD_NO_DOC_TARGET`(당첨 먼저)도 있다. 둘 다 받게 했다. 진행 막대는 명세 표 그대로 「신청 완료 · 당첨·예비 · 계약 완료」이고, Figma에 없어서 STANDARD에서 서류제출 대상만 뺐다.
- **`statusFlow: null`**: 명세는 「진행 막대를 숨기고 상태만 표시」라고만 한다. 막대 자리에 「현재 상태 · 서류제출 대상」 한 줄(보조 글자색)을 넣었다(사용자 확인). 진행 단계 수정 선택지는 명세대로 상태 전부이고, `UNKNOWN`은 지금처럼 선택지에 넣지 않았다.
- **직접 입력**: 공고 미연결(`noticeId: null`)이면 요약 줄을 「직접 입력」으로 둔다(명세 「빈 값·상태」 표). `agency`는 자유 문자열일 수 있어서 `string`으로 받고, 로고 표에 있는 코드일 때만 로고를 보인다.
- **예상 순위**: `JUDGED` + `rank.state === 'RANKED'` + 값이 있을 때만 붙인다. `rank`가 null인 판정도 안전하게 넘어간다. 갱신·실패 중에는 이전 순위를 보이지 않는다(-249).
- **다음 일정 삭제**: 명세 B1 「홈 신청 카드에는 다음 일정을 표시하지 않는다」에 따라 일정 줄과, 일정이 없을 때 대신 보이던 상태 안내(「주택을 찾고 계약을 준비해요」 등)도 지웠다. 「진행 단계 수정」 버튼은 오른쪽 끝 그대로다.
- **-327과 겹침**: `HomeScreen.tsx`는 `today` 한 줄만 바꿨다. MR !174도 같은 파일을 바꾸지만 바뀐 줄이 다르다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 6개 묶음 69개 통과(새 테스트 7개 포함) |
| mock 웹 · 진행 중 · 단지형 | 진행 막대 4칸, 「진행 단계 수정」, 중복신청 안내. 다음 일정 줄 없음 |
| mock 웹 · 진행 중 · 물색형 | 막대 3칸(입주대상자 선정). 이전의 「주택을 찾고 계약을 준비해요」 줄 없음 |
| mock 웹 · 진행 중 · 직접 입력 | 로고 없음, 요약 「직접 입력」, 막대 대신 「현재 상태 · 서류제출 대상」. 진행 단계 수정 메뉴에 상태 6개 + 미선정·취소·포기. 「당첨」을 고르면 「현재 상태 · 당첨」 |
| 에뮬레이터 실서버(로그인 상태) · 새 번들 | 「내 공고」가 오류 없이 「진행 중인 신청이 없어요」 빈 카드. 홈 나머지(건수·달력)도 정상 |

- 실서버 확인 범위: 이 계정에는 진행 중 신청 기록이 없어서 빈 목록까지만 확인했다. 기록을 만드는 등록 API(B10·B11, -310)가 아직 없어 카드가 있는 실응답은 보지 못했다. 카드 변환은 명세 예시 모양의 단위 테스트와 mock으로 확인했다.
- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다.
- 최신 기준 브랜치 반영 여부: develop `586eb56`에서 분리. push 전 origin/develop `e61bdf1`(-327 !174, 온보딩 -329·-330 등 포함)로 충돌 없이 rebase하고 `typecheck`·`lint`·`format:check`·`npm test`를 다시 실행했다(9개 묶음 94개 통과).

## 5. 남은 것·위험

- 미충족 완료 기준: 「실서버에서 「내 공고」가 오류 없이 보인다」는 빈 목록으로만 확인했다. 신청 기록이 있는 계정의 실응답 카드는 등록 API(-310)가 생기거나 BE가 시험 기록을 넣어 주면 다시 확인한다.
- 남은 작업·위험:
  - 상태 변경·종료 목록 이동(B4, -186)과 중복신청 안내(-376)는 서버 연결 전이다. 홈의 진행 단계 수정·종료는 여전히 화면 안 임시 동작이다.
  - 진행 단계 수정에 「현재 상태 모름」(`UNKNOWN`) 선택지는 없다. -186 상태 변경 API와 함께 정한다.
  - `STANDARD_NO_DOC_TARGET` 막대와 직접 입력 카드의 현재 상태 줄은 Figma에 없다. 디자인이 나오면 맞춘다.
- 명세 보완 필요: B1 「`status` 대응」 표에 `STANDARD_NO_DOC_TARGET` 줄이 빠져 있다(필드 표·Reference 표·BE 코드에는 있음). BE에 보완을 요청한다.
- 전달 상태: 커밋·push 완료, develop 대상 MR 생성. 머지는 사람이 한다.
