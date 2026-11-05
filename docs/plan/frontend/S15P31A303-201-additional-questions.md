# S15P31A303-201 — 부족 정보 추가 질문 구현

## 티켓·완료 기준

- 티켓: [S15P31A303-201](https://ssafy.atlassian.net/browse/S15P31A303-201)
- 브랜치: `feat/S15P31A303-201-additional-questions`
- 크기: 큼(여러 화면과 공통 입력 부품을 잇고, 새 기능 폴더를 만든다)
- 완료 기준:
  - [ ] 추가 질문이 우선순위에 맞게 순서대로 표시된다.
  - [ ] 프로필 저장 / 현재 공고만 사용을 구분할 수 있다.
  - [ ] 모름·건너뛰기·중간 종료 상태가 화면에서 정상 동작한다.
  - [ ] 마지막 질문 후 판정 결과 흐름으로 이동할 수 있다.

## 왜 필요한가

내 분석의 `입력하기`는 연결 지점만 있고 눌러도 아무 일이 없다(`AnnouncementDetailScreen.tsx`의 `handleInputPress` TODO). 판정에 필요한 정보가 부족해도 사용자가 답할 길이 없어서, 바텀시트로 묻고 답을 반영하는 흐름을 만든다.

## 기준 문서

- API: `docs/api/notice-analysis-api.md` A22~A27, 「추가 질문 호출 흐름」, 「추가 질문 핵심 원칙」
- 화면: Figma `h5Kfz3c9Fo5ddn5BrFaOmN`, 섹션 `1133:3611`
  - 입구 카드·이어 묻기 `1245:5552`~`1245:6409`
  - 시트 공통 상태 `1241:5502`~`1241:6654`
  - 질문 유형별 시트 Q01~Q23, 목록 입력 `1169:4698`~, 자녀 추가 `1238:5475`~

## 핵심 결정

| 결정 | 내용 | 이유 |
| --- | --- | --- |
| 저장 범위 | 사용자가 고르지 않는다. 질문의 `saveScope`로 배지·안내 문구만 바꾼다 | 티켓 문구는 사용자 선택처럼 읽히지만, 뒤에 정한 API 원칙은 「저장 범위 = 서버가 정한다」다 |
| API 범위 | A22~A27을 응답 모양 그대로 mock으로 만든다. 실제 연동·오류 전체 처리는 -323 | 티켓 범위가 화면·상태이고, BE -309·-455가 끝나지 않았다 |
| 질문 순서 | 서버 `order`를 따른다. FE는 입구 카드에서 `applyTrackIds`로 거르기만 한다 | API 초안 그대로 |
| 재판정 | 시트를 닫은 뒤 A1·A3·A4 쿼리를 다시 부른다. 저장 뒤 A22는 다시 부르지 않는다 | API 흐름. BE 미정 1·39번이 바뀌면 `flow.ts`만 고친다 |
| `✕` | API를 부르지 않는다. 이미 저장한 앞 답은 유지하고 지금 질문만 버린다 | 「✕ = 저장하지 않는다」 |
| 입력 부품 | `features/onboarding/components`의 입력 칸을 그대로 가져다 쓴다. 옮기지 않는다 | 입력 칸은 온보딩 형식이 기준이고, 공통 폴더 이동은 무관한 리팩터링이다 |
| 시트 틀 | 새로 만든다. 온보딩 `BottomSheet`는 쓰지 않는다 | 진행 표시 줄과 `✕`, 하단 고정 버튼이 필요해 틀이 다르다 |

## 할 일 — 파일 단위

새 폴더 `frontend/src/features/additionalQuestions/`:

- `types.ts`: A22 응답, A23 요청·응답 타입.
- `api.ts`: `getAdditionalQuestions`, `saveAnswer`, 세대원 추가·수정·삭제, 자녀 추가. `requestApi`를 거친다.
- `mocks.ts`: 입력 형식별 질문, 선행 질문, 사람별 질문, 공고 전용 질문, 저장 실패·질문 사라짐 경로. 저장한 답은 메모리에 둔다(`savedMyTracks`와 같은 방식).
- `mockCatalog.json`, `mockCatalog.ts`, `components/MockQuestionGroupSwitcher.tsx`: 개발용 「추가 질문 전체」 시나리오. Figma 문구로 v1 질문 113개와 선행 19개를 넣고, 묶음(Q01~Q23)별로 시트를 바로 연다. API를 연결하면 지운다.
- `queryKeys.ts`, `hooks/useAdditionalQuestions.ts`: A22 조회.
- `flow.ts`, `flow.test.ts`: 질문 대기열, `followUpQuestion` 끼워 넣기, 다음 질문, 남은 수 계산.
- `answers.ts`, `answers.test.ts`: 입력값 검사, 칸 값 → A23 `answers[]` 변환, 모름·`해당 없음` 변환. 의미가 분명한 범위만 막는다(미래 날짜, 회·개월 세 자리, 일수 다섯 자리, 순위 1 이상). 그 밖의 범위는 서버 검증을 따른다.
- `labels.ts`: `purpose`별 머리말, `saveScope`별 배지·안내 문구.
- `hooks/useQuestionSheet.ts`: 시트 열기·저장·건너뛰기·닫기 상태.
- `components/AdditionalQuestionSheet.tsx`: 시트 틀, 저장 중·저장 실패·질문 사라짐 상태.
- `components/QuestionFields.tsx`: `inputType`별 입력 칸, 자녀별 카드.
- `components/AdditionalQuestionEntryCard.tsx`: 입구 카드.
- `components/PeriodQuestion.tsx`: T7 기간 목록(Q21-6). 추가·수정·삭제는 시트 안에서만 하고 `저장하기`에서 배열을 통째로 보낸다.
- `components/HouseholdMemberQuestion.tsx`: 세대원 카드 목록(Q05-1). 추가·수정·삭제 화면, 빈 목록, 삭제 확인. 카드마다 A24~A26으로 바로 저장한다.
- `components/QuestionFields.tsx`의 `+ 자녀 추가`: 온보딩 `ChildAddSheet`를 열고 A27 응답으로 자녀 카드를 바꾼다.
- `components/QuestionSheetLayout.tsx`, `ChoiceChips.tsx`, `DeleteConfirmDialog.tsx`: 시트 틀, 세대원 관계 선택, 삭제 확인.

기존 파일:

- `frontend/src/api/mocks/index.ts`: A22~A27 경로 추가.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 시트·입구 카드 연결, 닫은 뒤 다시 조회, 완료 토스트.
- `.../components/eligibility/EligibilityStep.tsx`, `.../ranking/RankStep.tsx`, `.../ranking/PointsStep.tsx`, `.../TrackIdentificationBlock.tsx`, `.../JourneyArea.tsx`: `linkAction.questionIds` 전달. `questionIds`가 비면 `입력하기`를 숨기고 「정보 필요」로 표시. 모름 줄(`NEEDS_REVIEW`·`USER_UNKNOWN`)에도 `입력하기` 표시.
- `.../announcementDetail/mocks.ts`: `linkAction.questionIds`를 A22 mock의 ID와 맞추고, 저장한 답을 A1·A3·A4 mock 결과에 반영한다.
- `.../announcementDetail/screens/AnnouncementDetailScreen.tsx`: 고정 탭 위 틈 수정(탭의 위 여백을 고정되지 않는 위 요소로 옮김).

## 검증 — 단계 → 확인 방법

- 흐름·변환 로직 → `npm run test`: 순서, 선행 네/아니요/모름, 사람별 인스턴스, 남은 수, 모름 변환
- 코드 품질 → `npm run lint`, `npm run typecheck`, `npm run format:check`
- 화면 → 웹 미리보기(mock 모드)에서 직접 조작
  - 입구 카드 → 이어 묻기 → 마지막 저장 → 토스트, 결과 다시 조회
  - 줄의 `입력하기`로 그 질문만 열림
  - `프로필에 저장`과 공고 전용 배지·안내 문구 차이
  - 모름으로 넘어가면 남은 수가 줄어듦, `✕`로 닫으면 앞 답 유지
  - 저장 실패 시 시트와 입력값 유지, 질문 사라짐 상태
  - 거주 기간 추가·수정·삭제 뒤 저장, 빈 목록
  - 세대원 추가·수정·삭제, 온보딩 카드는 관계 고정·삭제 없음, `완료`로 닫기
  - 자녀 추가 뒤 카드 반영, 태아는 같은 세대 질문 없음
- Android 실기기 키보드 가림은 미리보기로 볼 수 없다 → 실행하지 못하면 결과 문서에 남긴다

## 하지 않을 것

- 실제 API 연동, `404 ASSESSMENT_NOT_FOUND` 뒤 A2 재호출, 오류 코드별 처리(-323)
- 프로필 조회·수정, 내 정보 화면(-281, -244, -218)
- 직접 확인할 사항(-418)
- 판정 엔진·BE 수정
- 온보딩 입력 부품의 공통 폴더 이동
- v1 제외 질문(Q05-3, Q10-1, Q17-3, Q20-1~4)

## 위험

- mock은 값을 저장한 질문의 줄을 재판정된 것처럼 바꾼다(`announcementDetail/mocks.ts`의 `applyMockAnswers…`). 실제 재판정이 아니므로 -323에서 지운다.
- 실 API 모드에서는 -309 전까지 A22가 실패한다. 입구 카드는 숨기고, 시트는 오류 문구를 보여 준다. 1차 QA에서는 질문 시트를 볼 수 없다.
- 실 서버 A3의 `questionIds`가 비어 있으면 `입력하기`가 사라지고 「정보 필요」로 보인다. API 문서 규칙 5번대로지만 지금 화면과 달라진다.
- REGION 값(BE 미정 15번): 온보딩 `RegionField`는 5자리 코드를 주고, 초안은 칸마다 이름 문자열이다. 변환은 `answers.ts` 한 곳에 둔다.
- Q22(BE 미정 5·32번): 나오기 전까지 mock으로만 확인한다.
- 뒤 질문이 둘인 선행(Q12-1, Q15-8p, Q16-6): API 문서는 `followUpQuestion`이 「여러 개면 첫 질문」까지만 정한다. mock은 첫 뒤 질문을 저장할 때 다음 뒤 질문을 돌려주는 것으로 가정했고, BE 확인이 필요하다.

## 열린 질문

없음. 목록 입력(Q21-6), 세대원 카드(A24~A26), 자녀 추가(A27)는 이번 티켓에 넣기로 했다(11/05 사용자 결정).
