# S15P31A303-717 — 재조회 실패 시 캐시된 이전 내용 유지

## 1. 머리말

- 티켓: [S15P31A303-717](https://ssafy.atlassian.net/browse/S15P31A303-717)
- 브랜치: `fix/S15P31A303-717-keep-cache-on-refetch-error`
- 계획서: [S15P31A303-717-keep-cache-on-refetch-error.md](../../plan/frontend/S15P31A303-717-keep-cache-on-refetch-error.md)
- 한 줄 요약: 다시 받다 실패해도 받아 둔 내용을 기본으로 유지하고, 판정(조건·예상 순위)만 이전 값을 숨긴다. 신청 관리 목록도 받아 둔 목록을 유지한다. 재조회 실패 안내는 넣지 않았다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `frontend/src/api/queryState.ts` | `getRequestState` 기본을 「유지」로 바꾸고 옵션 `hidesDataOnError` 추가 |
| `frontend/src/features/announcementDetail/hooks/useConditions.ts`, `useRanking.ts` | `hidesDataOnError: true`로 판정 예외 유지 |
| `frontend/src/features/application/screens/ApplicationListScreen.tsx` | 오류 화면 조건을 `isLoadingError`(받아 둔 목록 없이 실패)로 좁힘 |
| `frontend/src/stores/README.md` | `getRequestState` 설명을 새 기본값과 판정 예외로 갱신 |
| 테스트 | `queryState.test.ts` 수정, `ScheduleScreen.test.tsx` 수정, `ApplicationListScreen.test.tsx` 신규 |

## 3. 코드

- **기준**: 낡은 값을 보면 사용자가 잘못 판단할 수 있는 조회만 숨긴다. 지금은 판정(조건 A3·예상 순위 A4)뿐이다. 그래서 숨김을 기본에서 빼고 옵션으로 명시하게 했다.
- **`getRequestState`**: 받아 둔 값이 있으면 `data`를 그대로 두고 `error`는 `null`이다. `error`는 보여 줄 값이 없을 때만 채운다. 기존 화면은 `error`가 있을 때 오류 화면을 그리므로, 화면 코드를 고치지 않아도 이전 내용을 그린다. 일정 화면(`ScheduleScreen.tsx`)도 그래서 코드를 바꾸지 않았다. 다시 부르는 중에는 `error`가 `null`이다(기존과 같음).
- **옵션 `hidesDataOnError`**: 켜면 기존 동작이다(실패하면 `data`는 `null`, `error`를 채움).
- **신청 관리 목록**: `useQuery` 결과를 직접 쓰므로 조건을 `isError`에서 `isLoadingError`로 바꿨다. React Query v5는 다시 받기 실패에도 `isError`가 참이라, 이전에는 목록이 사라지고 오류 화면이 떴다.
- **안내 없음**: 처음에는 「최신 정보를 불러오지 못했어요 · 다시 시도」 안내를 만들었으나, 사용자 결정으로 뺐다. 재조회 실패는 화면에 따로 드러나지 않는다.
- **영향받는 화면**: `getRequestState`를 쓰는 공고 상세 탭(공고 정보·일정·주택·단지·평면·선정 방식·보증금 전환), 통근, 증빙, 찜, 서류 체크, 일정은 이제 다시 받다 실패하면 이전 내용을 그대로 보인다. 이전에는 오류 화면이었다.
- **테스트**: 713의 실제 `QueryClient` 재현 테스트는 같은 실패 결과로 기본(유지)과 판정 옵션(숨김)을 함께 확인하도록 바꿨다. 두 화면 테스트는 캐시가 있는 재조회 실패 → 이전 내용 유지(오류 화면 없음), 그리고 캐시가 없는 첫 실패 → 오류 화면을 확인한다. 신청 관리 목록 테스트는 카드·알림 동의·중복신청 안내 등 화면 바깥 의존을 대체했다. 기관 로고 이미지를 불러오는 종료 카드와 저장됨 카드는 Jest에서 `@/assets` 경로가 풀리지 않아 빈 컴포넌트로 바꿨다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci --prefer-offline --no-audit` | 성공 |
| `npm test -- --runInBand src/api/queryState.test.ts src/features/schedule/screens/ScheduleScreen.test.tsx src/features/application/screens/ApplicationListScreen.test.tsx` | 성공: 14개 통과 (안내 제거 후) |
| `npm run typecheck` | 성공 (안내 제거 후) |
| `grep "REFRESH_FAILED\|refreshError\|RefreshFailedNotice\|getRefreshError" src` | 남은 참조 없음 |
| `grep "hidesDataOnError: true"` | `useConditions.ts`, `useRanking.ts` 두 곳뿐 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| `npm test -- --ci --runInBand` | 성공: 75개 스위트, 900개 테스트 통과 |
| `npx expo export --platform android` | 성공 |
| `git diff --check` | 성공 |

- 명령은 `frontend`에서 실행했다. `git diff --check`·`grep "hidesDataOnError"`는 워크트리 루트에서 실행했다.
- 위 검사는 모두 안내를 뺀 최종 코드로 실행했다. 안내를 넣었던 중간 버전에서는 lint(테스트 mock 이름 3곳)·서식(테스트 2개)이 걸려 고쳤고, 그 수정은 최종 코드에 남아 있다.
- 최신 기준 브랜치 반영: 커밋 뒤 `origin/develop`(`346842c7`)으로 rebase했다. 충돌은 없었다. 새로 들어온 변경에 프런트엔드 파일 37개(일정·신청 관리 화면 포함, S15P31A303-710 등)가 있어 rebase 뒤 `lint`·`format:check`·`typecheck`·전체 `npm test`(77개 스위트, 903개 통과)·`expo export`를 다시 실행했고 모두 성공했다. `package.json`·`package-lock.json` 변경은 없었다.
- 생략·실행 불가 항목: 실제 기기·서버 재현은 하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. Jira 완료 처리는 실제 머지 후 확인한다.
- 남은 작업·위험:
  - 재조회 실패를 알리지 않으므로 사용자는 보이는 내용이 낡았는지 알 수 없다.
  - API 명세 4667행(신청 기록: 이전 내용 + 안내)과 3489행(일정: 달력 자리에 다시 시도)이 구현과 다르다. 명세를 고칠지 정해야 한다.
  - `getRequestState`를 쓰지 않는 화면(홈, 공고 목록, 공고 요약·판정 A2, 신청 상세, 프로필 등)은 바꾸지 않았다. 공고 요약·판정(`useAnnouncementDetail`)은 이전처럼 실패하면 비운다.
  - 공용 코드 변경이라 머지 전 담당자 승인이 필요하다(담당자 미확인).
- 전달 상태: 커밋·push·MR 생성. 머지 없음.
