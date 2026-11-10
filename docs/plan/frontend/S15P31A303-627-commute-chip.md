# S15P31A303-627 — 생활정보 출퇴근 칩과 내 장소 입력·경로 카드

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-627
- 브랜치: `feat/S15P31A303-627-commute-chip`
  - S15P31A303-508 브랜치 위에서 땄다. 장소·경로 API가 508에 있기 때문이다(11/10 508 머지 뒤 develop으로 옮김).
  - 508이 develop에 머지되면 develop으로 rebase한 뒤 MR을 연다.
- 완료 기준:
  - [ ] 장소 검색 방식을 정하고 구현한다
  - [ ] 생활정보에 「출퇴근」 칩. 장소가 없으면 장소 입력, 있으면 장소 칩(직장·학교·+ 장소 추가)과 경로 카드
  - [ ] 처음 장소를 저장할 때 개인정보 고지 시트
  - [ ] mock 모드와 로컬 실 API로 화면 확인, FE 검사(jest·tsc·lint·prettier) 통과
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

508에서 BE의 내 장소(U6~U9)와 출퇴근 경로(A29)를 만들었지만, 앱에는 아직 그 화면이 없다. 11/09 재현님·지영님 결정대로 다음 흐름을 만든다.

- 공고 상세(주택 탭 단지 위치)와 주택 상세의 생활정보 칩(지하철·버스·약국 …) 맨 앞에 「출퇴근」 칩을 둔다(11/10 재현님 요청으로 끝에서 앞으로 옮김).
- 누르면 저장한 장소가 없을 때 장소를 입력받는다. 있으면 그 장소까지 경로 카드를 보인다.
- 경로 카드는 재현님이 보낸 참고 화면을 따른다.
  - 「직장까지 27분 걸려요」
  - 「최소 시간 | 요금 1,550원」
  - 구간 막대(도보 3분 · 지하철 18분 · 도보 5분)
  - 구간 목록(도보 출발지 → 지하철 2호선 건대입구역 → 도보 역삼)

**앱에 장소 검색 기능이 없다.** 지금 앱의 카카오 키는 지도를 그리는 JS 키뿐이다. 회사 이름으로 좌표를 얻으려면 검색 API가 필요하다(아래 1단계).

## 할 일 — 파일 단위

### 1단계: 장소 검색 API (BE, `member` 모듈)

- **방식(추천)**: BE가 카카오 로컬 키워드 검색(`GET https://dapi.kakao.com/v2/local/search/keyword.json`)을 대신 부른다.
  - REST 키를 앱 번들에 넣지 않으려고 BE를 거친다.
  - 키는 서버에 이미 있는 카카오 REST API 키(`KAKAO_CLIENT_ID`)를 쓴다. 이 키로 로컬 검색이 되는지는 구현 첫 단계에서 1건 불러 확인한다(열린 질문 1).
- 계약: **U10 `GET /me/places/search?query=`** (로그인 필요)
  - 검색어 1~50자.
  - 응답 `{ places: [{ name, address, latitude, longitude, category }] }`, 최대 10개.
  - 저장하지 않고 캐시도 두지 않는다.
- 파일
  - `member/infrastructure/client/KakaoLocalClient`(새): 키워드 검색 호출과 응답 변환. 실패하면 빈 목록이 아니라 503 `PLACE_SEARCH_UNAVAILABLE`.
  - `member/infrastructure/config/KakaoLocalProperties`·`KakaoLocalClientConfig`(새): `oinkoink.kakao-local.*`(주소·키·시간 제한). 키 값은 기존 `KAKAO_CLIENT_ID`를 yml에서 그대로 받는다. 테스트 yml에 가짜 주소.
  - `member/application/PlaceSearchService`(새), `PlaceApi`·`PlaceController`에 경로 하나, `PlaceExceptionHandler`에 503 하나.
- **진행 중인 백엔드 리팩터링에 맞추기(11/10 재현님 요청)**
  - 최근 머지된 규칙을 따른다: 패키지 배치(436, 하위 패키지·`*Request`·`*Response`), 모듈 순서(443·ADR 0017, 이번에는 `member` 밖을 참조하지 않는다).
  - 리팩터링 대상 파일은 고치지 않는다. 카카오 검색 설정·클라이언트는 `KakaoAuthClient`·`KakaoProperties`(429 null 계약 정리 대상)에 더하지 않고 따로 둔다.
  - 예외는 새로 하나(`PlaceSearchUnavailableException`)만 더하고, 508의 `PlaceExceptionHandler` 안에서 변환한다. 441(예외 base 클래스와 핸들러 축소)이 옮길 대상이 한 곳에 모이게 하기 위해서다.
  - 공용 파일 수정은 경로 수(`OpenApiDocumentationTest`)·`domain/README.md` 한 줄·yml로 줄인다.
  - 커밋 전 최신 develop으로 rebase해 그 사이 머지된 리팩터링을 반영하고, 패키지·의존 규칙 테스트를 다시 돌린다.
- 테스트: 가짜 카카오 서버로 응답 변환·실패, 통합 테스트 1개, `OpenApiDocumentationTest` 경로 수 +1.
- 개인정보: 검색어가 카카오로 간다.
  - 개인정보 수집·이용 본문의 처리 위탁 표에 「주식회사 카카오 — 장소 검색(검색어만 보냄)」을 더한다.
  - 시행일 11/10 판에 같이 넣는다(508이 아직 머지 전이라 판을 새로 올리지 않는다).
- 명세: `docs/api/notice-analysis-api.md`에 U10 절과 엔드포인트 표 행을 더한다.

### 2단계: FE 데이터 (`frontend/src/features/commute/`, 새 기능 폴더)

- `types.ts`: `MemberPlace`, `PlaceCandidate`, `CommuteRoute`(A29 응답), `CommuteLeg`.
- `api.ts`: `listMyPlaces`(U6), `createMyPlace`(U7), `deleteMyPlace`(U9), `searchPlaces`(U10), `getCommutes`(A29).
- `hooks/useMyPlaces.ts`, `hooks/useCommute.ts`: TanStack Query.
  - A29는 POST지만 같은 입력이면 같은 결과라 조회 키(`placeId`, 출발 좌표)로 캐시한다.
  - 장소를 저장·삭제하면 U6 목록을 무효화한다.
- `mocks.ts` + `api/mocks/index.ts` 경로 등록
  - 장소는 메모리 목록으로 추가·삭제가 반영되게 한다.
  - A29는 508 로컬 확인 응답(45분·구간 7개)을 쓴다.
  - 검색은 「강남」 등 몇 개의 고정 결과를 쓴다.
- `commuteDisplay.ts`(+ 테스트): 화면 문장과 계산.
  - 「{label}까지 {n}분 걸려요」
  - 요금 `null`이면 숨김
  - 구간 막대 비율(분 0인 구간은 최소 폭)
  - 수단 이름(WALK 도보·BUS 버스·SUBWAY 지하철·EXPRESSBUS 고속버스·TRAIN 기차, 모르면 「이동」)
  - 노선 배지 글자(「간선:472」 → 「472」, 「수도권2호선」 → 「2호선」)

### 3단계: FE 화면

- `announcementDetail/components/housing/NearbyCategoryChips.tsx`
  - 칩 맨 앞에 「출퇴근」을 더할 수 있게 한다(`leadingChip`).
  - 색 점 대신 남색 테두리로 구별한다.
- `announcementDetail/components/housing/ComplexExplorer.tsx`
  - 고른 단지에 좌표가 있으면 「출퇴근」 칩을 보인다.
  - 고르면 아래 카드에 시설 목록 대신 `CommutePanel`을 그린다. 지도는 그대로다.
  - 공고 상세와 주택 상세가 이 컴포넌트를 같이 써서 두 곳에 함께 생긴다.
- `commute/components/CommutePanel.tsx`
  - 장소가 없으면 안내 문장 「회사·학교 위치를 넣으면 대중교통 시간을 알려 드려요」와 「장소 추가」 버튼.
  - 장소가 있으면 장소 칩(「직장」·「학교」…)과 「+ 장소 추가」, 그리고 고른 장소의 경로 카드.
  - 처음에는 첫 장소를 고른다.
  - 맨 아래에 「대중교통 정보: TMAP」.
- `commute/components/CommuteRouteCard.tsx`
  - 요금 줄, 시간 문장, 구간 막대(도보 회색, 탈것은 `routeColor`, 없으면 남색), 구간 목록(수단 · 노선 배지 · 시작 이름).
  - `NO_ROUTE`면 「대중교통 경로를 찾지 못했어요」.
  - `UNAVAILABLE`·요청 실패면 「지금은 경로를 불러올 수 없어요」와 「다시 시도」.
  - 불러오는 동안은 회색 자리.
- `commute/components/PlaceAddSheet.tsx`(`SheetModal`)
  1. 이름: 「직장」·「학교」·「직접 입력」 중 고른다. 이미 쓴 이름은 막는다.
  2. 검색: `SearchField`로 검색어를 넣으면 U10 결과 목록이 나온다. 하나를 고른다.
  3. 처음 저장(저장한 장소 0개)이면 고지 단계를 거친다. 문구는 508 명세 초안이다: 「입력한 장소는 출퇴근 시간 계산에만 쓰고, 경로를 찾을 때 좌표만 TMAP에 보내요. 장소 칩을 길게 누르면 언제든 지울 수 있어요.」 버튼은 「확인하고 저장」이다.
  4. 저장(U7)하고 시트를 닫은 뒤 새 장소를 고른다.
  - 오류: 409 이름 겹침·5개 초과는 시트 안 문구, 검색 실패는 「검색할 수 없어요」.
- 장소 지우기: 고른 장소 칩을 길게 누르면 「이 장소 지우기」 확인(`DeleteConfirmDialog`) 후 U9.
- 테스트: `commuteDisplay` 단위 테스트, 장소 mock 상태 테스트.

## 검증 — 단계 → 확인 방법

- BE 검색 → 카카오 로컬 검색 1건을 로컬에서 불러 응답 모양을 확인한다. 그다음 `./gradlew build`.
- FE 검사 → `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check`.
- mock 화면 → 8081(mock)에서 공고 상세 주택 탭 → 「출퇴근」 칩을 확인한다.
  - 장소 없음 → 장소 추가(검색·고지) → 경로 카드
  - 장소 칩 바꾸기, 지우기
  - 경로 없음·실패 화면(mock 시나리오)
- 실 API → 로컬 백엔드(8080, TMAP 키)와 Android 에뮬레이터 또는 Expo Go로 실제 검색·저장·경로 1~2건을 본다.
  - 웹은 서버 CORS가 없어 실 API를 부를 수 없다(`frontend/.env.example` 설명).

## 하지 않을 것

- 내 정보 화면의 장소 관리(목록·이름 바꾸기). 이번에는 출퇴근 칩 안에서 추가·지우기만 한다.
- 지도 위에 도착 장소나 경로 선 그리기
- 출발 시각 바꾸기, 최소 환승 같은 다른 정렬
- 이상형 월드컵 어필 문장(-534·538)
- SH·GH·매입 단지 좌표(-507·-608). 좌표가 없는 단지는 칩을 숨긴다.

## 열린 질문

1. ~~장소 검색~~: BE가 카카오 로컬 검색을 대신 부른다(11/10 재현님 승인). 기존 키로 막혀 있으면 콘솔에서 「카카오맵」 사용을 켠다.
2. ~~크기~~: SP 3 그대로(11/10).
