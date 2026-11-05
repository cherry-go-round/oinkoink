# S15P31A303-342 — 공통 응답·오류 상태 처리 API 연동

## 1. 머리말

- 티켓: [S15P31A303-342](https://ssafy.atlassian.net/browse/S15P31A303-342)
- 브랜치: `feat/S15P31A303-342-error-state-mapping`
- 계획서: [S15P31A303-342-error-state-mapping.md](../../plan/frontend/S15P31A303-342-error-state-mapping.md)
- 한 줄 요약: 503을 모두 「점검 중」으로 보던 판단을 「503 + 점검 코드」일 때만으로 좁혔다. 오류 종류 매핑에 단위 테스트를 더했다. 완료 기준 네 가지는 웹 미리보기에서 확인했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/components/ErrorState.tsx` | `getErrorStateKind`의 점검 판단에 오류 코드 조건 추가, `TODO(S15P31A303-342)` 제거 |
| `frontend/src/components/ErrorState.test.ts` | 새 파일. `getErrorStateKind` 단위 테스트 6개 |

화면 코드는 바꾸지 않았다. 데이터를 불러오는 화면은 -204에서 이미 모두 `ErrorState`를 쓰고 있다.

- 공고 목록·검색
- 공고 상세·주택 상세
- 근거 시트·원문 뷰어
- Home
- 온보딩

## 3. 코드

**점검 판단 조건.** 점검 중은 `status === 503 && code === 'MAINTENANCE'`일 때만 고른다. 이유는 두 가지다.

- BE 전역 처리기(`ErrorCode.fromStatus`)는 503을 모두 `SERVICE_UNAVAILABLE`로 바꾼다.
- 카카오 장애(`AuthProviderUnavailableException`)도 같은 503을 보낸다.

503만 보고 점검으로 판단하면, 잠깐 생긴 장애에도 「점검 중」이 뜨고 '다시 시도' 버튼이 사라진다. 이제 그런 503은 「처리 실패」로 보내 다시 시도할 수 있다. 점검 코드 이름 `MAINTENANCE`는 계획서의 제안안이고, BE 확인 전이라 주석에 그렇게 적었다.

**단위 테스트 대상.** 다음 다섯 경우를 확인한다.

| 오류 | 화면 종류 |
| --- | --- |
| status 0 | 네트워크 오류 |
| 500, HTML 응답 502(`HTTP_502`), 400 | 처리 실패 |
| 503 `SERVICE_UNAVAILABLE` | 처리 실패 |
| 503 `MAINTENANCE` | 점검 중 |
| `ApiError`가 아닌 오류 | 처리 실패 |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 성공. 경고 없음 |
| `npm run format:check` | 성공. 「All matched files use Prettier code style!」 |
| `npm run typecheck` | 성공. 오류 없음 |
| `npm test -- --ci` | 성공. 25개 테스트 묶음, 348개 테스트 통과(새 `ErrorState.test.ts` 포함) |
| 웹 미리보기(실 API 모드). 브라우저 `fetch`를 개발자 도구로 바꿔 응답을 흉내 냄. 실서버로는 요청을 보내지 않음 | 아래 표 |
| 웹 미리보기(mock 모드). 공고 상세 개발용 판정 상태 칩 | 아래 표 |

실 API 모드 확인. 로그인 응답도 흉내 낸 값이다.

| 상황 | 공고 목록에 보인 것 |
| --- | --- |
| 네트워크 오류(`fetch` 실패) | 「인터넷에 연결되지 않았어요.」 + 다시 시도. Home 세 영역도 같은 안내 |
| 다시 시도(응답을 빈 목록으로 돌린 뒤) | 같은 요청(`GET /notices?receiptStatus=OPEN&region=41360&page=0&size=20`)을 다시 보내 「접수 중 공고 0건 / 현재 관심 지역에 접수 중인 공고가 없어요.」로 복구 |
| 500 `INTERNAL_SERVER_ERROR` | 「잠시 문제가 생겼어요.」 + 다시 시도 |
| 503 `SERVICE_UNAVAILABLE` | 「잠시 문제가 생겼어요.」 + 다시 시도(이전에는 점검 중으로 보였음) |
| 503 `MAINTENANCE` | 「지금은 서비스 점검 중이에요.」, 다시 시도 없음 |

mock 모드 확인. 판정 업무 상태는 200 응답이다.

| 판정 상태 | 공고 상세에 보인 것 |
| --- | --- |
| `FAILED` · `ANALYSIS_FAILED` | 공고 요약은 그대로 두고 「이 공고를 분석하지 못했어요 / 공고 원문에서 직접 확인해 주세요」. 전체 오류 화면 아님 |
| `FAILED` · `REQUEST_FAILED` | 공고 요약은 그대로 두고 「잠시 후 다시 시도해 주세요」, 내 분석 자리에 다시 시도와 「마지막으로 분석한 결과예요」. 전체 오류 화면 아님 |

- 브라우저 콘솔 오류: 없음
- 생략·실행 불가 항목과 이유: Android 실기기·에뮬레이터에서는 확인하지 않았다. 바뀐 코드가 플랫폼과 무관한 판단 함수 하나라서 웹으로 갈음했다.
- 최신 기준 브랜치 반영 여부: 작업 중 develop에 `f4460ef`까지 새 커밋이 들어왔다. 새 커밋은 `frontend/`를 바꾸지 않아 이번 검사 결과에 영향이 없다. rebase는 커밋 허락 뒤에 한다.
- 확인용으로 `.claude/launch.json`에 잠시 mock 모드 실행 설정을 넣었다가 확인 뒤 지웠다. 미리보기 브라우저에 남은 흉내 로그인 토큰도 지웠다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - **점검 코드 이름이 BE와 아직 정해지지 않았다.** BE가 `MAINTENANCE`가 아닌 다른 코드를 쓰면 `ErrorState.tsx`의 `MAINTENANCE_CODE` 한 줄만 바꾸면 된다. 지금은 BE에 점검 응답을 내는 장치가 없어 실제로는 점검 화면이 뜨지 않는다.
  - **목록 위 건수가 오류 화면과 함께 남는다.** 확인 중에 본 기존 동작이다. 앞서 받은 결과가 있으면 오류가 나도 목록 위 「접수 중 공고 0건」 같은 건수가 그대로 남는다. 이번 티켓 범위 밖이라 고치지 않았다.
  - **네트워크 오류는 자동으로 다시 보내지 않는다.** `queryClient.shouldRetryQuery`는 「`ApiError`가 아닌 네트워크 오류만 한 번 더 보낸다」고 되어 있다. 그런데 `client.ts`가 네트워크 실패를 `ApiError(0)`으로 바꿔서 실제로는 다시 보내지 않는다. '다시 시도' 버튼으로는 복구된다. 의도와 다른지 따로 확인이 필요하다.
- 전달 상태: 미커밋. push·MR 없음. 머지는 사람이 한다.
