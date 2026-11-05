# S15P31A303-420 — 지역 코드를 공통 위치로 옮겨 기능 간 직접 import 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-420](https://ssafy.atlassian.net/browse/S15P31A303-420) (진행 중)
- 브랜치: `refactor/S15P31A303-420-shared-region`
- 완료 기준(티켓):
  - [ ] 지역 시트·지역 사전(`regions.json`·`regionData`)·지역 유틸·`InterestRegion` 타입을 공통 위치로 옮긴다
  - [ ] `features/announcements`에서 `@/features/home/...` import가 0건이다
  - [ ] 홈·공고 목록의 관심 지역 선택·조회 동작이 바뀌지 않는다(타입 검사·린트·테스트 통과, 화면 확인)
- 추가(조사 결과): 온보딩(`features/onboarding`)도 `@/features/home/regionData`를 가져온다. 지역 코드를 옮기면 같이 바꿔야 해서 범위에 넣는다. 온보딩의 `@/features/home/...` import도 0건으로 만든다.

## 왜 필요한가

`frontend/src/features/README.md`는 "도메인끼리 직접 import하지 않고, 공통 부분은 `components/`·`hooks/`·`utils/`로 올린다"고 정한다. 그런데 관심 지역이 홈·공고 목록·온보딩 세 기능의 공통 개념이 되면서, 지역 코드가 전부 `features/home`에 있고 다른 두 기능이 거기서 가져온다(develop `ac53c7e` 기준).

| 가져오는 기능 | 가져오는 것(`@/features/home/...`) |
| --- | --- |
| 공고 목록 | `types`(InterestRegion) 5곳, `regionData` 3곳, `region` 2곳, `regionCode`, `useInterestRegions`, `components/InterestRegionSheet` |
| 온보딩 | `regionData` 3곳(`RegionField`, `profileMapping`, `summary`) |

## 정할 것 — 옮길 위치

**추천(A): README 규칙대로 성격별 공통 폴더로 나눈다.**

| 지금(`features/home/`) | 옮길 곳 | 이유 |
| --- | --- | --- |
| `regions.json`, `regionData.ts`, `region.ts`, `regionCode.ts`, `interestRegions.ts`, `region.test.ts`, `types.ts`의 `InterestRegion`·`RegionOption` | `src/utils/region/`(`regions.json`, `regionData.ts`, `region.ts`, `regionCode.ts`, `interestRegions.ts`, `types.ts`, `region.test.ts`) | 모두 React와 무관한 순수 함수·데이터·타입이다(utils 규칙). 지역끼리 모아 한 폴더로 둔다 |
| `useInterestRegions.ts`, `interestRegionStorage.ts`·`.web.ts` | `src/hooks/useInterestRegions.ts`, `src/hooks/interestRegionStorage.ts`·`.web.ts` | 기기 저장과 화면 복귀를 다루는 훅. 저장 모듈은 이 훅만 쓰므로 옆에 둔다 |
| `components/InterestRegionSheet.tsx` | `src/components/InterestRegionSheet.tsx` | props만으로 동작하는 시트(선택지·처음 값·적용 콜백). 홈·공고 목록이 같이 쓴다 |
| `components/InterestRegionButton.tsx` | 그대로(`features/home`) | 홈만 쓴다 |

함께 고칠 것:

- import 경로: 홈·공고 목록·온보딩의 지역 관련 import를 새 경로(`@/utils/region/...`, `@/hooks/useInterestRegions`, `@/components/InterestRegionSheet`)로 바꾼다. 함수·타입 이름과 동작은 바꾸지 않는다.
- `frontend/scripts/generate-region-data.cjs`: JSON 출력 경로를 `src/utils/region/regions.json`으로.
- 문서: `frontend/README.md`(지역 데이터 경로·갱신 명령), `src/components/README.md`(바텀시트 예시 경로), `src/stores/README.md`(관심 지역 훅 경로).
- 파일은 `git mv`로 옮겨 이력을 남긴다.

다른 선택지(B): 지역을 하나의 공통 도메인 `features/region/`으로 묶고, `features/README.md`에 "여러 기능이 쓰는 공통 도메인은 import를 허용한다"는 예외를 더한다. 파일을 한곳에 둘 수 있지만 규칙 자체를 바꾸게 된다.

## 검증 — 단계 → 확인 방법

- 남은 import → `grep -rn "@/features/home/" src/features/announcements src/features/onboarding`가 0건이다.
- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다(옮긴 `region.test.ts` 포함).
- 지역 데이터 스크립트 → `node scripts/generate-region-data.cjs --check`가 새 경로의 JSON과 BE 원본이 같다고 답한다.
- mock 웹 → 홈 관심 지역 시트에서 지역을 바꾸면 홈 버튼과 공고 목록 칩이 함께 바뀐다. 공고 목록 필터 시트의 지역 줄, 온보딩 지역 입력 칸이 이전처럼 나온다.

## 하지 않을 것

- 지역 코드의 동작·이름 변경, 새 기능.
- 지역 밖의 기능 간 import 정리. 조사해 보니 아래도 있다(develop `ac53c7e`). 성격이 달라 별도로 다룬다(열린 질문 2).
  - 공고 상세 → 근거(`evidence/types`·`routeParams`·`EvidenceSheet`·`api`) 13곳, 근거 → 공고 상세(`api`·`types`) 3곳
  - 공고 상세 → 공고 목록(`types`·`receipt`) 5곳, 홈 → 공고 목록(`receipt`)·공고 상세(`types`·`labels`) 3곳
  - 온보딩 → 인증(`auth/hooks/useAuth`) 1곳

## 위험

- 열려 있는 브랜치와 겹침: `feat/S15P31A303-332-home-closed-count`(develop 미반영)가 `features/home/types.ts`를 바꾼다. 이 작업도 같은 파일에서 `InterestRegion`·`RegionOption`을 빼므로 먼저 머지되는 쪽 뒤에 rebase하면서 충돌을 정리한다. `fix/S15P31A303-327-closed-tab-label`도 `AnnouncementListScreen.tsx`를 바꾸지만 import가 아닌 문구 줄이라 겹치지 않을 것으로 본다.

## 열린 질문

없음. 사용자 확인:

1. 옮길 위치는 추천(A) 성격별 공통 폴더(`utils/region/`·`hooks/`·`components/`)로 한다.
2. 지역 밖 기능 간 import(공고 상세↔근거 등 25곳)는 이번에 손대지 않고 새 티켓으로 남긴다.
