# S15P31A303-384 — FE 단위 테스트 환경 구성·CI 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-384
- 브랜치: `ci/S15P31A303-384-fe-unit-test`
- 완료 기준:
  - [ ] frontend에 테스트 러너 설치와 `npm test` 스크립트 추가
  - [ ] 순수 로직(접수일·금액·문구 표기, API 응답 처리) 단위 테스트 작성, 로컬 통과
  - [ ] `.gitlab-ci.yml` test 단계에 FE 테스트 job 추가, MR 파이프라인 통과
  - [ ] 테스트 작성·실행 방법을 frontend 문서에 기록

## 왜 필요한가

CI에서 FE는 `fe-lint`(lint·format·typecheck)와 `fe-build`(`expo export`)만 돌아간다. `.gitlab-ci.yml`에는 "package.json에 test 스크립트가 없다. 생기면 test 단계 job을 추가한다"라는 주석이 있고, 실제로 `frontend/`에는 테스트 러너, `test` 스크립트, 테스트 파일이 모두 없다.

그래서 D-day 계산이나 접수일 문구처럼 FE가 직접 정하는 로직이 바뀌어도 타입만 맞으면 CI가 통과한다. 이번 작업에서는 러너를 깔고, 그런 로직부터 테스트로 묶어 MR마다 돌게 한다.

## 할 일 — 파일 단위

- `frontend/package.json`, `frontend/package-lock.json`
  - `npx expo install --dev jest-expo jest @types/jest`로 SDK 57에 맞는 버전을 설치한다. `jest-expo@57`이 요구하는 peer `@react-native/jest-preset`(^0.86.3)도 함께 맞춘다.
  - `scripts`에 `"test": "jest"`를 추가한다.
  - `jest` 설정은 별도 파일 없이 package.json에 `"jest": { "preset": "jest-expo" }`로 둔다.
- 테스트 파일은 대상 파일 옆에 `<이름>.test.ts`로 둔다. `src/app/` 아래에는 두지 않는다(expo-router가 라우트로 읽는다). 대상은 팀에 공유된 FE 단위 테스트 도입 제안서의 "처음 테스트할 곳"을 따른다.
  - `frontend/src/features/announcements/receipt.test.ts`
    - `getReceiptLine`: `dateStatus` 4가지, 회차가 여러 개일 때, 수시 접수, 시작·끝 중 하나만 있을 때
    - `getReceiptBadge`: 확정이 아니면 `null`, 내일 시작, N일 뒤 시작, 접수 중 마감(오늘 마감 포함)
  - `frontend/src/features/announcementDetail/labels.test.ts`
    - 금액·면적: `formatManUnit`, `formatWon`, `formatWonRange`, `getAreaText`. 경계값(0원, 만 원 미만, 만 단위로 딱 떨어지는 값)을 넣는다
    - 값 상태 문구: `getRentStatusText`, `getRentAmountText`. `RentValueStatus` 값마다 하나씩 넣는다
    - 조건 표기: `getConditionName`, `getComparisonText`
    - 일정: `getScheduleDateText`, `getScheduleDeadlineText`
    - 조사: `getDirectionalParticle`·`hasFinalConsonant`는 공개 함수가 아니다. 그래서 이 함수를 쓰는 공개 함수의 문구로 확인하고, 테스트만을 위해 export하지 않는다
      - 으로/로: `getRankStepCopy`. 받침 없음 → 「로」, 받침 있음 → 「으로」, ㄹ 받침 → 「로」
      - 을/를: `getMissingFieldsPhrase`. 받침 유무
  - `frontend/src/api/client.test.ts`: `requestApi`
    - `./config`를 `jest.mock`으로 바꿔 실 API 경로(`isMockApi = false`)를 태운다. `fetch`는 `jest.fn`으로 바꾼다
    - 성공이면 `data`를 돌려준다
    - `success: false`면 `ApiError`(status 200, 서버 `code`)를 던진다
    - HTTP 401·404·409면 `ApiError`의 status와 서버 `code`가 그대로이고, 본문이 없으면 `HTTP_<status>`가 된다
    - 네트워크 오류면 status 0, `NETWORK_ERROR`
    - 쿼리 배열은 같은 이름을 반복해서 붙인다
    - 토큰이 있으면 `Authorization` 헤더를 붙인다
- `.gitlab-ci.yml`: 128행 주석을 지우고 `fe-test` job을 추가한다.
  - `extends: .fe`, `stage: test`, `timeout: 10m`, `script: npm test -- --ci`
  - 실행 조건은 `.fe-rules`를 그대로 쓴다. 다른 FE job과 같다.
- `frontend/README.md`: "테스트" 절을 추가한다. 실행 명령(`npm test`), 파일 위치·이름 규칙, `src/app/`에 두지 않는 이유, 지금은 순수 로직만 대상이라는 점을 적는다.
- ESLint·tsconfig: 테스트 파일에서 `describe`·`expect`를 lint나 typecheck가 모르는 이름으로 잡으면 그때만 고친다. tsconfig는 `@types/jest` 설치로 해결될 것으로 본다. 미리 바꾸지 않는다.

## 검증 — 단계 → 확인 방법

- `frontend/`에서 `npm test` → 새 테스트가 모두 통과
- 실패 확인: `formatWon`의 기대값 하나를 임시로 틀리게 바꿔서 실패하는지 본다. 확인 뒤 되돌리고 커밋하지 않는다
- `npm run lint`, `npm run format:check`, `npm run typecheck` → 테스트 파일을 포함해 통과
- `npx expo export --platform android` → 테스트 파일이 번들에 영향을 주지 않고 빌드 성공
- CI: push 뒤 MR 파이프라인에서 `fe-test`가 실행되고 통과하는지 확인한다(push는 별도 허락)

## 하지 않을 것

- 컴포넌트·화면 렌더링 테스트(`@testing-library/react-native`). 러너가 자리 잡은 뒤 별도 티켓으로 다룬다
- e2e 테스트. S15P31A303-56(김예원) 범위다
- 커버리지 수치 기준이나 CI 커버리지 리포트
- 테스트를 쉽게 하려고 기존 소스 코드를 리팩터링하는 일. 테스트 중 버그를 찾으면 고치지 않고 알린다
- 위 세 파일 외 다른 로직 파일(`utils/date.ts`, `filters.ts`, `home/statusFlow.ts` 등)의 테스트. `labels.ts`에서도 위에 적지 않은 함수(트랙·히어로·판정 단계 문구 등)는 이번에 다루지 않는다
- 「새 계산·문구 함수는 같은 MR에 테스트」 규칙을 `frontend/AGENTS.md`에 추가하는 일. 제안서 논의 4번이라 팀 결정 뒤 따로 반영한다
- `fe-test`에 `allow_failure`를 거는 일. 다른 파트의 test job처럼 처음부터 실패하면 머지를 막는다. 팀이 결과만 보기로 정하면 그때 바꾼다

## 열린 질문

1. **브랜치 분리**: 지금 체크아웃은 `ci/S15P31A303-238-judgment-answer-ci`이고, 238과 다른 티켓들의 미커밋 변경이 남아 있다(`docs/README.md`, 계획서·결과 문서 여러 개). 이 상태에서 `develop` 기준으로 새 브랜치를 만들면 그 변경도 함께 따라온다. 그래서 계획서만 우선 현재 체크아웃에 만들었다. 어떻게 나눌지 정해 주어야 한다.
   - (추천) 별도 worktree에서 `origin/develop` 기준으로 `ci/S15P31A303-384-fe-unit-test`를 만들고, 이 계획서도 그쪽으로 옮긴다. 지금 체크아웃의 변경은 건드리지 않는다.
   - 또는 지금 변경을 먼저 정리(커밋)한 뒤 이 체크아웃에서 브랜치를 바꾼다.
