# S15P31A303-453 — 공고 상세·근거 요청을 react-query로 옮기기(4·5단계)

## 티켓·완료 기준

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-notice-detail`
- 도입 계획: [-419 계획서 「react-query 도입 계획」](S15P31A303-419-state-management-docs.md)의 4·5단계. 1단계(공통 설정·홈)는 !193, 3단계(공고 목록)는 !203으로 머지됐다. 2단계(신청 관리)는 -206·-208에서 한다.
- 이번 작업의 완료 기준:
  - [ ] 공고 상세의 요청을 react-query로 옮긴다.
    - 요약 A14, 판정 A1과 바뀐 유형 확인(`useAnnouncementDetail`)
    - 조건 A3, 순위 A4, 선정 방식 A5
    - 공고 정보, 일정·서류, 주택 목록, 주택 상세
    - 보증금 전환 A18
  - [ ] 근거 목록 A7·A8(`useEvidences`)과 원문 파일 접근 A9(`useFileAccess`)를 옮긴다.
  - [ ] 신청 유형 저장 A6을 `useMutation`으로 옮긴다. 저장 실패 알림, 409 다시 고르기, 해당 아님 확인 창은 그대로다.
  - [ ] 화면이 쓰는 값(`data`·`error`·`reload`, `useAnnouncementDetail`이 돌려주는 값)의 뜻은 그대로다.
  - [ ] `useKeyedRequest`를 지우고 `stores/README.md`의 「옮기는 중」 문구를 정리한다(5단계).
- 이 MR이 머지되면 티켓 완료 기준 5개를 모두 채운다. 2단계는 기준 4대로 문서만 이 티켓 범위다.

## 왜 필요한가

- 판정이 바뀌는 저장(A6, 신청 관리·프로필 저장)을 하면 다른 화면을 새로 받아야 한다. 지금 상세·근거는 캐시가 없어 무효화할 대상이 없다.
- 요청 방식을 react-query 하나로 맞추고, 직접 만든 `useKeyedRequest`와 `useAnnouncementDetail`의 요청 코드를 줄인다.
- 근거 시트와 원문 뷰어가 같은 근거 목록(A7·A8)을 따로 부른다. 같은 키를 쓰면 뷰어가 시트에서 받은 값을 먼저 보인다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/queryKeys.ts`(새 파일): `noticeDetailKeys`
  - `all: ['noticeDetail']`
  - 아래는 모두 `all` 뒤에 요청 값을 붙인다.
    - `summary(noticeId)`, `analysis(noticeId, scenario)`
    - `conditions(assessmentId, scenario)`, `ranking(assessmentId, scenario)`, `selectionMethods(noticeId, scenario)`
    - `info(noticeId)`, `schedule(noticeId, trackId)`, `housingUnits(noticeId, trackId)`
    - `housingUnit(noticeId, recruitUnitId, trackId)`, `conversions(noticeId, recruitUnitId, trackId)`
- `frontend/src/features/evidence/queryKeys.ts`(새 파일): `evidenceKeys`
  - `all: ['evidence']`
  - `list(subject)`: 대상 종류·id·assessmentId·noticeId만 넣는다. 제목 등 화면용 값은 넣지 않는다.
  - `fileAccess(fileId)`
- `frontend/src/api/queryState.ts`(새 파일): `getRequestState(query)`. `useQuery` 결과를 지금 훅이 돌려주는 `{ data, error, reload }`로 바꾼다.
  - `data`: 받은 값. 받기 전·실패면 null. 실패한 뒤 이전 값을 보이지 않는다(COM-04).
  - `error`: 다시 부르는 중이면 null(불러오는 중으로 보임).
  - `reload`: `refetch`.
  - 돌려주는 타입은 `RequestState`(지금의 `KeyedRequestState`와 같은 모양)다.
- `features/announcementDetail/hooks/` 7개(`useConditions`·`useRanking`·`useSelectionMethods`·`useNoticeInfo`·`useNoticeSchedule`·`useHousingUnits`·`useHousingUnit`)
  - `useQuery` + `getRequestState`.
  - 경로가 없으면(`assessmentId` null) `enabled: false`.
- `features/announcementDetail/hooks/useDepositConversions.ts`(새 파일): 주택 상세 화면 안에 있던 보증금 전환 요청(A18)을 훅으로 뺀다. 전환 가능한 행이 있을 때만 부르는 조건은 그대로다.
- `features/announcementDetail/screens/HousingDetailScreen.tsx`: 위 훅을 쓴다. 그 밖의 화면 코드는 바꾸지 않는다.
- `features/announcementDetail/hooks/useAnnouncementDetail.ts`
  - 요약 A14는 `useQuery`.
  - 판정은 `useQuery` 하나로 A1과 바뀐 유형 확인(`getRemovedMyTrackName`)을 함께 부른다(지금과 같음).
  - 보는 유형과 처음 1회 팝업
    - 그 공고의 판정을 처음 받았을 때와 `reloadAnalysis` 뒤에만 `defaultTrack`으로 정하고 팝업 여부를 정한다.
    - 앱 복귀 등으로 뒤에서 다시 받으면 보는 유형을 그대로 둔다. 그 유형이 새 판정에 없으면 `defaultTrack`으로 돌린다.
  - `reloadAnalysis`: 판정 캐시를 비우고 다시 부른다(지금처럼 받는 동안 판정을 비움). 409 다시 고르기도 이것을 쓴다.
  - A6 저장: `useMutation`. 성공·실패 뒤 처리는 지금과 같다. 성공하면 공고 목록(`noticeKeys.all`)을 무효화한다. 판정 배지가 바뀔 수 있어서다.
  - 돌려주는 값의 이름·뜻은 그대로다.
- `features/evidence/hooks/useEvidences.ts`: `useQuery`. 대상이 없으면 `enabled: false`.
- `features/evidence/hooks/useFileAccess.ts`: `useQuery`.
  - 앱 복귀 때 다시 받지 않는다(`refetchOnWindowFocus: false`). 새 서명 URL을 받으면 보던 PDF를 처음부터 다시 그리기 때문이다.
  - 캐시를 남기지 않는다(`gcTime: 0`). 다시 열 때 만료된 URL을 먼저 쓰지 않게 한다.
  - 만료 시 `reload`로 새로 받는 것은 그대로다.
- `frontend/src/hooks/useKeyedRequest.ts`: 지운다.
- `frontend/src/stores/README.md`
  - 서버 데이터는 모두 react-query로 정리한다. 「옮기는 중」, 「아직 옮기지 않은 화면」 문구를 지운다.
  - 상세가 다시 부르는 때와, 원문 파일 접근 예외를 적는다.
- 테스트: `getRequestState`(받기 전·성공·실패·다시 부르는 중)를 단위 테스트한다. 화면·훅 렌더 테스트 도구는 없어서 더하지 않는다.

## 다시 부르는 때(사용자 확인)

| 때 | 공고 상세·주택 상세·근거 | 원문 파일 접근 A9 |
| --- | --- | --- |
| 처음 열기, 보는 유형·주택 바꾸기 | 부른다(지금과 같음) | 부른다 |
| 같은 공고를 닫았다가 다시 열기 | 받아 둔 값을 먼저 보이고 새로 받는다 | 캐시 없이 새로 받는다 |
| 원문 뷰어·주택 상세에 갔다 돌아오기 | 그대로(요청 없음, 지금과 같음) | — |
| 앱이 배경에서 돌아옴 | 보이는 화면의 요청을 새로 받는다. 보는 유형·탭·스크롤은 그대로 | 다시 받지 않는다 |
| 「다시 시도」 | 그 요청만 다시 부른다(지금과 같음) | 같음 |

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock 웹 또는 에뮬레이터 mock(`EXPO_PUBLIC_USE_MOCK=true` 임시)
  - 상세 탭마다 내용이 나온다: 내 분석(조건·순위·선정 방식), 공고 정보, 일정·서류, 주택.
  - 유형 바꾸기 시트로 유형을 바꾸면 조건·순위·일정·주택이 그 유형으로 바뀐다. 해당 아님 확인 창이 지금처럼 뜬다.
  - mock 분석 시나리오로 처음 1회 팝업·다시 고르기가 지금처럼 뜬다.
  - 주택 상세의 임대 조건 표와 보증금 전환이 나온다. 임대 조건 근거 시트가 열린다.
  - 근거 시트에서 원문 뷰어로 가면 근거 목록이 바로 보인다. 원문 PDF가 열리고 형광펜·쪽 이동이 된다.
  - 앱을 배경에 뒀다 돌아오면 원문 PDF가 처음부터 다시 그려지지 않는다.
  - 공고를 닫았다 다시 열면 이전 내용이 먼저 보인다.
- 에뮬레이터 실서버(요청 기록용 로컬 프록시, 3단계와 같은 방법)
  - 상세가 오류 없이 나온다.
  - 원문 뷰어에 갔다 돌아오면 요청이 없다.
  - 앱 복귀 때 보이는 화면의 요청이 나가고 A9는 나가지 않는다.
- `useKeyedRequest`가 남지 않았는지 → `grep -rn useKeyedRequest frontend/src`가 비어 있다.

## 하지 않을 것

- 신청 관리(2단계, -206·-208)와 프로필 저장 뒤 무효화. 해당 저장 화면 티켓에서 한다.
- 상세 화면의 표시·문구·레이아웃 변경.
- 판정 실행 A2, 진행 상태 재조회(`retryAfterSeconds`) 등 지금 상세에 없는 기능.
- 화면·훅 렌더 테스트 도구 도입.

## 열린 질문

없음. 사용자가 추천안대로 정했다.

- 다시 부르는 때는 위 표대로다. 다시 열 때 받아 둔 판정을 먼저 보이고, 실패하면 이전 판정을 보이지 않는다(COM-04).
- A6 저장에 성공하면 `noticeKeys.all`을 무효화한다. 상세는 저장 뒤 판정을 다시 부르지 않는다(지금과 같음).
- 5단계(`useKeyedRequest` 삭제)를 이 MR에 함께 넣는다.
