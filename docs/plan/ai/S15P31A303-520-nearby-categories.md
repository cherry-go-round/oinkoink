# S15P31A303-520 — 단지 주변 시설 종류 늘리기와 카테고리별 보기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-520
- 브랜치: `feat/S15P31A303-520-nearby-categories`
- 완료 기준:
  - [ ] 카카오 로컬 카테고리 PM9·CS2·PO3·BK9를 `NEARBY_CATEGORIES`에 넣는다(+ 카페 CE7). 반경·개수는 지금과 같게(1km·5곳) 하고 바꾸면 이유를 적는다
  - [ ] 이미 저장한 단지의 주변 시설을 다시 구하는 방법을 만든다. 좌표는 다시 부르지 않는다
  - [ ] FE 시설 이름·색·아이콘을 더하고, 종류가 늘어도 카드·지도가 복잡하지 않게 정한다 (카테고리 칩 하나 선택 → 그 종류만 지도·목록)
  - [ ] 서버에서 다시 채우고 웹으로 확인한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

505의 주변 시설은 5종(지하철역·대형마트·병원·학교·어린이집)뿐이다. 매일 쓰는 편의점·카페·약국·은행·주민센터가 빠져 있다. 지하철이 없는 지방 단지에서는 카드가 「없음」으로 차서 비어 보인다.

지금 화면은 종류별 요약 줄을 모두 보이고 지도에 전 종류의 점을 찍는다. 종류가 10개가 되면 점이 최대 50개, 줄이 10개가 된다. 그래서 사용자가 카테고리 하나를 고르면 그 종류의 시설만 지도와 목록으로 보는 방식으로 바꾼다. 단지가 여럿이면 지도에서 단지 핀을 눌러 기준 단지를 바꾼다.

같은 주소는 좌표와 함께 시설 목록(`nearby_json`)도 다시 쓰기 때문에, 종류를 늘려도 이미 저장한 16행에는 새 시설이 들어가지 않는다. 그래서 다시 구하는 방법이 필요하다.

## 할 일 — 파일 단위

### AI

- `ai/src/oinkoink_ai/geo/locate.py`
  - `NEARBY_CATEGORIES`를 10종으로 늘린다. 순서는 칩 순서이고 API 응답 순서다: 지하철역 `SW8` · 대형마트 `MT1` · 편의점 `CS2` · 카페 `CE7` · 병원 `HP8` · 약국 `PM9` · 은행 `BK9` · 공공기관 `PO3` · 학교 `SC4` · 어린이집·유치원 `PS3`.
  - 반경 1km, 종류마다 가까운 5곳은 그대로 둔다.
  - `is_nearby_current(nearby)`를 추가한다. 저장된 시설 목록이 지금의 10종을 다 가졌는지 본다.
- `ai/src/oinkoink_ai/worker/complexes.py`
  - 배치가 같은 주소의 위치를 다시 쓸 때, 시설 목록이 옛 종류면 좌표는 그대로 두고 시설만 다시 구한다. 카카오 키가 있을 때만 한다.
  - `refresh_nearby(connect, geo)`를 추가한다.
    - 대상은 DB의 `LOCATED` 단지 중 시설이 옛 종류인 행뿐이다.
    - 저장된 좌표로 시설을 다시 구해 고친다. LH API는 부르지 않는다.
    - 실패한 행은 건너뛰고 개수만 센다.
- `ai/src/oinkoink_ai/store/complex_store.py`
  - `list_located_complexes(conn)`: `LOCATED` 행의 id·좌표·시설 목록.
  - `update_complex_nearby(conn, notice_complex_id, nearby)`: 시설 목록만 고친다. 좌표·주소·`located_at`은 그대로 둔다.
- `ai/src/oinkoink_ai/worker/__main__.py`
  - `refresh-nearby` 명령을 추가한다. 인자는 없고, 카카오 키가 없으면 바로 실패한다.
  - LH API를 부르지 않으므로 QA 공고 행도 고친다.
- `ai/src/oinkoink_ai/geo/README.md`: 10종과 `refresh-nearby`를 적는다.
- 테스트
  - `ai/tests/geo/test_locate.py`: 10종 순서, `is_nearby_current`.
  - `ai/tests/store/test_complex_store_db.py`: 두 저장 함수.
  - 새 `ai/tests/worker/test_complexes.py`: 옛 시설만 다시 구하는지, 실패해도 다음 행으로 넘어가는지.
  - `ai/tests/worker/test_main.py`: 명령 연결.

### FE

화면 모양:

```text
[지하철역] [대형마트] [편의점] [카페] [병원] …   ← 칩, 가로 스크롤, 하나만 선택(처음 지하철역)
┌──── 지도 ────┐   단지 핀 전부 + 선택한 단지의 선택 종류 점만
└──────────────┘   (단지가 여럿이면 「핀을 눌러 단지를 바꿔요」)
인천논현 2단지 국민임대 · 1,060세대                 ← 선택한 단지
반경 1km 카페 12곳
· OO카페        180m
· …              (가까운 순 최대 5곳, 없으면 「반경 1km 안에 없어요」)
```

- `frontend/src/features/announcementDetail/complexMap.ts`
  - 새 5종의 색(`PLACE_COLORS`)과 Material 아이콘(`ICON_PATHS`)을 넣는다.
  - 지도 HTML은 처음 한 번만 만든다. 선택한 단지와 종류는 메시지로 주고받는다.
    - 지도 → 화면: 단지 핀을 누르면 그 단지의 순번을 보낸다.
    - 화면 → 지도: 칩이 바뀌면 종류 코드를 보낸다.
    - 지도는 이 메시지를 받으면 점만 다시 그린다. 지도 위치는 그대로 둔다.
  - 선택한 단지 핀은 강조한다.
  - 메시지를 다루는 순수 함수(파싱·필터)는 테스트할 수 있게 분리한다.
- `components/housing/ComplexMap.tsx`(앱)·`ComplexMap.web.tsx`(웹)
  - 앱은 `onMessage`와 `injectJavaScript`, 웹은 iframe `postMessage`로 같은 메시지를 잇는다.
- `components/housing/ComplexLocationSection.tsx`
  - 칩 → 지도 → 선택한 단지 요약 → 선택 종류 목록 순서로 바꾼다.
  - 지금의 단지별 카드(종류별 요약 줄)는 이 모양으로 대체한다.
- `components/housing/ComplexNearbyCard.tsx`
  - 선택한 단지와 종류 하나의 목록을 보이는 컴포넌트로 바꾼다. 이름은 구현 때 맞춘다.
- `screens/HousingDetailScreen.tsx`: 주택 상세는 단지가 하나뿐이다. 같은 섹션을 핀 안내 없이 쓴다.
- `mocks.ts`: 구리갈매 목 데이터에 새 5종을 넣는다. 단지 2곳짜리 목 데이터도 하나 둔다(핀 선택 확인용).
- `complexMap.test.ts`: 선택 종류만 점으로 나가는지, 메시지 파싱.

### 문서

- `docs/api/notice-analysis-api.md`
  - A28의 `nearby.categories[]` 설명을 10종 순서로 고친다.
  - 변경 이력에 한 줄 넣는다. 응답 모양은 그대로이고 종류만 늘어난다.
- 결과 문서: `docs/result/ai/S15P31A303-520-nearby-categories.md`

BE는 `nearby_json`을 그대로 넘기므로 코드를 바꾸지 않는다.

## 검증 — 단계 → 확인 방법

- AI 단위·DB 테스트 → `ai/`에서 `uv run pytest`, `TEST_DATABASE_URL`로 `uv run pytest -m db`, `uv run ruff check`, `uv run ruff format --check`
- FE → `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`
- 실제 카카오 호출 → 로컬 DB(docker postgres)에 옛 5종 행 하나를 넣고 `refresh-nearby`를 돌린다. 10종으로 바뀌고 좌표가 그대로인지 SQL로 본다.
  - 카카오 로컬만 부르고 GMS·Upstage는 부르지 않는다.
- 화면 → 목 데이터 웹 미리보기에서 OSM·카카오 양쪽을 본다.
  - 칩을 바꾸면 점과 목록이 바뀌고 지도 위치는 그대로인지
  - 단지 2곳 목 데이터에서 핀을 누르면 목록이 바뀌는지
  - 주택 상세 화면
- 서버(머지·배포 뒤, 사용자가 실행) → `refresh-nearby` 실행 → 확인 SQL에서 16행 모두 `categories = 10` → 웹으로 확인.
  - 호출 수는 16행 × 10종 = 160번이다.

## 하지 않을 것

- 반경·종류별 개수 변경
- 화면에서 그때그때 카카오 장소 검색(JS SDK). OSM에서 안 되고 사용량이 사용자 수만큼 는다.
- 버스 정류장(522)과 시세 비교(521). 522는 나중에 칩 하나로 붙인다.
- 지도 밖의 단지 선택 줄(단지 목록 칩 등)
- BE 코드 변경

## 열린 질문

- 없음. 공공기관(PO3)은 칩 이름만 「공공기관」이고, 목록에는 카카오가 준 장소 이름(예: ○○동 행정복지센터, ○○우체국)을 그대로 보인다(11/08 결정).
