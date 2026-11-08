# S15P31A303-520 — 단지 주변 시설 종류 늘리기와 카테고리별 보기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-520
- 브랜치: `feat/S15P31A303-520-nearby-categories`
- 계획서: [S15P31A303-520-nearby-categories.md](../../plan/ai/S15P31A303-520-nearby-categories.md)
- 한 줄 요약
  - 단지 주변 시설을 5종에서 10종으로 늘렸다(편의점·카페·약국·은행·공공기관 추가).
  - 화면은 종류 칩 하나를 고르면 지도와 목록에 그 종류만 보이고, 단지가 여럿이면 지도 핀으로 단지를 바꾼다.
  - 이미 저장한 단지는 `refresh-nearby`로 다시 채운다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/geo/locate.py` | `NEARBY_CATEGORIES` 10종(칩 순서), `is_nearby_current` |
| `ai/src/oinkoink_ai/store/complex_store.py` | `LocatedComplex`, `list_located_complexes`, `update_complex_nearby` |
| `ai/src/oinkoink_ai/worker/complexes.py` | 같은 주소 위치 재사용 때 옛 시설이면 시설만 다시 구하기, `refresh_nearby` |
| `ai/src/oinkoink_ai/worker/__main__.py` | `refresh-nearby` 명령, `run_refresh_nearby` |
| `ai/src/oinkoink_ai/geo/README.md` | 10종, 종류를 바꿀 때 순서 |
| `frontend/.../complexMap.ts` | 새 5종 색·아이콘, 고른 단지·종류만 그리는 지도 HTML, 지도↔화면 메시지 함수, 처음 고르기 |
| `frontend/.../components/housing/ComplexMap.tsx`·`.web.tsx` | 앱은 `onMessage`·`injectJavaScript`, 웹은 iframe `postMessage` |
| `frontend/.../components/housing/ComplexExplorer.tsx` (새 파일) | 칩 → 지도 → 고른 단지 → 시설 목록 |
| `frontend/.../components/housing/NearbyCategoryChips.tsx`·`NearbyPlaceList.tsx` (새 파일) | 종류 칩, 고른 종류의 가까운 5곳 |
| `frontend/.../components/housing/ComplexNearbyCard.tsx` | 삭제(종류별 요약 줄 카드 → `ComplexExplorer`) |
| `ComplexLocationSection.tsx`, `screens/HousingDetailScreen.tsx` | `ComplexExplorer` 사용 |
| `frontend/.../mocks.ts` | 실제 카카오 10종 값의 단지 2곳(구리갈매 S1, 강동리엔파크 11단지) |
| `docs/api/notice-analysis-api.md` | A28 `nearby.categories[]` 10종 순서, 변경 이력 「11/08 생활시설 10종 (-520)」 |

BE 코드와 DB 구조는 바꾸지 않았다. `nearby_json`의 모양은 그대로이고 종류만 늘었다.

## 3. 코드

### AI: 종류 늘리기와 다시 채우기

- **종류 순서가 곧 칩 순서다.** 지하철역 · 대형마트 · 편의점 · 카페 · 병원 · 약국 · 은행 · 공공기관 · 학교 · 어린이집·유치원. API 응답 배열도 이 순서라 FE는 받은 순서대로 칩을 그린다. 반경 1km, 종류마다 가까운 5곳은 505와 같다.
- **`is_nearby_current`**: 저장된 시설이 지금 종류를 같은 순서로 모두 가졌는지 본다. 종류를 바꿀 때마다 옛 행을 찾는 기준이다. 따로 버전 칸을 두지 않고 코드 목록을 비교해서 DB를 바꿀 필요가 없다.
- **배치가 위치를 다시 쓸 때**: 505는 같은 원문 주소면 좌표와 시설을 그대로 복사했다. 이제는 시설이 옛 종류면(카카오 키가 있을 때) 좌표는 그대로 두고 시설만 다시 구한다. 실패하면 옛 시설을 그대로 쓴다. 새 공고는 따로 손대지 않아도 10종이 된다.
- **`refresh-nearby`**
  - `LOCATED` 행 중 옛 종류인 행만 저장된 좌표로 시설을 다시 구한다. 기관 API(LH)를 부르지 않아서 `fill-complexes`로 못 채우는 QA 공고 행도 고친다.
  - 행마다 따로 저장해서 중간에 실패해도 고친 행은 남는다. 실패한 행이 있으면 종료 코드 1이다.
  - `update_complex_nearby`는 `nearby_json`만 바꾸고 `located_at`(위치를 찾은 때)은 건드리지 않는다.
  - 카카오 키가 없으면 바로 실패한다(빈 시설로 덮지 않게).

### FE: 칩 하나 고르기와 지도 핀

- **화면 순서**: 칩(가로 스크롤, 하나만, 처음 지하철역) → 지도 → 「지도에서 단지 핀을 누르면 그 단지 기준으로 바뀌어요」(좌표 있는 단지가 둘 이상일 때) → 고른 단지 카드(이름·주소·세대수) → 「반경 1km 카페 47곳」과 가까운 5곳(이름·거리 칩).
- **지도는 한 번만 그린다**
  - 칩이나 단지가 바뀔 때마다 HTML을 다시 만들면 지도가 처음 위치로 튀어서, 처음 고른 값만 HTML에 넣는다.
  - 이후에는 메시지로 주고받는다.
    - 화면 → 지도: 앱은 `injectJavaScript`로 `window.selectPlaces(단지 순번, 종류)`를 부르고, 웹은 iframe에 `postMessage`한다.
    - 지도 → 화면: 앱은 `ReactNativeWebView.postMessage`, 웹은 `parent.postMessage`로 누른 단지 순번을 보낸다.
  - 메시지에는 출처 표시(`oinkoink-complex-map`)를 넣어 다른 메시지와 구별한다. 웹은 보낸 창이 우리 iframe인지도 확인한다.
  - HTML을 다시 만들면(단지 목록이 바뀜) 로드가 끝난 뒤 지금 고른 값을 다시 넣는다.
- **지도에 그리는 것**
  - 단지 핀은 전부 그린다. 고른 단지는 남색, 나머지는 흰 이름표다.
  - 반경 원과 시설 점은 고른 단지의 고른 종류만 그리므로 점은 최대 5개다.
  - 처음 범위는 단지 핀 전부와 고른 단지의 반경 원에 맞춘다.
  - 핀을 눌러 단지가 바뀌면 그 단지 반경으로 옮기고, 종류만 바뀌면 지도를 움직이지 않는다.
- **멀리 볼 때 숨기는 기준을 한 단계 낮췄다(OSM 줌 13→12, 카카오 레벨 6→7).**
  - 505는 시설 점에 맞춰 범위를 잡아 가까이 보였다. 이제는 반경 원에 맞추니 단지 하나를 볼 때 줌 12가 되어, 옛 기준이면 점이 숨었다.
  - 구리–강동처럼 10km 떨어진 단지 둘을 한 화면에 볼 때(줌 11)는 여전히 숨는다.
- **처음 고르기·종류 유지**: 처음 단지는 좌표가 있는 첫 단지다. 단지를 바꿨는데 고른 종류가 그 단지에 없으면(옛 5종 행 등) 첫 종류로 바꾼다.
- **공공기관**: 칩 이름만 「공공기관」이다. 목록에는 카카오 장소 이름(예: 갈매동행정복지센터, 구리경찰서 갈매지구대)이 그대로 나온다.
- **새 아이콘**은 505와 같이 Material Symbols 모양 경로(편의점·카페·약국·은행·도시 건물)다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`: `uv run ruff check src tests`, `uv run ruff format --check src tests` | 통과 |
| `ai/`: `TEST_DATABASE_URL=… uv run pytest -q` (docker `postgres:18.6`, 15432) | 1761 통과 |
| `ai/`: `TEST_DATABASE_URL=… uv run pytest -q -m db` | 48 통과 |
| 로컬 DB 실제 호출: 옛 5종 행 2개(구리·강동, `LOCATED`)와 `NOT_FOUND` 1개를 넣고 `refresh-nearby` 두 번 | 1회차 `{'refreshed': 2}`, 2회차 `{'current': 2}`. 두 행 모두 10종이 순서대로 들어가고 좌표·`located_at`은 그대로, `NOT_FOUND` 행은 손대지 않음. 카카오 로컬만 불렀다(GMS·Upstage 0) |
| `frontend/`: `npm run typecheck`, `npm run lint`, `npm run format:check` | 통과 |
| `frontend/`: `npm test` | 38개 파일 556 통과 |
| 웹 미리보기(목 데이터, OSM) | 칩·단지 핀 2개(고른 단지 남색), 멀리 볼 때 점 숨김, 강동 핀을 누르면 지도가 강동 반경으로 옮겨 가고 카드·목록이 강동으로 바뀜, 편의점 칩을 누르면 지도는 그대로 두고 점 3개·목록만 바뀜, 주택 상세(구리갈매 한 곳)의 칩 전환 확인 |
| 웹 미리보기(목 데이터, 카카오 지도) | 주택 상세에서 카페 칩: 카카오 SDK 로드, 카페 점 3개·아이콘, 목록 확인 |

- 생략·실행 불가 항목과 이유
  - Android 앱(WebView의 `injectJavaScript`·`onMessage`)은 직접 보지 못했다. 웹 iframe 경로만 확인했다.
  - 서버에서 `refresh-nearby` 실행과 웹 확인은 머지·배포 뒤에 한다(완료 기준 4).
  - BE 검사는 BE 코드를 바꾸지 않아 돌리지 않았다.
- 최신 기준 브랜치 반영 여부
  - `origin/develop` `0591534`에서 작업했다. 그 뒤 develop에 496이 머지됐지만 이 작업과 겹치는 파일이 없다.
  - push 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「서버에서 다시 채우고 웹으로 확인한다」: 머지·배포 뒤 서버에서 다음을 실행한다. 16행이면 카카오 호출 160번이다.
    ```bash
    sudo docker run --rm --network oinkoink --env-file /opt/oinkoink/env/ai-worker.env "$IMG" python -m oinkoink_ai.worker refresh-nearby
    ```
  - 「리뷰와 develop Merge」
- 남은 작업·위험
  - 서버에서 `refresh-nearby`를 돌리기 전에는 A28이 옛 5종을 준다. 화면은 받은 종류로 칩을 그려서 깨지지 않고, 새 5종 칩만 없다.
  - 좌표를 못 찾은 단지는 지도 핀이 없어 고를 수 없다. 주택 탭 제목의 단지 수(「단지 위치 N곳」)에는 들어간다. 505는 이런 단지도 「위치를 찾지 못했어요」 카드로 보였다.
  - 앱 WebView의 메시지 연결은 실제 기기에서 아직 보지 못했다. 다음 OTA 뒤 Android에서 칩과 핀을 확인한다.
  - 버스 정류장(522)은 같은 `nearby_json` 종류와 칩 하나로 붙일 수 있다.
