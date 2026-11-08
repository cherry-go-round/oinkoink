# S15P31A303-522 — 단지 주변 버스 정류장 보여 주기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-522
- 브랜치: `feat/S15P31A303-522-nearby-bus-stops`
- 계획서: [S15P31A303-522-nearby-bus-stops.md](../../plan/ai/S15P31A303-522-nearby-bus-stops.md)
- 한 줄 요약
  - 단지 반경 500m 버스 정류장을 「버스 정류장」 칩(지하철역 다음)으로 더했다.
  - 서울은 서울시 정류소정보조회, 그 밖은 국토교통부 TAGO에서 받는다.
  - 정류장이 없거나 정보가 없는 지역은 칩을 뺀다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `tago_bus_stop_url`, `seoul_bus_stop_url`(키는 기존 `DATA_GO_KR_KEY`) |
| `ai/src/oinkoink_ai/geo/client.py` | `BusStop`, `has_bus`, `fetch_bus_stops`(TAGO·서울시) |
| `ai/src/oinkoink_ai/geo/locate.py` | `BUS` 종류(500m, 같은 이름 하나로, 하버사인 거리), `is_seoul`, `is_nearby_current(with_bus=)`, `bus_checked` |
| `ai/src/oinkoink_ai/store/complex_store.py` | `LocatedComplex.road_address`(다시 구할 때 서울인지 본다) |
| `ai/src/oinkoink_ai/worker/complexes.py` | 버스를 안 찾아 본 행도 다시 구할 대상 |
| `ai/src/oinkoink_ai/geo/README.md` | 버스 정류장 출처·범위·빼는 경우 |
| `backend/.../NoticeComplexQueryRepository.java`, `NoticeComplexesResponse.java`, `NoticeComplexService.java`, `JdbcNoticeComplexQueryRepository.java`, `NoticeDetailExamples.java`, `notice/README.md` | 종류별 `radiusM`(nullable) |
| `frontend/.../types.ts`, `complexMap.ts` | `NearbyCategory.radiusM`, `BUS` 색·아이콘, 고른 종류 반경으로 원 그리기(`categoryRadiusM`) |
| `frontend/.../components/housing/NearbyPlaceList.tsx` | 종류 반경 제목, 버스 출처 문구 |
| `frontend/.../mocks.ts` | 구리갈매(TAGO)·강동리엔파크(서울시) 실제 정류장 |
| `docs/api/notice-analysis-api.md` | A28 `BUS`·`radiusM`, 변경 이력 「11/08 버스 정류장 (-522)」 |

DB 구조는 바꾸지 않았다. `nearby_json`에 버스 종류와 `bus_checked`가 더해진다.

## 3. 코드

### 데이터 출처 고르기

| | TAGO 버스정류소 API | 서울시 정류소정보조회 API | 전국 정류장 CSV |
| --- | --- | --- | --- |
| 지역 | 연계 138개 도시. 서울 없음, 강원 일부 군 없음(정선) | 서울(경계 근처 경기 정류장 포함) | TAGO 연계 지자체 |
| 반경 | 500m 고정, 거리 안 줌 | `radius` 지정(최대 999), 거리 줌 | 직접 계산 |
| 갱신 | 실시간 | 실시간 | 연 1회 |
| 이용 조건 | 제한 없음 | 공공누리 제1유형(출처 표시) | 제한 없음 |

- **API 두 개를 쓴다.** CSV는 테이블·적재·반경 검색·매년 다시 넣기가 필요한데, 지역 범위는 TAGO와 같다.
- 카카오 키워드 검색(「버스정류장」)도 시험했지만 구리·강동 0건, 김제는 엉뚱한 1건이었다.
- 서울인지는 표준 도로명 주소가 `서울`로 시작하는지로 본다. TAGO는 서울을 모르기 때문에, 서울 단지에 TAGO를 쓰면 경계 너머 하남시 정류장만 나온다.

### 정류장 정리

- **반경은 500m로 맞췄다.** TAGO가 500m 고정이라 서울만 1km로 하면 지역마다 기준이 달라진다.
- **같은 이름 정류장은 하나로 센다.** 두 API 모두 길 건너 양방향을 따로 준다(강동리엔파크 22건 → 8곳). 가까운 쪽을 남기고, 개수도 이름 기준이다.
- **거리는 좌표로 직접 계산한다**(하버사인). TAGO가 거리를 주지 않아서 서울도 같은 방식으로 맞췄다. 반경 밖으로 나온 정류장은 버린다.
- **0곳이면 종류를 넣지 않는다.** TAGO는 연계 안 된 지역(정선)과 진짜 정류장이 없는 곳에 똑같이 빈 결과를 준다. 그래서 「없음」을 보여 주면 틀릴 수 있다.

### 다시 구하기

- `nearby_json.bus_checked`
  - 버스를 찾아 봤으면 참이다. 0곳이어도 참이다.
  - 호출이 실패하면 남기지 않는다. 그래야 다음 `refresh-nearby`에서 다시 찾는다.
- `is_nearby_current(with_bus=)`
  - 데이터 키가 있으면 `bus_checked`까지 봐야 지금 것으로 친다.
  - 키가 없는 환경에서는 카카오 10종만 본다. 그래야 매번 다시 구하지 않는다.
- 520 상태(10종, `bus_checked` 없음)인 서버 16행은 `refresh-nearby` 한 번이면 버스가 붙는다.
- 버스 호출이 실패해도 카카오 시설은 저장한다. 카카오가 실패하면 505·520처럼 시설 전체를 넘긴다.
- 서울시 API는 오류를 HTTP 200 안의 `headerCd`로 알린다. `0` 정상, `4` 결과 없음, 그 밖은 실패다.

### BE·FE

- 종류마다 반경이 달라져서 BE 계약에 `Category.radiusM`(nullable)을 더했다.
  - 505의 BE는 `nearby_json`을 record로 옮기며 모르는 칸을 버린다. 그래서 칸을 추가하지 않으면 FE가 500m를 알 수 없다.
  - 응답 칸이 하나 느는 것이라 기존 앱은 깨지지 않는다.
- FE
  - 목록 제목: 「반경 500m 버스 정류장 13곳」
  - 지도: 반경 원을 고른 종류의 반경으로 그린다. 버스는 500m, 나머지는 1km다.
  - 출처: 버스 목록 아래에만 「정류장 정보: 국토교통부·서울특별시」를 둔다. 서울시 데이터는 공공누리 제1유형이라 출처 표시가 조건이다.
- 색은 연두(`#5C940D`), 아이콘은 Material `directions_bus` 모양이다.
- 화면을 보고 지도 동작 두 가지를 고쳤다(11/08).
  - **칩을 바꾸면 고른 단지로 다시 맞춘다.** 520은 종류만 바뀌면 지도를 그대로 뒀다. 그런데 지도를 옮겨 둔 뒤 칩을 누르면 시설 점이 화면 밖에 있을 수 있었다. 이제 단지나 종류가 바뀌면 고른 단지의 그 종류 반경(버스 500m, 나머지 1km)에 맞춘다. 같은 값이 다시 오면(앱이 로드 뒤 다시 넣는 경우) 움직이지 않는다.
  - **시설 이름은 올려 둔 동안만 보인다.** 520은 점을 누르면 이름이 켜진 채 남았다. 이제 마우스를 올리거나(웹) 손가락을 대고 있는(앱) 동안만 보이고, 그동안은 점을 단지 핀보다 위 레이어로 올린다(카카오 `zIndex` 1→3, OSM `zIndexOffset` 0→2000). 단지 핀에 가려 이름이 안 보이던 문제도 같이 풀린다.
    - 마우스와 손가락은 포인터 이벤트(`pointerType`)로 나눈다. 처음에 `mouseenter`·`touchend`로 만들었더니, 터치 뒤 브라우저가 따라 보내는 호환 `mouseenter` 때문에 손을 떼도 이름이 다시 켜져 남았다. 포인터 이벤트는 이 호환 이벤트를 만들지 않는다.
    - leave를 놓쳐도 남지 않게, 지도 밖으로 나가거나(`mouseleave`) 손을 떼면(`pointerup`) 열린 이름을 모두 숨긴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`: `uv run ruff check src tests`, `uv run ruff format --check src tests` | 통과 |
| `ai/`: `TEST_DATABASE_URL=… uv run pytest -q` (docker `postgres:18.6`) | 1785 통과 |
| `backend/`: `./gradlew build` | 성공, 테스트 1172개 실패 0 |
| `frontend/`: `npm run typecheck`, `npm run lint`, `npm run format:check` | 통과 |
| `frontend/`: `npm test` | 557 통과 |
| 실제 API 호출(11/08): TAGO 도시 목록 | 138개 도시, 서울 없음, 정선 없음 |
| 실제 API 호출: 정류장 정리 결과 | 구리갈매 13곳(TAGO), 김제 12곳(TAGO), 강동리엔파크 8곳(서울시, 단지 앞 77m), 정선사북 없음 |
| 로컬 DB: 520 상태(10종, `bus_checked` 없음) 4행에 `refresh-nearby` 두 번 | 1회차 `{'refreshed': 4}`, 2회차 `{'current': 4}`. 구리·김제·강동 11종(`SW8,BUS,…`), 정선 10종, 4행 모두 `bus_checked=true` |
| 웹 미리보기(목 데이터, 카카오 지도), 주택 상세 | 버스 칩(지하철역 다음), 500m 원, 버스 아이콘 점 3개, 「반경 500m 버스 정류장 13곳」, 출처 문구 |
| 웹 미리보기: 지도 동작 보완 | 버스 칩을 누르면 구리갈매 500m 반경으로 다시 맞춰짐. 실제 마우스를 점에 올리면 이름이 보이고 점 레이어가 1→3(핀 2보다 위), 눌렀다가 다른 곳으로 옮기면 숨음. 터치 포인터(`pointerdown`→`pointerup`) 뒤 호환 `mouseenter`·`click`이 와도 숨은 채 그대로, 지도 밖으로 나가면 숨음 |

- 생략·실행 불가 항목과 이유
  - Android 앱은 보지 못했다(다음 OTA 뒤).
  - 서버 `refresh-nearby`는 머지·배포 뒤에 한다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `0900d00`에서 작업했다. 그 뒤 515가 머지됐다. push 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「FE … 지방 단지 2~3곳으로 확인한다」: 로컬에서 구리·김제·정선(지방·연계 안 됨)을 실제 호출로 확인했다. 서버 데이터로 웹 확인은 머지 뒤에 한다.
  - 「리뷰와 develop Merge」
- 남은 작업·위험
  - 머지·배포 뒤 서버에서 `refresh-nearby`를 실행한다. 16행이면 버스 16번, 카카오 160번 호출이다.
  - 서버 `DATA_GO_KR_KEY`가 TAGO·서울시 API를 활용신청한 계정의 키여야 한다(11/08 신청 완료). 다른 키면 버스가 403으로 실패하고, 칩만 빠진 채 카카오 시설은 저장된다.
  - **서울시 API는 http 주소만 열려 있다.** 공공데이터포털 키가 쿼리로 평문 전송된다. 서버→서울시 구간이라 사용자 쪽 노출은 없지만, 키가 새면 공공데이터포털에서 재발급한다.
  - TAGO 미연계 지역(강원 정선 등)은 버스 칩이 없다. 그 지역이 늘면 전국 정류장 CSV로 보충할지 다시 정한다.
  - 공공데이터포털 일일 한도는 계정 마이페이지에서 확인해야 한다. 지금 호출량(단지 1곳당 1번)은 작다.
