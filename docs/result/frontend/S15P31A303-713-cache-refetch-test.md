# S15P31A303-713 — 재조회 실패 시 캐시 화면 전달 상태 재현 테스트

## 1. 머리말

- 티켓: [S15P31A303-713](https://ssafy.atlassian.net/browse/S15P31A303-713)
- 브랜치: `chore/S15P31A303-713-cache-refetch-test`
- 계획서: [S15P31A303-713-cache-refetch-test.md](../../plan/frontend/S15P31A303-713-cache-refetch-test.md)
- 한 줄 요약: 재조회가 실패하면 React Query 캐시는 이전 데이터를 유지하지만 `getRequestState`는 화면용 `data`를 `null`로 반환하며, 일정 화면에서는 기존 일정 대신 오류 안내가 표시된다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `frontend/src/api/queryState.test.ts` | 실제 `QueryClient`와 `QueryObserver`를 사용하는 재조회 실패 재현 테스트 추가 |
| `frontend/package.json`, `frontend/package-lock.json` | UI 테스트용 `@testing-library/react-native` 13.3.3과 `react-test-renderer` 19.2.3 추가 |
| `frontend/src/features/schedule/screens/ScheduleScreen.test.tsx` | 실제 일정 화면과 쿼리 캐시를 사용해 재조회 실패 전후 화면 전환 검증 |

## 3. 코드

- 테스트용 조회 함수는 첫 호출에 성공하고 두 번째 호출은 대기하다 실패한다. 재시도를 꺼 호출 횟수를 통제한다.
- 실패 전과 재조회 중에는 화면용 상태에 이전 공고가 있다. 실패 뒤에는 `isRefetchError`가 참이고 쿼리 결과와 캐시에 이전 공고가 남지만, 화면용 상태의 `data`는 `null`, `error`는 재조회 오류다.
- 일정 화면 테스트는 캐시에 일정을 미리 채우고 진입 시 자동 재조회가 대기하도록 한다. 대기 중 기존 일정이 보이며, 요청을 실패시키면 캐시는 유지되지만 일정 본문 대신 오류 안내와 다시 시도 버튼이 표시된다.
- 테스트는 일정 API 함수와 내비게이션·관심 지역·안전 영역·아이콘을 대체한다. 화면의 쿼리와 상태 변환, 달력 및 오류 UI는 실제 코드를 사용한다. 테스트 클라이언트의 재시도 대기만 0으로 설정했다.
- 라이브러리 확인용 `ErrorState` 단독 렌더링 테스트는 사용자의 요청으로 제거했다. 실제 API나 화면 코드는 변경하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm ci --prefer-offline --no-audit` | 성공. 일부 의존성 지원 종료 및 설치 스크립트 미승인 경고가 출력됨 |
| `npm install --save-dev --save-exact @testing-library/react-native@13.3.3 react-test-renderer@19.2.3 --no-audit` | 성공. 설치 스크립트 미승인 경고 출력 |
| `npm ls @testing-library/react-native react-test-renderer` | 성공. 직접 의존성 버전 및 공유 렌더러 확인 |
| `npm test -- --runInBand src/api/queryState.test.ts` | 성공: 6개 테스트 통과 |
| `npm test -- --runInBand src/components/ErrorState.render.test.tsx` | 성공: 라이브러리 확인용 테스트 실행 후 해당 파일 제거 |
| `npm test -- --runInBand src/features/schedule/screens/ScheduleScreen.test.tsx` | 성공: 캐시된 일정 → 재조회 실패 → 오류 안내 전환 및 캐시 유지 확인 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npx expo export --platform android` | 성공: Android JS 번들 생성 |
| `npm test -- --ci --runInBand` | 성공: 73개 스위트, 878개 테스트 통과 (확인용 테스트 제거 후) |
| `git diff --check` | 성공 |

- 명령은 `frontend`에서 실행했다. `git diff --check`는 워크트리 루트에서 실행했다.
- 최신 기준 브랜치 반영 여부: 워크트리는 `origin/develop`의 `0aea4532`에서 생성했다. 검사 후 fetch한 원격은 `24c8d6dc`로 갱신되었으며 두 커밋 사이의 변경은 `docs/demo/`와 백엔드 결과 문서뿐이다. 미커밋 변경을 보존하기 위해 rebase하지 않았다.
- 생략·실행 불가 항목: 실제 기기·실제 서버로 재현 및 당시 서버 로그 확인은 범위 밖이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. Jira 완료 처리는 실제 머지 후 확인한다.
- 남은 작업·위험: 일정 외 화면은 UI 통합 테스트하지 않았다. 표시 정책은 별도 판단이 필요하며 판정 데이터의 명세상 예외와 구분해야 한다. 실제 발생 원인은 확인되지 않았다.
- 전달 상태: 미커밋, push·MR·머지 없음. 최신 기준 반영과 커밋은 별도 승인 필요.
