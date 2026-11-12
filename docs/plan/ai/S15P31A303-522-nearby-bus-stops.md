# S15P31A303-522 — 단지 주변 버스 정류장 보여 주기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-522
- 브랜치: `feat/S15P31A303-522-nearby-bus-stops`
- 완료 기준:
  - [ ] 후보(전국 버스정류장 위치 파일, TAGO 정류소 API)의 지역 범위(서울 포함 여부)·갱신 주기·이용 조건·한도를 비교해 하나를 고른다
  - [ ] 파일이면 DB에 넣는 방법과 갱신 방법을, API면 호출량을 정한다
  - [ ] 단지 반경 안 정류장(이름·거리)을 `nearby_json`의 한 종류로 저장해 기존 A28로 준다
  - [ ] FE 지도·카드에 버스 정류장 종류를 더하고 지방 단지 2~3곳으로 확인한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

카카오 로컬 카테고리에는 버스 정류장이 없다. 키워드 검색(「버스정류장」)도 구리·강동은 0건, 김제는 엉뚱한 1건이라 쓸 수 없다(11/08 확인).
지하철이 없는 지방 LH 단지(김제·공주·익산 등)는 교통 정보가 비어 보인다. 520의 칩 화면에 「버스 정류장」 칩 하나를 더한다.

## 후보 비교와 결정 (11/08 확인)

| | TAGO 버스정류소 API (data.go.kr 15098534) | 전국 버스정류장 위치 CSV (data.go.kr 15067528) |
| --- | --- | --- |
| 방식 | 좌표 → **반경 500m** 안 정류장(이름·좌표·도시코드). 거리는 안 줌 | 전국 정류장 이름·위경도 파일 |
| 갱신 | 실시간 | 1년에 한 번(최종 2026-11-01) |
| 지역 | TAGO 연계 138개 도시. **서울 없음**. 강원은 춘천·원주·태백 등 일부만(정선 없음) | 같음(TAGO 연계 지자체) |
| 키 | 기존 `DATA_GO_KR_KEY`(11/08 활용신청 완료) | 없음 |
| 이용 조건 | 무료, 이용허락범위 제한 없음 | 제한 없음 |
| 우리 쪽 일 | 단지마다 1번 호출해 `nearby_json`에 넣음 | 새 테이블·적재·반경 검색·매년 다시 넣기 |

- **TAGO API로 정한다.** 지역 범위가 파일과 같은데 일이 훨씬 적고, 505·520과 같은 방식(배치가 미리 구해 저장, BE는 읽기만)이다.
- **서울은 서울시 정류소정보조회 API(data.go.kr 15000303, `getStationByPos`)로 채운다.**
  - 같은 `DATA_GO_KR_KEY`를 쓴다(11/08 활용신청 완료).
  - 좌표·반경(최대 999m)으로 조회하고 거리(`dist`)도 준다.
  - 11/08 실제 호출 결과: 반경 500m에서 강동리엔파크 22곳(단지 앞 「강동리엔파크11단지」 76m 포함), 삼성로 11 23곳.
  - 공공누리 1유형이라 출처를 표시해야 한다. 버스 목록 아래에 「정류장 정보: 국토교통부·서울특별시」를 둔다.
- 두 API 모두 반경은 500m로 맞춘다. TAGO가 500m 고정이라 지역마다 기준이 달라지지 않게 하려는 것이다.
- 실제 호출 결과(11/08)
  - 구리갈매 16곳, 김제 17곳, 인천논현 14곳
  - 정선사북 0곳(정선군은 TAGO 연계 도시가 아님)
  - 강동리엔파크(서울)는 9곳이 나오지만 전부 경계 건너 하남시 정류장이고, 서울 정류장은 빠진다
- **호출량**: 새 단지 1곳당 1번(서울이면 서울시 API, 아니면 TAGO). 지금 서버 16행을 다시 채우면 버스 16번, 카카오 160번이다. 공공데이터포털 개발 계정 한도(보통 하루 1만 번) 안이다. 정확한 한도는 마이페이지에서 확인한다.

## 할 일 — 파일 단위

### AI

- `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`: `tago_bus_stop_url`, `seoul_bus_stop_url` 설정을 추가한다. 키는 기존 `data_go_kr_key`를 쓴다.
- `ai/src/oinkoink_ai/geo/client.py`: `fetch_bus_stops(lat, lng, *, seoul)`를 추가한다.
  - 서울이면 서울시 `getStationByPos`(반경 500), 아니면 TAGO `getCrdntPrxmtSttnList`를 부른다.
  - 결과는 정류장 이름과 좌표다. 좌표가 문자열로 오는 경우도 숫자로 바꾼다.
  - 재시도·키 가림은 기존 방식을 따른다. 서울 API는 오류를 HTTP 200 안의 `headerCd`로 알려 주므로 그것도 실패로 본다.
  - 키가 없으면 버스는 찾지 않는다(`has_bus`).
- `ai/src/oinkoink_ai/geo/locate.py`
  - 시설 목록에 「버스 정류장」(`BUS`)을 지하철역 바로 다음에 넣는다. 반경 500m는 종류별 `radius_m`으로 남긴다.
  - 같은 이름 정류장(길 건너 양방향)은 가까운 하나만 남긴다. `count`는 이름 기준 개수, `places`는 가까운 5곳이다. 거리는 좌표로 직접 계산한다.
  - 서울인지는 표준 도로명 주소가 `서울특별시`로 시작하는지로 본다.
  - **버스 칩을 아예 빼는 경우**
    - 0곳인 경우. TAGO에 연계 안 된 지역(정선 등)과 진짜 없는 곳을 구별할 수 없어 「없음」으로 보이지 않게 한다.
    - 데이터 키가 없거나 호출이 실패한 경우.
  - `nearby_json`에 `"bus_checked": true` 표시를 남긴다. `is_nearby_current`는 카카오 10종과 이 표시를 같이 본다. 그래서 `refresh-nearby`를 한 번 더 돌리면 기존 16행에 버스가 붙는다.
- `ai/src/oinkoink_ai/store/complex_store.py`, `worker/complexes.py`
  - 다시 구할 때 서울인지 봐야 해서 `list_located_complexes`가 도로명 주소도 읽는다.
- `ai/src/oinkoink_ai/geo/README.md`: 버스 정류장 출처·범위·빼는 경우를 적는다.
- 테스트: `tests/geo/test_client.py`, `test_locate.py`, `tests/worker/test_complexes.py`, `tests/store/test_complex_store_db.py`

### BE (작은 변경)

- 시설 종류마다 반경이 다를 수 있어서, 종류에 `radiusM`(없으면 null)을 더한다. 지금은 종류 칸을 레코드로 옮기면서 모르는 칸을 버린다.
- 고칠 파일
  - `notice/application/NoticeComplexQueryRepository.java`: `NearbyCategory`
  - `application/dto/response/NoticeComplexesResponse.java`: `Category`
  - `infrastructure/JdbcNoticeComplexQueryRepository.java`: 종류별 `radius_m` 읽기
  - `presentation/api/NoticeDetailExamples.java`: 예시에 버스 한 종류
  - 테스트: `JdbcNoticeComplexQueryRepositoryTest`, `NoticeComplexServiceTest`
- backend/AGENTS.md의 리팩터링 규칙(`@NullMarked`, Javadoc)을 따른다. 응답 칸이 하나 느는 것이라 기존 FE는 깨지지 않는다.

### FE

- `types.ts`: `NearbyCategory.radiusM?: number | null`
- `complexMap.ts`
  - `BUS` 색과 아이콘(Material `directions_bus`)을 넣는다.
  - 지도 반경 원은 고른 종류의 반경으로 그린다. 버스는 500m, 다른 종류는 1km다.
- `components/housing/NearbyPlaceList.tsx`
  - 제목을 종류 반경으로 쓴다(「반경 500m 버스 정류장 9곳」).
  - 버스일 때만 목록 아래에 「정류장 정보: 국토교통부·서울특별시」를 작게 둔다(공공누리 1유형 출처 표시).
- `mocks.ts`: 구리갈매(TAGO)와 강동리엔파크(서울시) 모두 실제 결과로 버스 정류장을 넣는다.
- `complexMap.test.ts`: 종류 반경.

### 문서

- `docs/api/notice-analysis-api.md`: A28 `categories[].radiusM`, 버스 정류장 종류와 빠지는 경우, 변경 이력
- 결과 문서: `docs/result/ai/S15P31A303-522-nearby-bus-stops.md`
- Jira 레이블에 BE를 더한다.

## 검증 — 단계 → 확인 방법

- AI → `uv run pytest`(DB 포함), `ruff check`, `ruff format --check`
- BE → `./gradlew build`
- FE → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`
- 실제 호출 → 로컬 DB에 구리·김제·강동(서울)·정선 좌표 행을 넣고 `refresh-nearby`를 돌린다.
  - 구리·김제(TAGO)와 강동(서울시 API)은 버스가 붙고, 정선은 버스 칩이 없어야 한다.
  - 같은 이름 정류장이 하나로 합쳐졌는지 본다.
- 화면 → 웹 미리보기(목 데이터): 버스 칩, 500m 원, 목록 제목
- 서버(머지·배포 뒤, 사용자가 실행) → `refresh-nearby` → SQL로 `bus_checked`와 버스 종류 확인 → 웹 확인

## 하지 않을 것

- 정류장 경유 노선·도착 정보
- 전국 정류장 CSV 적재

## 열린 질문

- 없음. 0곳일 때 칩을 빼는 것과 서울도 500m로 맞추는 것은 추천안이다. 다르게 하려면 알려 주면 된다.
