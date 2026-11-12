# S15P31A303-713 — 재조회 실패 시 캐시 화면 전달 상태 재현 테스트

## 티켓·완료 기준

- 티켓: [S15P31A303-713](https://ssafy.atlassian.net/browse/S15P31A303-713)
- 브랜치: `chore/S15P31A303-713-cache-refetch-test` (`origin/develop` 0aea4532 기준)
- 완료 기준:
  - [ ] 첫 조회는 성공하고 두 번째 조회만 실패하는 자동 테스트를 추가한다.
  - [ ] 재조회 실패 후 캐시 데이터와 화면용 상태를 확인한다.
  - [ ] 테스트를 실행하고 결과 및 확인 범위를 기록한다.

## 왜 필요한가

캐시된 내용이 보인 뒤 재조회 실패로 화면에 전달되는 데이터가 숨겨질 수 있는지, 실제 React Query 상태 변화로 확인한다. 기존 테스트는 실패 상태를 수동으로 구성하므로 실제 조회 과정은 검증하지 않는다.

## 할 일 — 파일 단위

- `frontend/src/api/queryState.test.ts`: 독립적인 `QueryClient`와 `QueryObserver`, 테스트용 조회 함수로 첫 조회 성공과 재조회 실패를 재현한다. 첫 성공, 실패 전 캐시 표시, 실패 후 캐시와 `getRequestState`의 `data`·`error`를 확인한다. 재시도는 테스트에서 끈다.
- `frontend/package.json`, `frontend/package-lock.json`: 사용자가 승인한 UI 테스트 도구 `@testing-library/react-native` 13.3.3과 React 19.2.3에 맞는 `react-test-renderer` 19.2.3을 개발 의존성으로 추가한다.
- `frontend/src/features/schedule/screens/ScheduleScreen.test.tsx`: 실제 일정 화면과 React Query를 사용해 캐시된 일정 표시 → 진입 시 재조회 대기 → 실패 후 오류 화면 전환을 검증한다. API 응답과 관심 지역·내비게이션 등 외부 환경은 테스트에서 제어한다.
- `docs/result/frontend/S15P31A303-713-cache-refetch-test.md`: 실행한 검증과 확인 범위·남은 위험을 기록한다.

## 검증 — 단계 → 확인 방법

- 재현 테스트 → `frontend`에서 `npm test -- --runInBand src/api/queryState.test.ts` 실행. 실제 동작을 단언하는 테스트의 통과 여부와 캐시 및 화면 전달 상태를 기록한다.
- UI 테스트 도구 설치 확인 → `npm ls @testing-library/react-native react-test-renderer`로 직접 의존성과 버전을 확인한다.
- 렌더링 호환성 → 일정 화면 통합 테스트에서 React Native Testing Library와 실제 화면 렌더링을 확인한다.
- 일정 화면 통합 재현 → `npm test -- --runInBand src/features/schedule/screens/ScheduleScreen.test.tsx`로 캐시된 일정, 진행 중 유지, 재조회 실패 후 캐시 보존과 오류 화면을 검증한다.
- 프런트엔드 검사 → CI의 검사 묶음에 맞춰 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npx expo export --platform android`, `npm test -- --ci --runInBand`를 실행하고 결과를 기록한다. 환경 제약이 있으면 사유를 기록한다.
- 일정 화면의 컴포넌트 렌더링까지 검증하지만 실제 기기, 네트워크 또는 과거 장애 원인을 증명하지 않는다.

## 하지 않을 것

- 실제 API, 화면 처리, 캐시 정책 변경 및 버그 수정. 승인된 UI 테스트 도구 외 의존성 추가.
- 실제 서버 요청, 커밋, push, MR 생성.

## 열린 질문

- 없음.
