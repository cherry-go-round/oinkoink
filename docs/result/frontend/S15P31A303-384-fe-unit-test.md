# S15P31A303-384 — FE 단위 테스트 환경 구성·CI 연동

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-384
- 브랜치: `ci/S15P31A303-384-fe-unit-test`
- 계획서: [S15P31A303-384-fe-unit-test.md](../../plan/frontend/S15P31A303-384-fe-unit-test.md)
- 한 줄 요약: `frontend/`에 Jest(`jest-expo`)를 설치했다. 접수일·금액·문구 표기와 API 응답 처리 테스트 50개를 넣었고, CI test 단계에 `fe-test` job을 추가했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/package.json`, `frontend/package-lock.json` | devDependencies에 `jest`(~29.7.0), `jest-expo`(~57.0.6), `@types/jest`(29.5.14)를 추가했다. `"test": "jest"` 스크립트와 `"jest": { "preset": "jest-expo" }`를 넣었다 |
| `frontend/tsconfig.json` | `"types": ["jest"]`를 추가했다 |
| `frontend/src/features/announcements/receipt.test.ts` | 새 파일. `getAsOfDate`, `getReceiptLine`, `getReceiptBadge` 테스트 |
| `frontend/src/features/announcementDetail/labels.test.ts` | 새 파일. 금액·면적, 값 상태, 조건 표기, 조사, 일정 문구 테스트 |
| `frontend/src/api/client.test.ts` | 새 파일. `requestApi`의 성공·실패·쿼리·헤더 테스트 |
| `.gitlab-ci.yml` | "FE test job은 두지 않는다" 주석을 지우고 `fe-test` job을 추가했다 |
| `frontend/README.md` | 스크립트 표에 `npm test`를 추가하고 "테스트" 절을 새로 썼다 |

## 3. 코드

### 테스트 러너

- `npx expo install --dev jest-expo jest @types/jest`로 설치했다. SDK 57에 맞는 버전을 Expo가 골랐다. `jest-expo@57`의 peer인 `@react-native/jest-preset@0.86.3`은 `react-native`에 이미 들어 있어 따로 넣지 않았다.
- Jest 설정은 프리셋 한 줄뿐이라 별도 `jest.config.js` 없이 `package.json`에 두었다.
- `package-lock.json`의 diff가 크다(+7,320 / −4,015줄). 기존 패키지와 비교해 보면 삭제·버전 변경은 0건이고, 새로 추가된 패키지 232개만 있다. 삭제 줄은 기존 항목의 위치가 바뀌면서 생긴 것이다.

### tsconfig `types`

TypeScript 6부터 `types` 기본값이 빈 배열이다. 그래서 `@types/jest`를 설치해도 `describe`·`expect`를 찾지 못해 `npm run typecheck`가 실패했다. `"types": ["jest"]`를 명시해서 해결했다.

- 앱 코드에서도 Jest 전역 이름이 타입상으로는 보이게 된다. 실제로 쓰면 런타임에 실패하지만, 지금은 테스트 파일 말고는 쓰는 곳이 없다.
- 테스트 파일만 따로 tsconfig를 두는 방법도 있다. 다만 `npm run typecheck` 하나로 모두 검사하는 지금 구성을 유지하는 쪽을 택했다.

### 테스트 대상

팀에 공유된 제안서의 "처음 테스트할 곳"을 따랐다.

- **`receipt.ts`**
  - 확정되지 않은 일정 3가지
  - 회차가 여러 개일 때, 수시 접수, 시작·끝 중 하나만 있을 때
  - D-day: 내일 시작, N일 뒤 시작, 월 경계 마감, 오늘 마감(시각 있음·없음), 마감이 지났을 때
- **`labels.ts`**
  - 금액: `0`, `9,500원`, `1만 원`, `4만 2,000원`, `3,120만 원`과 범위 표기
  - 면적: 반올림
  - 값 상태 5가지
  - 조건 표기: `RANK=2,3` → `2·3순위`
  - 조건 이름 고르는 순서
  - 상한을 넘었을 때 차이 문구
  - 일정 날짜 줄과 마감 안내
- **조사**: `getDirectionalParticle`·`hasFinalConsonant`는 export하지 않고 공개 함수의 문구로 확인했다.
  - 으로/로: `getRankStepCopy`의 근거 문장. 받침 없음 → 로, 받침 있음 → 으로, ㄹ 받침 → 로
  - 을/를: `getMissingFieldsPhrase`
- **`client.ts`**
  - `./config`를 `jest.mock`으로 바꿔 실 API 경로를 태우고, `globalThis.fetch`는 `jest.fn()`으로 바꿨다.
  - 확인한 것: 성공, `success: false`, HTTP 401·404·409, 본문 없는 500(`HTTP_500`), 네트워크 오류(status 0), 쿼리 배열 반복·`undefined` 제외, 토큰·JSON 헤더

테스트용 도우미 함수 이름은 FE 네이밍 규칙의 동사(`create`·`get`·`set`)를 따랐다. `createReceipt`, `createComparison`, `createEvent`, `getApiError`, `setFetchResponse`.

### CI

`fe-test`는 `fe-lint`처럼 `.fe`를 이어받는다. 같은 `npm ci`와 캐시, 같은 실행 조건(`.fe-rules`)을 쓴다. `--ci`를 붙여서 스냅샷이 없을 때 새로 쓰지 않고 실패하게 했다. `allow_failure`는 걸지 않았다. BE·AI의 test job처럼 실패하면 머지가 막힌다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test -- --ci` (`frontend/`) | 성공. 3 suites, 50 tests 통과 |
| 실패 확인: `formatWon(42_000)`의 기대값을 `'4만 2,000 원'`으로 임시로 바꾸고 `npm test -- --ci labels` | 1 failed / 27 passed. 기대값과 실제값이 나란히 표시되는 것을 확인했다. 확인 뒤 되돌렸다 |
| `npm run lint` | 성공. 경고 없음 |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공(`types` 추가 뒤) |
| `npx expo export --platform android` (임시 폴더로 출력 후 삭제) | 성공 |
| `package-lock.json` 비교(기준 커밋과 패키지 키·버전 대조) | 삭제 0, 버전 변경 0, 추가 232 |

- 생략·실행 불가 항목과 이유: CI `fe-test` 실행은 push 뒤에 확인한다. push는 아직 하지 않았다.
- 최신 기준 브랜치 반영 여부: `git fetch` 뒤 `HEAD..origin/develop`이 비어 있다. `origin/develop`(4a9d08e)에서 분리한 상태 그대로다.

## 5. 남은 것·위험

- 미충족 완료 기준: "MR 파이프라인 통과"는 push·MR 뒤에 확인해야 한다. 나머지 세 기준은 충족했다.
- 남은 작업·위험
  - 「새 계산·문구 함수는 같은 MR에 테스트」 규칙(제안서 논의 4번)은 팀이 정한 뒤 `frontend/AGENTS.md`에 반영한다.
  - 컴포넌트 테스트는 하지 않았다. `@testing-library/react-native`가 필요해지면 따로 결정한다.
  - CI 변경이라 인프라(CI 담당)의 검토가 필요하다.
- 전달 상태: 미커밋, 미push, MR 없음, 미머지.
