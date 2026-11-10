# S15P31A303-637 — 출퇴근 내 장소 고치기·지우기 메뉴

## 1. 머리말

- 티켓: [S15P31A303-637](https://ssafy.atlassian.net/browse/S15P31A303-637)
- 브랜치: `feat/S15P31A303-637-place-edit-menu`
- 계획서: [S15P31A303-637-place-edit-menu.md](../../plan/frontend/S15P31A303-637-place-edit-menu.md)
- 한 줄 요약: 출퇴근 칸의 고른 장소 줄에 「편집」을 두었다. 장소 시트를 고치기 모드로 열어 이름·위치를 바꾸거나(U8) 지운다(U9).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/commute/api.ts` | `updateMyPlace`(U8 `PUT /me/places/{placeId}`) |
| `frontend/src/features/commute/hooks/useMyPlaces.ts` | `updatePlace`·`isUpdating`. 고친 뒤 목록을 다시 받고 그 장소의 경로 캐시를 지운다 |
| `frontend/src/features/commute/queryKeys.ts` | `routesOfPlace(placeId)`(장소 하나까지의 경로 전부) |
| `frontend/src/features/commute/commuteDisplay.ts`(+ 테스트) | `getInitialPlaceForm`: 시트를 열 때의 처음 값(이름 칩·직접 입력 글자·고른 위치) |
| `frontend/src/features/commute/components/PlaceAddSheet.tsx` | 고치기 모드(`editingPlace`, `onDeleteRequest`). 제목 「장소 고치기」, 지금 위치 줄, 「이 장소 지우기」 |
| `frontend/src/features/commute/components/CommutePanel.tsx` | 고른 장소 줄 오른쪽 「편집」, 고치기 시트와 지우기 확인 연결 |
| `frontend/src/features/commute/mocks.ts`, `frontend/src/api/mocks/index.ts` | U8 mock(다른 장소와 같은 이름 409, 없으면 404) |
| `frontend/src/features/commute/types.ts` | `PlaceSaveRequest` 설명을 U7·U8 공용으로 |
| `docs/api/notice-analysis-api.md` | 처음 저장 고지 문구를 「편집에서 언제든 고치거나 지울 수 있어요」로 |

## 3. 코드

- **시트 하나로 추가·고치기**: 두 모드의 차이는 처음 값, 제목, 저장 API, 고지 표시, 「이 장소 지우기」뿐이다. 그래서 시트를 나누지 않고 `editingPlace`가 있으면 고치기 모드로 연다.
  - 처음 값은 `getInitialPlaceForm`로 뺐다. 기본 이름(직장·학교)이면 그 칩을 고르고, 아니면 「직접 입력」 칸에 이름을 넣는다. 위치는 지금 장소를 고른 후보로 둔다.
  - 고치기 모드에서는 「이미 쓰고 있는 이름」 검사에서 자기 이름을 뺀다. `CommutePanel`이 그 장소를 뺀 이름 목록을 넘긴다.
  - 고른 위치가 검색 결과에 없으면 「지금 고른 위치」 줄로 보인다. 그래서 고치기 시트를 열면 검색 전에도 지금 위치가 보인다.
  - 다시 검색해도 고른 위치를 비우지 않는다(이전에는 검색할 때마다 비웠다). 고치기에서 검색만 해 보고 저장하면 위치가 사라지는 일을 막는다. 추가에서도 마지막으로 고른 위치가 「지금 고른 위치」로 남는다.
- **지우기는 시트가 닫힌 뒤 확인**: 「이 장소 지우기」를 누르면 시트를 닫고, 닫힘이 끝난 뒤(`onClose`) 기존 지우기 확인(`DeleteConfirmDialog`)을 띄운다. 모달 두 개가 겹치지 않게 지울 장소를 ref에 잠시 둔다.
- **경로 캐시**: 위치를 바꾸면 경로도 바뀐다. 장소 id가 같아 경로 캐시 키가 그대로라, 고친 뒤 `routesOfPlace(placeId)`로 그 장소의 경로를 모두 지운다. 이름만 바꿨을 때도 지우지만 BE가 같은 좌표를 10분 캐시해 TMAP 호출은 늘지 않는다.
- **길게 눌러 지우기는 그대로**: 빠른 길로 남긴다. 고지 문구는 보이는 「편집」을 가리키게 바꿨다.
- **가독성**: 처음 값 계산은 단위 테스트가 있는 순수 함수다. `PlaceAddSheet`가 이름·검색·고지·저장·지우기를 한 컴포넌트에 둔다는 한계는 627 때보다 조금 커졌다. 단계가 더 늘면 이름 고르기와 위치 고르기를 나누는 편이 읽기 쉽다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend/`에서 `npx jest src/features/commute` | 12개 통과(처음 값 3개, U8·U9 mock 2개 추가) |
| `npx jest` | 52개 파일, 673개 통과 |
| `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check src` | 통과 |
| 8081(mock)에서 경기행복주택 공고 → 주택 탭 → 「출퇴근」 | 직장(강남역)·학교(건국대) 저장 → 학교 「편집」: 제목 「장소 고치기」, 「직장(저장됨)」 막힘, 「학교」 골라짐, 「지금 고른 위치 · 서울 광진구 능동로 120」, 「저장」·「이 장소 지우기」, 고지 없음 |
| 같은 화면에서 이름 바꾸기 | 「직접 입력」 → 「캠퍼스」 저장 → 칩 「캠퍼스」, 경로 카드 「캠퍼스까지 45분 걸려요」. 다시 열면 직접 입력 칸에 「캠퍼스」가 채워져 있음 |
| 같은 화면에서 위치 바꾸기 | 「역삼」 검색 → 역삼역 2호선 저장 → 장소 줄 「역삼역 2호선 · 서울 강남구 테헤란로 지하 156」 |
| 같은 화면에서 지우기 | 「이 장소 지우기」 → 시트가 닫힌 뒤 「「캠퍼스」 장소를 지울까요?」 → 「지우기」 → 칩은 직장만, 직장(강남역)이 골라지고 경로 카드도 직장 기준 |
| 375px 너비 배치(브라우저 측정) | 장소 줄 글자 36~311px(말줄임), 「편집」 319~339px로 카드 안 |

- 생략·실행 불가 항목과 이유
  - 서버 409(이름 겹침): 화면에서는 같은 이름을 미리 막아서 409까지 가지 않는다. mock 409는 단위 테스트로 봤다. 서버 409가 오면 추가와 같은 저장 처리(`handleSave`)가 서버 문구를 그대로 보인다.
  - 위치를 바꾼 뒤 경로가 새로 불리는지: mock 경로는 장소와 관계없이 45분이라 화면으로 구별할 수 없다. 캐시 삭제는 코드로만 확인했다.
  - 실 API: 웹은 서버 CORS가 없어 부를 수 없다. 배포 뒤 앱에서 고치기 1건을 본다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `e02c487f`에서 땄다. 그 뒤 develop에 612가 머지됐다(`e848f5aa`). 커밋 뒤 rebase하고 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge
- 남은 작업·위험
  - 배포 뒤 앱에서 고치기·지우기 1건씩 확인(서버 `TMAP_APP_KEY`가 들어간 뒤 경로까지)
  - 「편집」 글자 버튼은 12px 굵은 글자라 누를 곳이 작다. `hitSlop` 8을 주었다. 실기기에서 누르기 어렵다면 크기를 키운다.
