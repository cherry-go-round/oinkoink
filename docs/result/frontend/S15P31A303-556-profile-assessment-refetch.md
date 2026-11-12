# S15P31A303-556 — 내 정보 수정 뒤 판정 결과 다시 불러오기

## 1. 머리말

- 티켓: [S15P31A303-556](https://ssafy.atlassian.net/browse/S15P31A303-556)
- 브랜치: `feat/S15P31A303-556-profile-assessment-refetch`
- 계획서: [S15P31A303-556-profile-assessment-refetch.md](../../plan/frontend/S15P31A303-556-profile-assessment-refetch.md)
- 한 줄 요약: 내 정보·추가 질문을 저장하면 판정을 쓰는 화면(홈·공고 목록·공고 상세·신청 관리)을 다시 부르고, 공고 상세 판정이 `UPDATING`이면 `retryAfterSeconds` 뒤에 다시 부른다.

## 2. 구조

| 파일                                                                           | 변경                                                                          |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `frontend/src/features/profile/invalidateAssessmentQueries.ts`                 | 새 파일. 판정 쿼리 키 목록과 한 번에 무효화하는 `invalidateAssessmentQueries` |
| `frontend/src/features/profile/invalidateAssessmentQueries.test.ts`            | 새 파일. 무효화 대상과 대상 밖 쿼리 확인                                      |
| `frontend/src/features/profile/screens/ProfileEditScreen.tsx`                  | 저장 성공 때 `invalidateAssessmentQueries` 호출                               |
| `frontend/src/features/additionalQuestions/hooks/useQuestionSheet.ts`          | 시트를 닫은 뒤 상세·추가 질문 키 두 개만 무효화하던 것을 같은 함수로 교체     |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`      | `getAnalysisRefetchInterval`과 A1 쿼리 `refetchInterval`                      |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.test.ts` | 새 파일. 재조회 간격 함수 확인                                                |

## 3. 코드

**무효화 대상.** BE는 저장 때 입력 버전만 올리고 다음 조회 때 다시 판정한다(-573·-574). 그래서 FE는 판정을 쓰는 쿼리를 무효화하기만 한다. 대상은 다음 다섯 키다.

- `homeKeys.all`: A20 「내게 맞는 공고」 건수, B1 카드 순위
- `noticeKeys.all`: A11 목록 배지, A13 건수
- `noticeDetailKeys.all`: A1 판정, A3 조건, A4 순위, A5 선정 방식(내 분석 탭)
- `additionalQuestionKeys.all`: 남은 추가 질문(A22)
- `applicationKeys.all`: B2·B3 신청 관리 순위. 11/10 사용자 결정으로 넣었다

공고 상세 요약·주택·일정처럼 판정과 무관한 키까지 `noticeDetailKeys.all`로 함께 무효화된다. 기존 `useQuestionSheet`도 같은 범위를 썼고, 보고 있지 않은 화면은 다음에 열 때 부르기만 하므로 키를 하나씩 나누지 않았다.

**저장 뒤 기다리지 않음.** `ProfileEditScreen`은 프로필 쿼리만 `await`하고 판정 쿼리는 기다리지 않고 화면을 닫는다. 떠 있는 공고 목록 탭처럼 활성 쿼리는 바로 다시 부르고, 나머지는 다음에 열 때 부른다. 판정 재조회가 실패해도 저장은 이미 성공했으므로 저장 화면의 오류로 보이지 않게 했다.

**추가 질문 저장도 같은 함수.** 추가 질문 답도 판정을 바꾸는데, 전에는 목록 배지·홈 건수·신청 관리가 남았다. 11/10 사용자 결정으로 같은 함수를 쓴다.

**`UPDATING` 재조회.** A1이 `UPDATING`이고 `retryAfterSeconds`가 있으면 그 초 뒤에 다시 부르고, 그 밖에는 `false`로 멈춘다. 순수 함수로 빼서 테스트했다. 「분석 중」 표시는 -215 몫이라 건드리지 않았다. 홈·목록 응답(A11·B1)에는 `retryAfterSeconds`가 없어서 넣지 않았다.

**실패 상태.** 공고 상세는 원래 A1 요청이 실패하면 이전 판정을 비운다(`analysisQuery.isError ? null`). 공고 목록은 다시 부르다 실패해도 받은 카드를 남기는 지금 동작을 유지한다(11/10 사용자 결정).

## 4. 검증 결과

| 명령·확인 방법                                                                                         | 결과                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test` (frontend)                                                                                  | 성공. 55개 묶음, 686개 테스트 통과                                                                                                                                                                                                                                                                         |
| `npm run typecheck`                                                                                    | 성공. 오류 0개 (node_modules를 -564 worktree로 다시 이은 뒤)                                                                                                                                                                                                                                               |
| `npm run format:check`                                                                                 | 성공                                                                                                                                                                                                                                                                                                       |
| `npx eslint <바꾼 파일 6개>`                                                                           | 성공                                                                                                                                                                                                                                                                                                       |
| `npm run lint`                                                                                         | 실패 3개. 모두 `kakaoShare.ts`·`kakaoAuthorization.ts`의 `@react-native-kakao/*` `import/no-unresolved`. 이번 변경과 무관 (아래 설명)                                                                                                                                                                      |
| mock 웹(8100) 공고 상세 「분석 중」 시나리오                                                           | 임시 로그로 A1이 약 3초(mock `retryAfterSeconds: 3`)마다 다시 불리는 것 확인. 「처음 방문」(`JUDGED`)으로 바꾸자 한 번 부른 뒤 10초 동안 더 부르지 않음                                                                                                                                                    |
| mock 웹 공고 목록 탭을 띄운 채 내 정보 「학업·취업」 저장                                              | 저장 직후 A11이 다시 불리는 것 확인. 임시 로그는 확인 뒤 지웠다                                                                                                                                                                                                                                            |
| 실서버(로컬 웹 8101 → CORS 프록시 → oinkoink.kr, 사용자가 QA 계정으로 직접 조작) 내 정보 「혼인」 저장 | `PUT /members/me/profile/steps/3` 200 직후 홈 A20·A21·B1, 공고 목록 A11, 프로필 U3을 다시 부름. 그 뒤 연 공고 상세(N-LH-2015122300020960)는 `POST .../assessment`로 새 판정을 받아 `assessmentId`가 `191:…`에서 `192:…`로 바뀜. 응답의 나이 조건 `userValue: 27`이 당시 프로필 생년월일(1999-05-14)과 맞음 |

- 생략·실행 불가 항목과 이유:
  - **실서버는 혼인 단계 저장 한 번만 기록으로 확인했다.** 사용자가 다른 화면에서 생년월일을 1998→1968로 바꿔 본 결과는 「다시 해 보니 된다」는 사용자 확인만 있고 요청 기록은 보지 않았다.
  - **추가 질문 시트 저장은 화면에서 확인하지 않았다.** 같은 함수를 부르는 한 줄 교체이고, 함수는 단위 테스트로 확인했다.
  - **`npm run lint` 카카오 오류.** worktree의 `node_modules`는 다른 worktree로 이은 junction이다. 메인 폴더 `node_modules`에는 -564의 카카오 패키지가 없어 -564 worktree로 다시 이었다. 그 뒤 `tsc`와 `npx eslint .`에서는 카카오 오류가 없지만, `expo lint`만 같은 3개를 낸다. -564 worktree에서 `npm run lint`를 돌리면 통과하므로, junction 환경 문제로 본다.
- 최신 기준 브랜치 반영 여부: 반영. 11/10 -333 머지 뒤 `origin/develop` e95eb9a5로 fast-forward했고 충돌은 없었다. 그 뒤 `npm test`(57개 묶음, 722개 통과), `tsc --noEmit`(오류 0), 바꾼 폴더 `eslint`, `format:check`를 다시 돌려 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「같은 값을 다시 저장해도 화면이 깨지지 않는다」: 실서버에서 따로 확인하지 않았다. FE는 같은 값이어도 다시 부르기만 하고, BE가 기존 판정을 다시 쓴다.
  - 그 밖의 기준은 mock과 실서버 기록으로 확인했다.
- 남은 작업·위험:
  - `UPDATING`으로 처음 들어온 상세는 판정이 끝나 `JUDGED`가 와도 처음 1회 유형 선택 팝업을 띄우지 않는다. 처음 받은 판정으로 보는 유형을 정하는 기존 규칙 때문이고, 앱 복귀 재조회 때도 같았다. 필요하면 -215에서 다룬다.
  - -333이 머지되어 B15 카드 안내 키(`['application', 'multiple-application-notices']`)가 `applicationKeys.all` 아래에 있다. 그래서 내 정보 저장 뒤 B15도 같이 다시 부른다. B14(`multipleApplication`)는 내 정보와 무관해 넣지 않았다.
  - 새 신청 기록 등록 뒤 중복신청 안내(B15) 무효화는 -555에서 다룬다.
- 전달 상태: 미커밋·미push. 커밋 승인 대기.
