# S15P31A303-505 — 공고 단지 위치 저장과 생활환경 지도 화면 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-505
- 브랜치: `feat/S15P31A303-505-complex-location-map`
- 완료 기준:
  - [ ] 단지 위치 저장 위치를 BE와 정한다(공고 버전 payload 또는 새 테이블). 좌표·표준 주소·출처를 남긴다
  - [ ] 배치가 LH 공고를 저장할 때 단지 목록을 지오코딩해 저장한다. 같은 주소는 다시 부르지 않는다(캐시). 실패는 공고 처리를 막지 않는다
  - [ ] API 단지와 추출 모집단위를 맞추는 방법을 정한다(이름이 다르다. 예: 인천논현 2단지 국민임대)
  - [ ] BE API로 공고별 단지 위치와 주변 시설(카카오 로컬, 서버에서 호출해 키를 숨김)을 준다
  - [ ] FE 공고 상세에 단지 지도와 주변 시설 요약을 보여 준다. 지도 종류(카카오맵·VWorld·OSM)를 FE와 정한다
  - [ ] 키(도로명주소·VWorld·카카오)를 서버 env에 넣고 사용 한도를 확인한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

504 PoC로 LH 수집 결과에 단지 목록(`complexes`)이 남게 됐다. 공공 API로 단지 79개 모두 좌표를 얻었고, 카카오 로컬로 주변 시설도 붙였다. 하지만 지금은 수집 결과 JSON과 Git 밖 스크립트에만 있다. 개발 순서 S4-B(6주차, 발표 11/18)를 화면으로 보이려면 배치가 저장하고, BE가 주고, FE가 그려야 한다.

## 조사 결과 (계획 단계)

- **DB**
  - `notice`·`notice_version`·`recruitment_unit`에 좌표 칸이 없다.
  - AI 스키마 `RecruitUnit.location`(위경도 2개)은 있지만 채우는 코드가 없다. 저장되면 `recruitment_unit.payload_json`에 들어간다.
  - 공고 테이블은 AI 워커가 `save_notice_revision` 한 트랜잭션으로 쓰고, BE는 읽기만 한다.
  - 새 테이블은 같은 마이그레이션에서 GRANT를 주고 `DbRolePermissionTest` 분류에 더해야 한다(migration README 「계정과 권한」).
- **BE**
  - 공고 상세는 `NoticeDetailController`(A14 요약, A15 `/recruit-units` 등)다. 조회는 `JdbcNoticeQueryRepository`(JdbcClient)다.
  - 외부 호출은 `RestClient` + `@ConfigurationProperties`(예: `KakaoAuthClient`)다.
- **FE**
  - Expo(React Native + react-native-web)다.
  - 공고 상세 주택 탭은 `HousingTab.tsx`이고, 「지도 보기는 1차 범위 밖(11/02 결정)」이라는 주석이 있다.
  - 지도 라이브러리는 없고 `react-native-webview`만 있다.
  - 환경 변수는 `EXPO_PUBLIC_*`다.
- **API 명세**: `docs/api/notice-analysis-api.md` A15에 「지도 좌표는 넣지 않는다(지도는 2차)」가 있다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 저장 위치 | **새 테이블 `housing.notice_complex`**. 한 행이 공고 버전의 단지 하나다. 칸: 단지명, 원문 주소, 상세 주소, 표준 도로명·지번, 위경도, 세대수, 입주 예정월, 지오코딩 출처·시각, 주변 시설 요약(jsonb). `ai_worker`는 SELECT·INSERT·UPDATE, `backend`·`ai_api`는 SELECT | 단지 정보는 기관 API에서 오는 값이라 추출 차수와 무관하다. 재추출해도 다시 구할 필요가 없다. `notice_version.payload_json`은 추출 계약 칸이라 섞지 않는다 |
| 주변 시설 | **AI 배치가 미리 구해 저장한다.** 카카오 로컬 5종(지하철역·대형마트·병원·학교·어린이집·유치원), 반경 1km. 종류마다 개수와 가까운 곳 5개(이름·거리·좌표)를 남긴다 | 키가 AI 워커 한 곳에만 있으면 된다. BE는 외부 호출 없이 DB만 읽는다. 시설은 자주 바뀌지 않는다. 티켓 기준(BE가 카카오 호출)에서 바꾼 것이고, 11/07 추천안대로 진행한다 |
| 지오코딩 | 504와 같다. 도로명주소 검색(`hstryYn=Y`) → VWorld(도로명, 실패하면 지번). 같은 원문 주소가 이미 `notice_complex`에 좌표가 있으면 다시 부르지 않는다 | 504에서 79개 중 79개 성공 |
| 실패 | 지오코딩·시설 조회가 실패해도 공고 저장은 끝까지 간다. 좌표 없이 행을 남기고 출처 칸에 실패를 적는다. 키가 비어 있으면 이 단계를 건너뛴다 | 완료 기준 |
| 배치 위치 | `run_batch`가 공고를 저장(`_process_notice`)한 뒤 그 공고의 `complexes`로 단지 저장을 부른다. 같은 트랜잭션이 아니라 따로 커밋한다 | 외부 API 실패가 규칙 저장을 되돌리지 않게 한다 |
| 이미 저장한 공고 | worker 명령 `fill-complexes`: DB의 LH 공고마다 상세 API를 다시 불러 단지 목록을 받고 같은 저장을 한다. 이미 좌표가 있으면 건너뛴다 | 배치는 저장한 공고를 다시 받지 않는다(294). 개발 서버 공고 14건을 채워야 화면에서 보인다 |
| 모집단위와 맞추기 | **서버는 잇지 않고, FE 주택 상세에서만 이름으로 하나를 고른다**(11/07 추가). 상품·블록 표기를 뺀 지명이 서로 포함되는 단지가 딱 하나이거나, 공고의 단지가 하나뿐일 때만 그 단지의 지도·시설을 보인다. 여럿이 맞거나 하나도 안 맞으면 보이지 않는다 | 기관 단지명과 추출 이름이 다르다(`구리갈매(09,보금4) S1` 대 `구리갈매역세권 A-1블록`). 잘못 맞추면 엉뚱한 위치를 보여 주므로 고를 수 없으면 뺀다 |
| BE API | 새 엔드포인트 `GET /api/notices/{noticeId}/complexes`(A28. A19는 전세임대 예상 금액이 이미 써서 다음 빈 번호). 현재 공개 버전의 단지 목록(이름·도로명·위경도·세대수·입주 예정월·주변 시설 요약)을 준다. 단지가 없으면 빈 목록 | A15를 바꾸지 않아 기존 화면에 영향이 없다 |
| FE 화면 | 주택 탭 머리글 아래 「단지 위치」 칸. 단지 목록 + 지도 + 단지별 주변 시설 표(1km 안 개수·가장 가까운 곳). **지도는 카카오 지도 Web SDK, 키가 없으면 OSM 타일 + Leaflet**(11/07 결정: 처음 OSM으로 정했다가 화면을 보고 카카오로 바꿈. 상업 이용 제한 없음, 지도 인증 1회만 한도에 셈). 앱은 `react-native-webview`, 웹은 iframe으로 같은 HTML을 띄운다. JavaScript 키(공개용)는 `EXPO_PUBLIC_KAKAO_MAP_JS_KEY`, 카카오 콘솔 Web 도메인 `https://oinkoink.kr`·`http://localhost:8081` | 새 지도 라이브러리를 들이지 않는다. 504 시안과 같은 구성이다 |
| 키 | 서버 ai-worker env에 `JUSO_API_KEY`·`VWORLD_API_KEY`·`KAKAO_REST_API_KEY`를 둔다. FE에는 카카오 지도 JavaScript 키만 둔다(로컬 `.env`, 빌드는 EAS 환경 변수). VWorld 키는 서비스 URL을 서버 도메인으로 다시 받아야 할 수 있다 | 인프라(가은님)에게 env 추가를 요청한다 |
| 담당 | ① AI(지오코딩·시설·배치·`fill-complexes`) ② DB 마이그레이션 ③ BE A28 ④ FE 주택 탭 지도를 모두 이 티켓에서 재현님(AI)이 한다(11/07 결정). DB·BE는 석호님, FE는 FE 담당의 리뷰를 받는다 | 발표(11/18) 일정 |
| BE 규칙 | BE는 리팩터링 중이다(S15P31A303-424, 436 진행 중). 새 코드는 `backend/AGENTS.md`의 하위 패키지 표(`presentation/api`의 `*Api`·`*Examples`, `application/dto/response`의 `*Response`, `application` 루트의 `*QueryRepository`와 `infrastructure`의 `Jdbc*` 구현), 의존 규칙, `@NullMarked`, `docs/conventions/backend/readability.md`(Javadoc·한 줄 한 인자)·`function-naming.md`를 따른다. 공통 응답은 아직 `ApiResponse`다(430 이름 변경 전). 리팩터링 MR과 겹치지 않게 notice 모듈의 기존 파일은 꼭 필요한 곳만 고친다 | 리뷰 부담과 충돌을 줄인다 |

## 할 일 — 파일 단위

- ① AI (`ai/`)
  - `src/oinkoink_ai/geo/`(새): `client.py`(도로명주소·VWorld·카카오 HTTP, 재시도·요청 간격·키 가림, 기존 `httpx2` 클라이언트와 같은 꼴), `complexes.py`(단지 → 지오코딩 → 주변 시설), README
  - `src/oinkoink_ai/store/complex_store.py`(새): `notice_complex` 읽기·저장
  - `src/oinkoink_ai/core/config.py`: 키 3개, URL, 요청 간격
  - `src/oinkoink_ai/worker/batch.py`: 저장 뒤 단지 저장 호출
  - `src/oinkoink_ai/worker/__main__.py`: `fill-complexes`
  - `.env.example`, `infra/deploy` ai-worker env 예시(키 이름만)
  - 테스트: 클라이언트(녹화 응답), 캐시·실패·키 없음, 배치 연결, `fill-complexes`
- ② DB (`backend/src/main/resources/db/migration/`)
  - `V2026110…__create_notice_complex.sql`(새): 테이블·코멘트·GRANT
  - `README.md` 계정과 권한 표, `DbRolePermissionTest` 분류
- ③ BE (`backend/src/main/java/com/oinkoink/domain/notice/`)
  - `NoticeDetailApi`·`NoticeDetailController`: A28
  - `NoticeComplexService`·`NoticeComplexQueryRepository`·`JdbcNoticeComplexQueryRepository`(새): 단지 조회. 기존 `NoticeDetailService`·`NoticeQueryRepository`는 고치지 않는다(리팩터링과 겹치지 않게)
  - `NoticeComplexesResponse`(새), 테스트
- ④ FE (`frontend/src/features/announcementDetail/`)
  - `api.ts`·`types.ts`·`mocks.ts`: A28
  - `components/housing/ComplexMap.tsx`(새, 지도 HTML을 WebView·iframe으로), `ComplexNearbyCard.tsx`(새, 시설 카드), `HousingTab.tsx`(「1차 범위 밖」 주석 정리), `screens/HousingDetailScreen.tsx`(맞는 단지가 있으면 위치·주변 시설)
- 문서: `docs/api/notice-analysis-api.md` A28 절, A15의 「지도는 2차」 문장 갱신, 결과 문서

## 검증 — 단계 → 확인 방법

- AI → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- DB·BE → `backend/`에서 실제 wrapper로 테스트를 돌린다(명령은 build 파일에서 확인). DB 테스트는 로컬 Postgres가 있을 때
- FE → `frontend/`에서 package.json의 lint·타입 검사·테스트 스크립트
- 실제 흐름 → 로컬 DB에 마이그레이션 → `fill-complexes`로 개발 공고 채우기 → BE A28 응답 → FE 웹에서 주택 탭 지도 확인(브라우저 캡처)
- 비용 → 외부 API 호출 수(지오코딩·시설)를 로그로 세어 결과 문서에 적는다. 같은 공고를 두 번 돌리면 호출 0인지 본다

## 하지 않을 것

- 매입임대 주택 주소(506), SH·GH 단지 주소(507), 출퇴근(508), 스마트서울맵(509)
- 단지와 추출 모집단위를 화면에서 잇기(규칙만 적는다)
- 추출 지시·판정 변경

## 열린 질문

없음. 11/07 결정: 담당은 전부 재현님(AI), 지도는 카카오(키 없으면 OSM), 주변 시설은 AI 배치가 미리 구함, 모집단위와 잇기는 후속.
