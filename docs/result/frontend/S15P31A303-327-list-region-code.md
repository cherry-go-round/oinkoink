# S15P31A303-327 — 공고 목록 지역 필터를 지역 코드·저장된 관심 지역으로 연결

## 1. 머리말

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327) (진행 중, 후속 수정)
- 브랜치: `fix/S15P31A303-327-list-region-code` (develop `67a9dbd`에서 분리, -354 머지 직후)
- 계획서: [S15P31A303-327 공고 목록 지역 코드 연결 계획](../../plan/frontend/S15P31A303-327-list-region-code.md)
- 한 줄 요약: 공고 목록(A11·A13)이 지역 이름 대신 홈과 같은 5자리 지역 코드를 보낸다. 목록의 지역은 기기에 저장된 관심 지역을 홈과 함께 쓴다. 관심 지역 오류 문구도 앱 스타일로 맞췄다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/home/useInterestRegions.ts` | 새 훅. 저장된 관심 지역 읽기(화면 들어올 때마다)·저장. 홈과 목록이 같이 쓴다 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 관심 지역 로직을 훅으로 옮김. 불러오기 오류 문구에 스타일 적용 |
| `frontend/src/features/home/components/InterestRegionSheet.tsx` | 저장 실패 문구에 스타일 적용 |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 지역은 훅에서, 상세 필터만 화면 state. 지역 적용 시 저장. 저장값을 못 읽으면 재선택 안내 |
| `frontend/src/features/announcements/hooks/useNoticeList.ts` | `filters`가 null이면(지역을 아직 모름) 부르지 않음 |
| `frontend/src/features/announcements/api.ts` | `toRegionParam`(이름) 삭제, `toRegionCodes`로 코드 전달 |
| `frontend/src/features/announcements/mocks.ts` | `initialFilters`의 고정 지역(서울·경기) 삭제. mock 지역 매칭이 코드를 받아 사전 이름으로 비교 |
| `frontend/src/features/announcements/api.region.test.ts` | 새 테스트. A11·A13 코드 전달, 전국이면 빈 목록, mock 코드 필터 |

## 3. 코드

- **관심 지역 하나**: 목록에서 바꾼 지역도 홈과 같은 저장값(`home.interest-regions.v1`)에 저장한다(계획서 확인 사항). 명세 A20에서 홈 건수 칸은 목록을 같은 `region`으로 열기 때문이다. 두 화면 모두 화면에 들어올 때마다(`useFocusEffect`) 저장값을 다시 읽어서 다른 탭에서 바꾼 지역이 반영된다.
- **훅으로 옮김**: -354의 `HomeScreen` 읽기·저장 코드(작업 순번으로 늦은 응답 무시)를 동작 그대로 `useInterestRegions`로 옮겼다. 두 화면에서 같은 규칙을 쓰려면 이 방법이 가장 단순하다. 그 결과 `HomeScreen`이 30줄쯤 줄었다.
- **목록 필터 분리**: `AnnouncementFilters` 타입은 그대로 두었다. 화면 state에는 상세 필터만 두고, 렌더할 때 훅의 지역을 합친다. 필터 시트·칩·빈 화면 코드는 바뀌지 않는다.
- **읽기 전·실패**: 저장값을 읽기 전에는 목록을 부르지 않는다(로딩 표시). 읽지 못했으면 홈과 같은 문구와 「지역 선택」 버튼을 보인다. 전국 조회로 대신하지 않는 -354 기준을 따랐다.
- **A11 코드**: 명세 A11 `region`은 5자리 코드를 지원하고 이름은 호환용이다. 홈 `toRegionCodes`를 그대로 써서 전국이면 빈 목록(보내지 않음)이다. A13(필터 시트 건수)도 같은 쿼리를 쓴다.
- **mock**: 목 공고는 지역 이름만 갖고 있어서, 받은 코드를 지역 사전으로 이름으로 바꿔 기존 규칙으로 비교한다.
- **오류 문구**: `textStyles.body14Regular` + `colors.statusError`. 기존 오류 색 토큰을 썼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과(새 테스트 파일은 prettier로 형식 맞춘 뒤) |
| `npm test` (`frontend/`) | 6개 묶음 65개 통과 |
| mock 웹 · 저장값 `v1\|11000,41310` | 홈 「서울 · 경기」. 공고 탭 칩 「서울 외 1」, 필터 시트 지역 「서울 전체 · 경기 구리시」, 접수 중 2건(A13 「공고 2건 보기」와 같음) |
| mock 웹 · 목록에서 구리시 빼고 적용 | 저장값 `v1\|11000`. 홈으로 가면 관심 지역 버튼이 「서울」 |
| mock 웹 · 저장값을 `broken`으로 | 공고 탭: 「저장된 관심 지역을 불러올 수 없어요. 지역을 다시 선택해 주세요.」 + 「지역 선택」, 목록 건수 없음. 홈: 같은 문구가 오류 색 `rgb(187, 52, 73)`·`NotoSansKR_400Regular`·14px로 보임 |
| 에뮬레이터 실서버(로그인 상태) · 전국 | 공고 탭 칩 「전국」, 접수 중 1건(「2026년 청년 전세임대 1순위 입주자 수시모집」). 필터 시트 「공고 1건 보기」. 홈 접수 중 1건과 같음 |
| 같은 환경 · 목록에서 서울 전체 적용 | 칩 「서울」, 오류(400) 없이 접수 중 1건·접수 전 0건(빈 화면 「현재 관심 지역에 접수 예정인 공고가 없어요.」). 홈으로 가면 관심 지역 「서울」, 접수 전 0건·접수 중 1건으로 목록과 같음 |

- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다. 웹 localStorage의 확인용 값은 지웠다. 에뮬레이터 관심 지역은 확인 후 원래 값(전국)으로 되돌렸다.
- 실서버 요청 URL은 직접 보지 못했다. A11은 지역 이름도 받기 때문에 오류가 없다는 것만으로는 코드로 보냈다고 할 수 없다. 코드 전달은 단위 테스트(쿼리 `region: ['11000', '41310']`)로 확인했고, 실서버에서는 서울 결과가 홈 A20(코드만 받음)과 같은 것까지 확인했다.
- 최신 기준 브랜치 반영 여부: develop `67a9dbd`에서 분리. push 전 origin/develop `586eb56`(-408 문서, 겹치는 파일 없음)으로 rebase하고 `npm test`를 다시 실행했다(65개 통과).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(이번 작업 범위). 티켓 -327의 나머지 기준(판정 배지, 상세 필터 컨텍스트 등)은 이번 범위가 아니다.
- 남은 작업·위험:
  - `announcements` → `home` import가 1곳 늘었다(`useInterestRegions`, mock의 `findRegionByCode`). -420에서 지역 코드를 공통 위치로 옮길 때 같이 정리한다.
  - mock 공고는 일반구(`수원시 장안구`)를 따로 갖고 있지 않아서, 일반구를 고르면 mock에서는 상위 시 공고가 걸리지 않는다. 실서버에는 영향이 없다.
  - mock 홈 건수(A20 mock)와 mock 목록은 서로 다른 목 데이터라 숫자가 다르다. 실서버에서는 같은 기준이다.
  - 확인 중 본 범위 밖 문제(고치지 않음): 관심 지역 시트 왼쪽 시·도 열에서 「전남광주통합특별시」가 세 줄로 줄바꿈된다(-354 지역 사전). 홈 「내게 맞는 공고」는 아직 접수 전·접수 중 두 칸이고 명세의 「마감」 칸이 없다(-332 후속).
- 전달 상태: 커밋·push 완료, develop 대상 MR 생성. 머지는 사람이 한다.
