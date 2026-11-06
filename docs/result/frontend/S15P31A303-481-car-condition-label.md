# S15P31A303-481 — 자동차 정보를 입력했는데 자동차 조건에 입력하기가 뜨는 문제 수정

- 티켓: [S15P31A303-481](https://ssafy.atlassian.net/browse/S15P31A303-481)
- 브랜치: `fix/S15P31A303-481-car-condition-label`
- 계획서: [S15P31A303-481-car-condition-label.md](../../plan/frontend/S15P31A303-481-car-condition-label.md)

눌러도 질문이 없는 [입력하기]를 없애고, 소득·자산·자동차 줄에 누구 정보인지 보여 준다. 물을 질문이 없는 줄은 「미확인」으로 보인다.

## 구조

| 위치 | 변경 |
| --- | --- |
| `backend/.../judgment/application/QuestionResolver.java` | `findQuestionIds`가 A22가 줄 수 있는 질문만 남긴다 |
| `frontend/.../announcementDetail/labels.ts` | 칸 이름 추가, 줄 이름의 대상 표시, `getConditionBadge`, 사유 문구 |
| `frontend/.../components/eligibility/EligibilityStep.tsx`, `ranking/RankStep.tsx` | 배지를 `getConditionBadge`로 고른다 |
| `docs/api/notice-analysis-api.md` | 「`linkAction.questionIds` 채우기」 5번 |

## 코드

**질문 연결(BE).** A3는 빠진 칸 전부를 질문으로 연결했고, A22는 엔진 `fields_to_ask`와 모름 칸 안에서만 질문을 줬다. 엔진이 결과를 바꿀 수 없다고 뺀 칸은 버튼만 뜨고 질문이 비었다. A22와 같은 `listQuestions(true)` 결과로 걸러 두 쪽이 어긋나지 않게 했다. 명세 규칙 1번이 이미 물을 칸 기준이라 코드를 명세에 맞춘 것이다.

**가독성 검토.** `findQuestionIds`는 조건마다 불리고 `listQuestions(true)`는 경고 로그를 남겨서, 결과를 필드 `askableQuestionIds`에 한 번만 만든다. 필드 하나가 늘었지만 판단은 `.filter` 한 줄로 드러난다. 리졸버는 요청마다 만들고 입력이 바뀌지 않아 값이 낡지 않는다.

**줄 이름(FE).** 배우자와 같은 등본 가족은 `relation`이 `null`이고 칸 이름에만 대상이 있어, 앞붙이(`spouse_`, `co_registered_`)와 `relation`을 함께 본다. 묶은 규칙은 항목 코드가 `INCOME`이어도 자동차가 빠질 수 있어서, 항목 이름에 대상을 붙이지 않고 빠진 칸 이름을 쓴다. 본인 칸만 비면 기존 이름을 유지한다.

**「미확인」(FE).** 입력 필요인데 질문이 없는 줄은 입력할 곳이 없어 「정보 필요」가 맞지 않는다. 사유는 「앱에서 따로 묻지 않는 정보예요.」다. 결과를 못 바꾸는 칸과 카탈로그에 질문이 없는 칸이 같은 모양으로 와서, 둘 다에 맞는 문구로 정했다.

## 검증 결과

| 명령 | 결과 |
| --- | --- |
| `JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8 ./gradlew build` | 성공, 시험 1,063개 실패 0 |
| `npx tsc --noEmit` | 통과 |
| `npx jest` | 32개 파일, 시험 465개 통과 |
| `npx prettier --check .` | 통과 |
| `npx expo lint` | 통과 |

- 위 결과는 `origin/develop` `07354f7`을 rebase한 뒤의 결과다.
- 백엔드를 UTF-8 지정 없이 돌리면 공고·신청 시험 7개 클래스가 한글 깨짐으로 실패했다. 지정 뒤 모두 통과해 이 PC의 기본 인코딩 문제로 판단했고, 이번 변경과는 무관하다.
- mock 화면: 임시 줄을 넣어 「배우자 자동차 [입력하기]」, 「부모 자동차」 + 「미확인」, 펼친 사유, 콘솔 오류 없음을 확인했다. 임시 줄은 되돌렸다.
- 실행하지 않음: `qx05` 실제 응답과 실제 화면 확인. 로컬 백엔드는 빈 DB라 `qx05`이 없다. `develop` 머지 뒤 개발 서버에서 확인한다.

## 남은 것·위험

- 미충족 완료 기준
  - `qx05`의 A3 응답으로 원인 확정. 지금 원인은 코드와 증상으로 판단한 것이다
  - 답을 저장한 뒤 다시 들어와도 상태가 맞는지 실제 화면 확인
  - 본인 자동차만 보는 조건의 실제 확인
  - 리뷰와 develop Merge
- `qx05` 응답이 분석과 다르면 범위를 다시 정한다.
- 경로 식별 줄과 가점 줄도 같은 연결을 써서, 물을 질문이 없으면 버튼이 사라진다. 경로 식별 줄 배지는 「정보 필요」 그대로다.
- 「모름」으로 답한 줄은 대상 없이 「자동차」로 보인다. BE 응답 변경이 필요해 미뤘다.
- 전달 상태: 커밋·push 완료, 미머지.
