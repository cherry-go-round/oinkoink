# geo

공고 단지의 위치와 주변 생활시설을 구한다(S15P31A303-505). 단지 목록은 LH 공고 상세 `dsSbd`에서 온다(`collect/` 504). 저장은 `store/complex_store.py`, 배치 연결은 `worker/complexes.py`다.

| 파일 | 내용 |
| --- | --- |
| `client.py` | `GeoClient`: 도로명주소 검색(행정안전부)·VWorld 지오코더·카카오 로컬 카테고리 검색 호출. 재시도(429·5xx·타임아웃)·요청 간격·키 가림. `can_locate(settings)`는 도로명주소·VWorld 키가 모두 있는지 |
| `locate.py` | `locate_complex`: 단지 하나 → 표준 주소·좌표·주변 시설. 외부 API 오류는 `FAILED`로 바꾸고 올리지 않는다 |

## 순서

1. 검색어: 주소 + 상세주소(괄호 안 단지명은 뺀다). 못 찾으면 주소만으로 한 번 더. 주소가 동까지만이고 도로명이 상세 칸에 오는 경우가 있다(`경기도 구리시 갈매동` + `갈매중앙로25`).
2. 도로명주소 검색으로 표준 도로명·지번을 받는다. 행정구역이 바뀐 옛 주소도 찾도록 `hstryYn=Y`를 쓴다(504에서 `덕산면` → `덕산읍` 1건).
3. VWorld로 도로명 → 지번 순서로 WGS84 좌표를 찾는다. 표준 주소가 없으면 검색어로 찾아 본다.
4. 좌표가 있고 카카오 키가 있으면 반경 1km 생활시설 5종(지하철역 `SW8`, 대형마트 `MT1`, 병원 `HP8`, 학교 `SC4`, 어린이집·유치원 `PS3`)의 개수와 가까운 5곳을 구한다. 시설 조회가 실패해도 위치는 남긴다.

## 결과 상태 (`notice_complex.locate_status`)

| 값 | 뜻 |
| --- | --- |
| `LOCATED` | 좌표 있음 |
| `NOT_FOUND` | 주소로 찾지 못함(표준 주소만 있을 수 있음) |
| `FAILED` | 외부 API 오류 |
| `SKIPPED` | 도로명주소·VWorld 키가 없어 찾지 않음 |

## 키

`JUSO_API_KEY`(business.juso.go.kr 승인키, 공공데이터포털 키가 아님), `VWORLD_API_KEY`(vworld.kr, 서비스 URL을 쓰는 서버 주소로), `KAKAO_REST_API_KEY`(앱 설정에서 지도·로컬 사용을 켜야 함. 꺼져 있으면 403 `disabled OPEN_MAP_AND_LOCAL service`). 모두 선택이고, 비면 위 표처럼 건너뛴다.
