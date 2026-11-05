# S15P31A303-420 — 지역 코드를 공통 위치로 옮겨 기능 간 직접 import 정리

## 1. 머리말

- 티켓: [S15P31A303-420](https://ssafy.atlassian.net/browse/S15P31A303-420) (진행 중)
- 브랜치: `refactor/S15P31A303-420-shared-region` (develop `ac53c7e`에서 분리)
- 계획서: [S15P31A303-420 계획](../../plan/frontend/S15P31A303-420-shared-region.md)
- 한 줄 요약: 홈·공고 목록·온보딩이 같이 쓰는 지역 코드를 `features/home`에서 공통 위치(`utils/region/`·`hooks/`·`components/`)로 옮겼다. 공고 목록과 온보딩의 `@/features/home/...` import는 0건이다. 이름·동작은 그대로다.

## 2. 구조

| 지금(`frontend/src/`) | 이전(`features/home/`) | 변경 |
| --- | --- | --- |
| `utils/region/regions.json`·`regionData.ts`·`region.ts`·`regionCode.ts`·`interestRegions.ts`·`region.test.ts` | 같은 이름 | `git mv`. 내용 그대로(같은 폴더 안 상대 경로라 import도 그대로) |
| `utils/region/types.ts` | `types.ts`의 `InterestRegion`·`RegionOption` | 새 파일로 옮기고 `features/home/types.ts`에서 뺌 |
| `hooks/useInterestRegions.ts`·`interestRegionStorage.ts`·`.web.ts` | 같은 이름 | `git mv`. 훅의 import만 새 경로로 |
| `components/InterestRegionSheet.tsx` | `components/InterestRegionSheet.tsx` | `git mv`. import만 새 경로로 |
| `features/home/components/InterestRegionButton.tsx` | 그대로 | 홈만 써서 남김. import만 새 경로로 |

import만 바꾼 곳:

- 홈: `screens/HomeScreen.tsx`, `components/InterestRegionButton.tsx`
- 공고 목록: `api.ts`, `api.region.test.ts`, `components/FilterSheet.tsx`, `filters.ts`, `mocks.ts`, `screens/AnnouncementListScreen.tsx`, `types.ts`
- 온보딩: `components/RegionField.tsx`, `profileMapping.ts`, `summary.ts`

그 밖:

- `frontend/scripts/generate-region-data.cjs`: JSON 출력 경로를 `src/utils/region/regions.json`으로.
- 문서: `frontend/README.md`(지역 데이터 경로·갱신 명령), `src/components/README.md`(바텀시트 예시 경로), `src/stores/README.md`(관심 지역 훅 경로).
- Jira: 지역 밖 기능 간 import 25곳은 [S15P31A303-458](https://ssafy.atlassian.net/browse/S15P31A303-458)로 만들고 -420과 연결했다.

## 3. 코드

- **나눈 기준**: `features/README.md`의 "공통 부분은 `components/`·`hooks/`·`utils/`로 올린다"를 따랐다(사용자 확인, 계획서 추천 A).
  - React와 무관한 지역 사전·조회·이름·코드·저장값 변환·타입은 utils 규칙(순수 함수)에 맞아 `utils/region/` 한 폴더에 모았다.
  - 기기 저장과 화면 복귀를 다루는 훅은 `hooks/`에 두었다. 저장 모듈은 그 훅만 써서 옆에 두었다.
  - 시트는 props만으로 동작해서 `components/`에 두었다.
- **바꾸지 않은 것**: 함수·타입·키 이름(`home.interest-regions.v1` 저장 키 포함)과 동작. 저장 키를 그대로 둬서 이미 저장된 관심 지역도 그대로 읽힌다.
- **import 순서**: 옮긴 경로가 `@/` 묶음 안에서 알파벳순(`@/components` → `@/hooks` → `@/theme` → `@/utils`)이 되게 맞췄다.
- **온보딩**: 티켓에는 없었지만 `regionData`를 홈에서 가져오고 있어 같이 옮겼다(계획서 「추가」).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `grep -rn "@/features/home/" src/features/announcements src/features/onboarding` | 0건 |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 12개 묶음 105개 통과(옮긴 `utils/region/region.test.ts` 포함). 온보딩만 따로 4개 묶음 29개 통과 |
| `node scripts/generate-region-data.cjs --check` | 「BE 지역 사전 284개 코드·계층과 일치합니다.」(새 경로의 JSON) |
| mock 웹(8082) · 홈 | 관심 지역 시트가 열리고 서울 전체 적용 → 버튼 「서울」, 저장값 `v1\|11000` |
| mock 웹 · 공고 목록 | 접수 중 공고 2건, 필터 시트 지역 줄 「서울 전체」, 「공고 2건 보기」 |

- 생략: 온보딩 지역 입력 칸(`RegionField`) 화면은 직접 열어 보지 않았다. import 경로만 바뀌었고 타입 검사와 온보딩 테스트(`profileMapping`·`summary`의 지역 사용 포함)로 확인했다.
- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다. 웹 localStorage의 확인용 값은 지웠다. 8081은 다른 세션의 웹 서버가 써서 8082로 띄웠다.
- 최신 기준 브랜치 반영 여부: develop `ac53c7e`에서 분리. 커밋 뒤 origin/develop `95edf69`(-332 마감 건수, -327 탭 이름, -331 온보딩 저장, -447·-457·-395)로 충돌 없이 rebase했다. 겹친 파일 `features/home/types.ts`(`closedCount` 추가)와 `AnnouncementListScreen.tsx`(「접수 마감」 문구)는 develop 변경이 그대로 남았다. rebase 뒤 옛 지역 경로(`@/features/home/region…` 등)를 쓰는 곳 0건, `typecheck`·`lint`·`format:check`·`npm test`(105개)·`generate-region-data.cjs --check`를 다시 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 지역 밖 기능 간 import 25곳은 -458에서 다룬다.
  - 다른 브랜치·세션에서 `@/features/home/region...` 경로를 새로 쓰면 이 MR 뒤 경로가 깨진다. 머지 뒤 FE 팀원에게 새 경로를 알린다.
- 전달 상태: 커밋·push 완료, develop 대상 MR 생성. 머지는 사람이 한다. 머지 뒤 FE 팀원에게 새 지역 경로를 알린다.
