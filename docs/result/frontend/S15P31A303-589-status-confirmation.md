# S15P31A303-589 — [FE][PRE·APP] 지난 일정 결과 확인 요청 (07-5)

## 1. 머리말

- 티켓: [S15P31A303-589](https://ssafy.atlassian.net/browse/S15P31A303-589)
- 브랜치: `feat/S15P31A303-589-status-confirmation`
- 계획서: [S15P31A303-589-status-confirmation.md](../../plan/frontend/S15P31A303-589-status-confirmation.md)
- 한 줄 요약: 앱을 켜고 홈에 처음 들어올 때 B18로 「지난 일정인데 결과를 모르는 신청」을 받아, 아래에서 올라오는 시트로 한 건씩 묻는다. 답은 B4(상태)·B5(제출했어요)로 저장하고, 숨기기는 B19로 저장한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/features/statusConfirmation/types.ts` | 새 파일. B18 응답·B19 숨김 타입 |
| `frontend/src/features/statusConfirmation/api.ts` | 새 파일. B18 `listStatusConfirmations`, B19 `hideStatusConfirmation` |
| `frontend/src/features/statusConfirmation/questions.ts` | 새 파일. 확인 건 → 질문·지난 일정 한 줄·답 버튼 문장 |
| `frontend/src/features/statusConfirmation/questions.test.ts` | 새 파일. 위 함수 테스트 4개 |
| `frontend/src/features/statusConfirmation/mocks.ts` | 새 파일. B18·B19 mock |
| `frontend/src/features/statusConfirmation/queryKeys.ts` | 새 파일 |
| `frontend/src/features/statusConfirmation/components/StatusConfirmationSheet.tsx` | 새 파일. 07-5 시트 |
| `frontend/src/features/statusConfirmation/components/StatusConfirmationPrompt.tsx` | 새 파일. B18 부르기·저장·앱 실행마다 한 번 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 홈 맨 끝에 `StatusConfirmationPrompt`를 둔다 |
| `frontend/src/features/application/mocks.ts` | 진행 중 기록의 상태·「제출했어요」 기록을 B18 mock에 넘기는 `listMockActiveApplicationStates` |
| `frontend/src/api/mocks/index.ts` | B18·B19 mock 경로. B18은 B3(`/:applicationId`)보다 먼저 둔다 |

Figma

- 「🧪 시안·검토」에 시안(`1742:11517`)을 그려 확인받고, 07에 `PRE-04·APP 07-5 지난 일정 결과 확인 · 확정`(`1742:12115`)으로 옮겼다.
- 시안 세 장: 서류 제출 마감(1/3) · 당첨자 발표(2/3) · 계약 예정일(3/3). 메모에 띄우는 때·저장 방법·숨김을 적었다.

## 3. 코드

**띄우는 때.** `StatusConfirmationPrompt`가 홈에 처음 들어올 때 B18을 한 번 부른다.

- 모듈 변수 `hasAskedThisLaunch`로 앱 실행마다 한 번만 묻는다. 탭을 오가도 다시 띄우지 않는다.
- 물어볼 건이 없거나 B18이 실패하면 아무것도 띄우지 않는다. 팝업이라 오류 화면은 내지 않는다.

**문장은 FE가 만든다(`questions.ts`).** B18은 일정 종류와 답 코드만 준다.

- 질문은 일정 종류(`DOC_TARGET_ANNOUNCE`·`WINNER_ANNOUNCE`·`DOC_SUBMIT`·`CONTRACT`)마다 제목 한 줄과 설명 한 줄을 둔다.
- 답 버튼 문장은 답 코드로 정한다. 두 곳만 문맥에 따라 다르다.
  - 서류제출 대상자 발표의 미선정은 「대상이 아니에요」
  - 계약의 「아직」은 「아직이에요」
- 지난 일정 한 줄은 공고 상세와 같은 일정 이름 표를 쓴다(예: 「서류 제출 마감 · 10.21 (수)」). 「마감」은 서류 제출·접수 끝 날짜에만 붙인다. 계약은 기간 끝(`END`)이어도 「계약 · 10.27 (화)」다.
- 모르는 일정이거나 저장할 답이 하나도 없으면 그 건은 묻지 않는다. 모르는 답 코드·저장 방법은 버튼에서 뺀다. BE가 새 코드를 더해도 엉뚱한 버튼이 나오지 않게 했다.

**시트(`StatusConfirmationSheet`).**

- 여러 건이면 「확인할 것 1/2」처럼 한 건씩 차례로 묻는다. 열려 있는 동안 받은 목록을 그대로 써서 순서가 흔들리지 않는다.
- 답(`options[].save`)
  - `STATUS` → B4. 종료(`CLOSED`)는 `terminationReason`과 함께 보낸다.
  - `SUBMISSION` → B5 `REVIEW`
  - `STATUS_SHEET`(「내지 못했어요」·「다른 상태로 바꿀게요」) → 시트를 닫고 그 신청 상세로 간다. 진행 단계 수정은 거기서 한다.
  - `NONE`(「아직 몰라요」) → 저장하지 않고 다음 건
- 「오늘 하루 보지 않기」·「다시 보지 않기」 → B19 `TODAY`·`PERMANENT` 뒤 다음 건
- ×·뒤 막으로 닫으면 저장하지 않는다. 다음 앱 실행 때 다시 묻는다.
- 저장에 실패하면 시트 안에 「저장하지 못했어요. 잠시 후 다시 시도해 주세요.」를 보이고 그 건에 머문다.
- 저장하면 홈·신청 관리·일정 쿼리를 다시 받는다. 날짜만 보고 상태를 바꾸는 코드는 없다(완료 기준 4).

**계획과 달라진 것.**

- 계약 완료 축하 시트는 띄우지 않는다. B4로 상태만 계약 완료로 저장하고, 종료로 옮기기는 홈·신청 관리 카드의 기존 계약 완료 흐름을 따른다. 그래서 계약 질문의 설명을 「계약을 마쳤으면 신청 상태를 계약 완료로 바꿔 둘게요.」로 바꾸고 Figma 문구도 맞췄다.

**mock.** B18 mock은 신청 관리 mock의 진행 중 기록에서 명세 B18 「확인 건」 표대로 만든다.

- 시트에서 B4·B5로 저장하면 같은 mock 저장소가 바뀌어, 다음 조회에서 그 건이 빠지거나 다음 건으로 바뀐다.
- 지금 mock으로 나오는 건은 두 개다.
  - 제주 청년 매입임대(서류제출 대상): 서류 제출 마감. 「제출했어요」 뒤에는 당첨자 발표 건으로 바뀐다.
  - 행복주택 A(예비): 계약 예정일
- B19 mock은 앱이 켜져 있는 동안만 숨긴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| `npm test -- --ci` | 성공. 45개 묶음, 609개 테스트 통과(새 `questions.test.ts` 4개 포함) |
| Android 에뮬레이터(Pixel_8, Expo Go, mock 모드 Metro 8082) | 아래 표 |

| 확인한 것 | 결과 |
| --- | --- |
| 앱 켜고 홈 진입 | 시트가 Figma 확정과 같은 모양으로 뜬다. 「확인할 것 1/2 · 제주 청년 매입임대 · 서류 제출 마감 · 10.21 (수) · 서류를 냈나요?」, 답 「제출했어요·내지 못했어요·아직 몰라요」, 아래 숨기기 두 개 |
| 「제출했어요」 | 다음 건 「확인할 것 2/2 · 행복주택 A · 계약했나요?」로 넘어간다 |
| 「계약했어요」 | 시트가 닫힌다. 신청 관리에서 행복주택 A가 「계약 완료」로 바뀌어 있다 |
| 탭 오가기 | 일정·홈 탭을 오가도 시트가 다시 뜨지 않는다 |
| 다시 실행 → 「다시 보지 않기」 | 다음 건(2/2)으로 넘어간다 |
| × 닫기 | 저장하지 않고 닫힌다 |
| 계약 일정 한 줄 | 처음에 「계약 마감 · 10.27 (화)」로 나와서 「마감」을 서류 제출·접수에만 붙이도록 고쳤다. 단위 테스트로 「계약 · 11.07 (토)」를 확인했다 |

- 생략·실행 불가 항목과 이유
  - **웹 미리보기는 하지 않았다.** 시트는 Android 에뮬레이터로 확인했다.
  - **실 API는 확인하지 않았다.** B18·B19 함수는 명세대로 두었고, 실서버 확인에는 지난 일정이 있는 테스트 신청 기록이 필요하다.
  - **숨김이 다음 실행에도 유지되는지는 mock으로 볼 수 없다.** mock 저장소가 앱을 다시 켜면 처음으로 돌아가서다. B19 저장 뒤 B18에서 빠지는 것은 BE(-313) 규칙이다.
- 최신 기준 브랜치 반영 여부: develop `d481834` 기준이다. `git fetch`로 보니 develop에 새 커밋(-607 정정 요약, -614 B21 formFile)이 있다. FE 파일과 겹치지 않으며, 커밋 뒤 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - **정정 건 합치기는 -606(재현님)이다.** 지금 시트는 B18 상태 확인 건만 묻는다.
  - **홈 알림(종) 「확인할 것」 목록은 없다.** 종 아이콘은 아직 아무 화면에도 연결되지 않았다.
  - **「앱 실행마다 한 번」은 메모리 값이다.** 같은 실행에서 로그아웃하고 다른 계정으로 들어오면 그 계정에는 묻지 않는다.
  - **「내지 못했어요」는 상세로 보내기만 한다.** 진행 단계 수정 팝오버를 자동으로 열지는 않는다.
- 전달 상태: 커밋·push·MR 전.
