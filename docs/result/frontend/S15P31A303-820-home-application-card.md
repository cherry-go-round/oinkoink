# S15P31A303-820 — [FE][APP] 홈 「내 공고」 카드를 신청 관리 진행 중 카드와 같게 맞추기

## 1. 머리말

- 티켓: [S15P31A303-820](https://ssafy.atlassian.net/browse/S15P31A303-820)
- 브랜치: `feat/S15P31A303-820-home-application-card`
- 계획서: [S15P31A303-820-home-application-card.md](../../plan/frontend/S15P31A303-820-home-application-card.md)
- 기준 시안: Figma 08 신청 관리 진행 중 카드 `2555:3612`(11/15 확정). 홈 시안 `1987:1974`는 예전 모양이다.
- 한 줄 요약: 홈 「내 공고」가 B1 대신 신청 관리와 같은 B2 진행 중 목록을 쓰고, 신청 관리 진행 중 카드(`ActiveApplicationCard`)를 그대로 그린다. 다음 할 일 마감이 가장 가까운 한 장만 보인다.

## 2. 구조

| 파일                                                                | 바뀐 것                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `features/housingApplication/components/StatusSteps.tsx`            | 홈 카드에 있던 막대 채우기 애니메이션을 옮기고 `isAnimated`로 켠다. 다 차면 `onFillEnd`                                                                                                                                                                                                                          |
| `features/housingApplication/components/ActiveApplicationCard.tsx`  | `isStepFillAnimated`·`onStepFillEnd` prop을 받아 `StatusSteps`에 넘긴다                                                                                                                                                                                                                                          |
| `features/home/pickHomeApplication.ts` (새 파일, + 테스트)          | 홈에 보일 한 장 고르기                                                                                                                                                                                                                                                                                           |
| `features/home/screens/HomeScreen.tsx`                              | B2·B15·상태 변경 훅·공용 카드·안내 시트·계약 완료 팝업, 개발용 시나리오를 신청 관리 mock으로                                                                                                                                                                                                                     |
| 지운 것                                                             | `home/components/MyApplicationCard.tsx`, `home/api.applications.test.ts`, `home/api.ts`의 B1 함수, `useHomeApplications`, `homeKeys.applications`, `home/types.ts`의 `MyApplication`·`HomeApplicationsResponse`·`AgencyCode`, `home/mocks.ts`의 B1 시나리오, `api/mocks/index.ts`의 `/me/home/applications` 경로 |
| `features/housingApplicationForm/hooks/useApplicationRecordFlow.ts` | 새 기록을 등록하면 B1 대신 B2(`applicationKeys.all`)를 다시 받는다                                                                                                                                                                                                                                               |
| `features/profile/invalidateAssessmentQueries.test.ts`              | 없어진 B1 키를 뺐다                                                                                                                                                                                                                                                                                              |

## 3. 코드

- **데이터를 B2로**
  - 홈과 신청 관리가 `useHousingApplications('ACTIVE')` 한 캐시를 같이 쓴다. 한쪽에서 단계를 바꾸면 다른 쪽도 바로 바뀐다.
  - 진행 단계 수정이 화면 안 덮어쓰기(`statusOverrides`)에서 `useApplicationStatusEditor`(B4 저장)로 바뀌었다. 저장 실패 문구도 신청 관리와 같다.
  - 홈 진입·탭 복귀·당겨서 새로고침 때 B2도 다시 받는다(`applicationKeys.all`).
  - 「공고 일정」의 내 신청 줄 연결(`applicationIdByNoticeId`)도 B2 진행 중 목록(최근 등록순)으로 만든다.
- **한 장 고르기**
  - `nextTask.daysLeft`가 가장 작은 기록이다.
  - 날짜가 없거나 지난 기록(null)과 다음 할 일이 없는 기록은 날짜 있는 기록 뒤로 보낸다.
  - 같으면 B2 순서(최근 등록)에서 앞선 기록이다.
- **애니메이션을 공용으로**
  - 홈 카드의 `useStepFills`를 `StatusSteps`로 옮겼다. 끄면 렌더 중에 바로 맞춰 지금 신청 관리·상세와 같게 그린다.
  - `getFallbackFlow`로 단계를 바꾸면 절차(칸 수)가 바뀔 수 있다. 그래서 절차를 `key`로 둬 채움 값을 새로 만든다.
- **중복신청 안내**: 홈도 B15 바(`MultipleApplicationNoticeBar`)와 안내 시트(`MultipleApplicationNoticeSheet`)를 쓴다. 시트의 「공고문에서 확인하기」는 신청 관리와 같이 공고문을 연다.
- **계약 완료**(11/16 사용자 요청: 마지막 칸이 찬 뒤 팝업)
  - 저장된 기록은 종료로 넘어가 다시 받은 목록에서 빠진다. 그래서 홈은 「계약 완료」를 고른 순간의 카드(`contractCard`, 상태만 계약 완료, 다음 할 일·중복신청 바 없음)를 팝업을 닫을 때까지 보여 둔다.
  - 같은 카드라 진행 막대가 남은 칸을 채운다. 저장 성공(`onContractCompleted`)과 막대 채우기 끝(`onStepFillEnd` → `StatusSteps`의 `onFillEnd`)이 모두 되면 300ms 뒤 `ContractCompletePopup`을 띄운다(Figma 홈 모션 ⑧). 「동작 줄이기」면 저장만 기다린다.
  - 저장에 실패하면 붙잡은 카드를 버리고 원래 카드와 저장 실패 문구를 보인다.
  - 확인을 누르면 붙잡은 카드를 놓고 다음 카드가 그 자리에 온다.

## 4. 검증 결과

| 명령·확인 방법                                 | 결과                                                                                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                            | 성공                                                                                                                                                        |
| `npm run lint`                                 | 성공(문제 없음)                                                                                                                                             |
| `npm run format:check`                         | 성공                                                                                                                                                        |
| `npx jest --ci`                                | 성공, 106 스위트 · 1169 테스트. 계약 완료 채우기를 넣은 뒤 typecheck·lint·format:check·전체 테스트를 다시 돌려 같은 결과                                    |
| 웹 목(375×812) 홈                              | 「내 공고」 카드 한 장. 상태 배지·유형 줄·진행 단계·「수정」·다음 할 일(D-7, 준비한 서류 2/5)·빨간 중복신청 바가 신청 관리 맨 위 카드와 같다                |
| 웹 목 홈 「수정」 → 당첨                       | 막대 2칸째 0.32 → 1, 이어서 3칸째 0.19 → 1(칸마다 약 250ms). 신청 관리 탭도 「당첨」으로 바뀌어 있고 막대는 움직이지 않고 바로 찼다                         |
| 웹 목 홈 중복신청 바                           | 안내 시트 「현재 다른 공고에 신청할 수 없어요」가 열린다                                                                                                    |
| 웹 목 홈 「수정」 → 계약 완료                  | 서류 제출 대상에서 고르면 3칸째 0.46 → 1, 4칸째 0.09 → 1(570ms에 다 참) → 869ms에 「계약 완료를 축하드려요!」 팝업 → 확인하면 다음 기록(청년 전세임대) 카드 |
| 웹 목 다음 할 일 상자                          | 신청 상세(`/applications/mock-application-housing-search`)로 간다                                                                                           |
| 웹 목 시나리오 「기록 없음」·「불러오기 실패」 | 「진행 중인 신청이 없어요.」 빈 화면, 오류 화면과 「다시 시도」                                                                                             |
| 콘솔 오류                                      | 없음                                                                                                                                                        |

- 생략·실행 불가 항목과 이유
  - 마감이 가장 가까운 기록 고르기는 웹 목에 날짜 있는 기록이 하나뿐이라 단위 테스트로만 확인했다.
  - 실제 기기(Android·iOS)에서의 애니메이션·팝업은 확인하지 못했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`b1018ba8`)에서 브랜치를 만들었고, 검사 직후 다시 받아도 같은 커밋이었다.
- 작업 위치: 다른 세션이 쓰는 `~/Developer/S15P31A303`을 건드리지 않으려고 `~/Developer/S15P31A303-820` 워크트리에서 작업했다. `frontend/node_modules`는 원래 저장소 것을 가리키는 심볼릭 링크라 커밋하지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - 홈 중복신청 안내가 파란 상자(「상태 등록하기」·「공고문 안내 보기 ›」)에서 빨간 한 줄 바로 바뀌었다. 상태 등록은 카드의 「수정」으로 한다.
  - B1 API(`/me/home/applications`)는 FE가 부르지 않게 됐다. BE 쪽 정리는 범위 밖이다.
  - Figma 홈 시안(`1987:1974`)은 예전 카드 모양 그대로다.
- 전달 상태: 커밋·push·MR 전. 공용 컴포넌트(`StatusSteps`·`ActiveApplicationCard`)를 바꿔 FE 리드 승인이 필요하다.
