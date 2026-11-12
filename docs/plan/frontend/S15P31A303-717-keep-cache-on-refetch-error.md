# S15P31A303-717 — 재조회 실패 시 캐시된 이전 내용 유지

## 티켓·완료 기준

- 티켓: [S15P31A303-717](https://ssafy.atlassian.net/browse/S15P31A303-717)
- 브랜치: `fix/S15P31A303-717-keep-cache-on-refetch-error` (`origin/develop` 5c6b9977 기준)
- 완료 기준:
  - [ ] `getRequestState`는 기본으로 재조회가 실패해도 받아 둔 값을 유지하고 오류를 돌려주지 않는다.
  - [ ] 판정(조건 `useConditions`, 예상 순위 `useRanking`)은 재조회가 실패하면 이전 판정을 보이지 않는다.
  - [ ] 받아 둔 값이 없는 첫 조회 실패는 기존처럼 오류 화면 + 「다시 시도」다.
  - [ ] 신청 관리 목록도 재조회가 실패하면 받아 둔 목록을 그대로 보인다.
  - [ ] 713 테스트를 새 기본 동작과 판정 예외에 맞게 고치고, 일정·신청 관리 목록의 재조회 실패 테스트를 둔다.
  - [ ] `lint`, `format:check`, `typecheck`, `expo export`, 전체 `npm test`를 실행하고 결과를 기록한다.

## 왜 필요한가

앱 복귀·탭 진입 등으로 뒤에서 다시 받다가 실패하면, 보던 내용이 오류 화면으로 바뀐다(713에서 재현). 연결이 약한 곳에서 가장 자주 생기는 경우인데, 이미 받은 내용까지 잃는다.

원인은 `getRequestState`가 판정에만 필요한 규칙(이전 판정을 대신 보이지 않음)을 모든 조회에 적용하는 것이다. 신청 관리 목록은 `getRequestState`를 쓰지 않지만 `isError`로 바로 오류 화면을 그려 같은 문제가 있다.

## 결정

- **기준**: 낡은 값을 보면 사용자가 잘못 판단할 수 있는 조회만 숨긴다. 지금은 판정(조건·예상 순위)이 여기에 해당한다. 나머지는 받아 둔 값을 유지한다.
- **기본값 전환**: `getRequestState`의 기본을 「유지」로 바꾸고, 숨김은 옵션 `hidesDataOnError`로 명시한다. 값이 있을 때는 `error`를 비우므로, 기존 화면 코드는 고치지 않아도 이전 내용을 그린다.
- **안내 없음**: 재조회 실패를 따로 알리지 않는다. 받아 둔 내용을 그대로 보일 뿐이다(사용자 결정).

## 할 일 — 파일 단위

- `frontend/src/api/queryState.ts`: `getRequestState(query, { hidesDataOnError })`. 기본은 받아 둔 값을 유지하고, `error`는 보여 줄 값이 없을 때만 채운다. 옵션을 켜면 기존 동작이다.
- `frontend/src/features/announcementDetail/hooks/useConditions.ts`, `useRanking.ts`: `hidesDataOnError: true`를 넘긴다.
- `frontend/src/features/application/screens/ApplicationListScreen.tsx`: 오류 화면 조건을 `isError`에서 `isLoadingError`(받아 둔 값 없이 실패)로 바꾼다.
- `frontend/src/stores/README.md`: `getRequestState` 설명을 새 기본값과 판정 예외로 고친다.
- `frontend/src/api/queryState.test.ts`: 기본 동작 테스트를 「유지」로 바꾸고, 판정 옵션 테스트와 713의 실제 `QueryClient` 재현 테스트(옵션 켬·끔)를 둔다.
- `frontend/src/features/schedule/screens/ScheduleScreen.test.tsx`: 재조회 실패 뒤 일정이 그대로 보이는지, 캐시 없는 첫 실패는 오류 화면인지 확인한다.
- `frontend/src/features/application/screens/ApplicationListScreen.test.tsx`(신규): 같은 두 경우를 확인한다.
- `docs/result/frontend/S15P31A303-717-keep-cache-on-refetch-error.md`: 실행한 검증과 확인 범위를 기록한다.

## 검증 — 단계 → 확인 방법

- 상태 변환 → `npm test -- --runInBand src/api/queryState.test.ts`. 기본은 유지, 옵션을 켜면 숨김.
- 판정 예외 → `useConditions`·`useRanking`만 `hidesDataOnError`를 쓰는지 검색으로 확인한다.
- 두 화면 → 각 화면 테스트를 실행한다.
- 나머지 호출 → 전체 `npm test -- --ci --runInBand`로 기존 테스트가 깨지지 않는지 확인한다.
- 프런트엔드 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npx expo export --platform android`.
- 실제 기기·서버로는 확인하지 않는다.

## 하지 않을 것

- 재조회 실패 안내(배너·토스트 등) 추가.
- 판정 표시 정책 변경. `useAnnouncementDetail`의 판정(A2) 조회는 `getRequestState`를 쓰지 않으므로 손대지 않는다.
- 홈·공고 목록·프로필·신청 상세 등 `getRequestState`를 쓰지 않는 다른 화면의 재조회 실패 처리.
- API 명세 수정, 캐시 정책(`staleTime`, `retry`) 변경, 새 의존성.
- 커밋, push, MR 생성(별도 승인).

## 열린 질문

- API 명세는 신청 기록 조회 실패(4667행)에 「이전 내용 + 최신 정보를 불러오지 못했어요 · 다시 시도」를, 일정 조회 실패(3489행)에 「달력 자리에 다시 시도」를 적고 있다. 안내를 넣지 않기로 했으므로 두 행이 구현과 다르다. 명세를 고칠지 정한다.
- 공용 코드(`queryState.ts`)의 기본 동작이 바뀐다. 머지 전 승인받을 담당자를 MR 전에 확인한다.
