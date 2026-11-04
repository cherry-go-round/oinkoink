# S15P31A303-354 — 로컬 지역 목록과 관심 지역 저장

## 1. 머리말

- 티켓: [S15P31A303-354](https://ssafy.atlassian.net/browse/S15P31A303-354)
- 브랜치: `feat/S15P31A303-354-local-region`
- 계획서: [계획서](../../plan/frontend/S15P31A303-354-local-region.md)
- 한 줄 요약: BE와 동일한 지역 JSON과 기기별 관심 지역 저장을 홈에 연결했다.

## 2. 구조

- BE 지역 마이그레이션을 변환하는 스크립트와 앱에 포함할 JSON을 추가하고 출처·갱신 절차를 프런트엔드 README에 적었다.
- 지역 선택 시트와 홈에서 코드 기반 다중 선택, 기기 저장 및 홈 요청을 연결했다. 공고 목록도 공통 선택 시트의 지역 사전을 사용한다.

## 3. 코드

- 지역 계층에 따라 상위·하위 중복을 제거하고 전국은 단독 선택한다. 전국 요청은 지역 파라미터가 없다.
- 네이티브 SecureStore와 웹 localStorage에 지역 코드만 저장한다. 복원 전 홈 지역 요청을 보류하고, 저장값이 손상되거나 사전에서 사라진 경우 기존 값을 유지하면서 재선택을 요청한다. 저장 실패는 시트에 표시한다.
- SQL 원본의 코드·계층·표시명·별칭을 JSON으로 생성하며 원본 해시와 기준일을 함께 기록한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `node scripts/generate-region-data.cjs --check` | 통과. BE 지역 사전 284개와 JSON 대조 |
| `npm run typecheck` | 통과 |
| `EXPO_NO_TELEMETRY=1 npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm test -- --runInBand --cacheDirectory .jest-cache` | 통과. 5개 스위트, 62개 테스트 |
| `git diff --check` | 통과 |
| Android `Medium_Phone` 에뮬레이터, Expo Go mock 모드 | 서울 종로구 선택·저장, 다른 탭 복귀 및 앱 강제 종료 후 재실행 시 선택 유지 확인 |

- 기본 lint와 Jest 실행은 샌드박스의 홈 디렉터리·임시 캐시 쓰기 권한 때문에 실패해 각각 텔레메트리를 끄고 작업 디렉터리 캐시를 지정해 재실행했다.
- 작업 시작 기준은 `ff4871c`이며, 이후 `git fetch origin develop`에서 확인한 `c8ea628`을 rebase로 반영했다.
- 웹 새로고침 복원과 Android에서의 실제 서버 요청·저장 실패 UI는 확인하지 못했다. Android 확인은 mock API로 수행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 웹 새로고침 복원 검증.
- 남은 작업·위험: 화면에서 검색, 저장 실패 안내와 A20·A21 실제 서버 호출을 확인해야 한다.
- 전달 상태: 변경 사항은 커밋되었으며 미push 상태이고 MR은 생성하지 않았다.
