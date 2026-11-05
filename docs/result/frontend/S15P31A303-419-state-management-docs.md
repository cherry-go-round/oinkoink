# S15P31A303-419 — 상태 관리 도구 방향 정하기와 문서 맞추기

## 1. 머리말

- 티켓: [S15P31A303-419](https://ssafy.atlassian.net/browse/S15P31A303-419) (진행 중)
- 브랜치: `docs/S15P31A303-419-state-management-docs` (develop `b7fd483`에서 분리)
- 계획서: [S15P31A303-419 계획](../../plan/frontend/S15P31A303-419-state-management-docs.md)
- 한 줄 요약: zustand는 쓰지 않기로 하고 문서를 지금 코드(Context, 저장 모듈 + 훅, 화면 안 상태)에 맞췄다. react-query는 도입하기로 하고 도입 계획을 계획서에 적은 뒤 구현 티켓 [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453)을 만들었다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/stores/README.md` | 다시 씀. 상태 종류별로 두는 곳(화면 안 `useState`·`useReducer` / Context / 저장 모듈 + 훅 / 도메인 훅)과 예를 표로 정리. 서버 데이터는 react-query로 옮기기로 했고 아직 설치 전이라 `useKeyedRequest`를 쓴다고 적음 |
| `frontend/README.md` | 폴더 구조의 `stores/` 설명을 「상태를 어디에 두는지 안내(전역 상태 라이브러리 없음)」로 |
| `docs/plan/frontend/S15P31A303-419-state-management-docs.md` | 방향 결정과 이유, react-query 도입 계획(의존성·공통 설정·옮기는 순서·검증·위험) |
| Jira | -453 생성(작업, Medium, SP 3, `FE`·`Refactor`·`COM`), -419가 -453을 막는 관계로 연결 |

## 3. 코드

문서 전용 작업이다.

- **방향을 둘로 나눈 이유**: 근거가 도구마다 달랐다.
  - zustand: 여러 화면이 함께 쓰는 상태는 로그인 세션(`AuthProvider` Context)과 관심 지역(기기 저장 + 화면 들어올 때 다시 읽기)뿐이고 문제가 없다. 쓸 곳이 없는 의존성은 넣지 않는다.
  - react-query: 명세 「홈 호출 구성」·「신청 관리 호출 구성」이 탭 복귀 재조회와 저장 뒤 여러 화면 재조회(B4 뒤 B1·B2 두 탭·B3)를 요구한다. `useKeyedRequest`는 요청 키가 같으면 다시 부르지 않고 다른 화면 요청을 무효로 만들 수 없다. 홈은 지금도 탭 복귀 재조회가 빠져 있다.
- **경위**: 두 도구는 -41(10/16) 프로젝트 생성 때 "쓰는 티켓에서 넣는다"는 예정으로 적혔다. -192·-194·-195가 설치를 미뤘고 -202(11/01)에서 만든 `useKeyedRequest`가 퍼졌다. 쓰지 않기로 정한 기록은 없었다.
- **문서가 코드와 맞도록**: react-query는 아직 설치 전이라 `stores/README.md`에 "옮기기로 했다(-453, 아직 설치 전)", "공통 설정이 들어온 뒤 새 화면부터"로 적었다. -453 구현이 끝나면 그 문구를 고친다(도입 계획 5단계).
- **버전**: `@tanstack/react-query` `5.104.5`(2026-10-19 배포, peer React `^18 || ^19`). 최신 `5.106.0`은 11/04 배포라 2주가 안 돼 고르지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 문서에 적은 경로 존재 확인 | `useOnboardingAnswers.ts`(useReducer)·`AuthProvider.tsx`·`api/tokenStorage.ts`·`useInterestRegions.ts`·`hooks/useKeyedRequest.ts`·계획서 링크 모두 있음. 필터 시트는 `useState` |
| `git grep -i -E "zustand\|react-query\|tanstack"`(계획서·결과 문서 제외) | `frontend/src/stores/README.md`에만 남음(새 설명). `frontend/README.md`의 zustand 언급은 없어짐 |
| `npm run format:check` (`frontend/`) | 통과(`stores/README.md`는 prettier로 표 정렬) |
| `npm view @tanstack/react-query` | 최신 5.106.0(11/04), 5.104.5(10/19), peer React `^18 \|\| ^19` 확인 |

- 생략: `typecheck`·`lint`·`test`. 코드·의존성을 바꾸지 않은 문서 전용 작업이다. 계획서·결과 문서(`docs/`)는 저장소 prettier 검사 범위 밖이고 기존 문서 형식을 따랐다.
- 최신 기준 브랜치 반영 여부: develop `b7fd483`에서 분리. push 전 origin/develop `9fa5eab`(-331 온보딩 저장 등, 고친 문서와 겹치는 파일 없음)로 rebase하고 `format:check`를 다시 통과했다. 새로 들어온 코드에도 zustand·react-query·새 Context가 없어 문서 내용은 그대로 맞다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 도입 쪽 「의존성 추가·적용 범위를 별도 계획서로 확인받는다」는 이 계획서의 「react-query 도입 계획」으로 확인받았고, 구현은 -453에서 한다.
- 남은 작업·위험:
  - -453 구현 전까지 문서상 "옮기기로 했다"와 코드(`useKeyedRequest`)가 함께 있다. 구현이 길어지면 문구를 다시 확인한다.
  - FE 팀원(조은진·이가은)에게 방향을 공유해야 한다. 이견이 있으면 -453 시작 전에 다시 정한다.
- 전달 상태: 커밋·push 완료, develop 대상 MR 생성. 머지는 사람이 한다. 팀원 공유 메시지는 사용자가 직접 보낸다.
