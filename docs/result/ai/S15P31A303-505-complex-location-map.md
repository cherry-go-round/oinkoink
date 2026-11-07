# S15P31A303-505 — 공고 단지 위치 저장과 생활환경 지도 화면 연동

## 1. 머리말

- 티켓: [S15P31A303-505](https://ssafy.atlassian.net/browse/S15P31A303-505)
- 브랜치: `feat/S15P31A303-505-complex-location-map`
- 계획서: [S15P31A303-505-complex-location-map.md](../../plan/ai/S15P31A303-505-complex-location-map.md)
- 한 줄 요약: LH 공고의 기관 단지 목록이 배치에서 위치·주변 시설까지 구해져 새 테이블 `notice_complex`에 쌓인다. BE A28이 이를 내리고, FE 주택 탭이 카카오 지도(키가 없으면 OSM)와 단지별 생활시설로 보여 준다.
  - 이미 저장한 공고는 worker 명령 `fill-complexes`로 채운다.
  - 개발 서버 적용(키·채우기)은 아직이다(5절).

## 2. 구조

| 파트 | 파일 | 바뀐 것 |
| --- | --- | --- |
| DB | `backend/…/db/migration/V202611071330__create_notice_complex.sql`(새) | `housing.notice_complex` 테이블·제약·코멘트·GRANT(`ai_worker` SELECT·INSERT·UPDATE, `backend` SELECT) |
| DB | `DbRolePermissionTest`, `db/migration/README.md` | 새 테이블 권한 분류 |
| AI | `ai/src/oinkoink_ai/geo/`(새: `client.py`·`locate.py`·README) | 도로명주소 검색·VWorld·카카오 로컬 클라이언트, 단지 하나의 위치·주변 시설 찾기 |
| AI | `ai/src/oinkoink_ai/store/complex_store.py`(새) | `notice_complex` 저장(덮어쓰기)·같은 주소 위치 재사용·현재 버전 목록 |
| AI | `ai/src/oinkoink_ai/worker/complexes.py`(새), `worker/batch.py`, `worker/__main__.py` | 배치가 공고 저장 뒤 단지 저장, `fill-complexes` 명령, 키가 있을 때만 위치 클라이언트 |
| AI | `core/config.py`, `ai/.env.example`, `infra/deploy/README.md` | 키 3개(`JUSO_API_KEY`·`VWORLD_API_KEY`·`KAKAO_REST_API_KEY`, 모두 선택)·주소·간격 |
| BE | `NoticeComplexQueryRepository`·`JdbcNoticeComplexQueryRepository`·`NoticeComplexService`·`NoticeComplexesResponse`(새) | 현재 공고 버전의 단지 읽기와 응답 조립 |
| BE | `NoticeDetailApi`·`NoticeDetailController`·`NoticeDetailExamples` | A28 `GET /api/notices/{noticeId}/complexes` |
| FE | `features/announcementDetail/complexMap.ts`(새), `components/housing/ComplexMap.tsx`·`ComplexMap.web.tsx`·`ComplexLocationSection.tsx`(새), `src/api/config.ts`·`frontend/.env.example` | 카카오 지도(키 없으면 Leaflet·OSM) HTML(앱 WebView·웹 iframe), 단지 위치 칸, 카카오 지도 키 설정 |
| FE | `types.ts`·`api.ts`·`queryKeys.ts`·`hooks/useNoticeComplexes.ts`(새)·`labels.ts`·`mocks.ts`·`api/mocks/index.ts`·`HousingTab.tsx`·`AnnouncementDetailScreen.tsx`·`HousingDetailScreen.tsx`, `components/housing/ComplexNearbyCard.tsx`(새) | A28 호출·목 데이터·주택 탭과 주택 상세 연결, 시설 카드 |
| 문서 | `docs/api/notice-analysis-api.md` | A28 절·목록·변경 이력, A15·A17의 「지도는 2차」 문장 갱신 |
| 테스트 | AI `tests/geo/`(새)·`tests/store/test_complex_store_db.py`(새)·`tests/worker/test_batch.py`, BE `NoticeComplexServiceTest`·`JdbcNoticeComplexQueryRepositoryTest`(새)·`NoticeDetailControllerTest`·`OpenApiDocumentationTest`(경로 수), FE `complexMap.test.ts`(새) | 아래 4절 |

## 3. 코드

### 저장 위치: 새 테이블

- 단지 정보는 기관 API에서 오는 수집 값이고 추출 규칙이 아니다. 그래서 규칙 차수(`rule_revision`)와 무관하게 공고 버전마다 둔다. 재추출해도 다시 구하지 않는다.
- `notice_version.payload_json`(추출 계약 칸)과 `recruitment_unit`에는 넣지 않았다. 추출 모집단위와 기관 단지는 이름이 달라(`인천논현 2단지 국민임대` 대 추출 이름) 지금은 잇지 않는다.
- 한 공고 버전 안에서 기관 목록 순서(`complex_order`)가 키다. 다시 구하면 덮어쓴다(`ai_worker` UPDATE).
- 제약: 좌표 짝, WGS84 범위, `LOCATED`면 좌표가 있음, 이름이나 원문 주소 중 하나는 있음, 주변 시설은 JSON 객체.

### AI: 위치·주변 시설 찾기

- 순서는 504 PoC와 같다: 도로명주소 검색(`hstryYn=Y`) → VWorld(도로명 → 지번) → 카카오 로컬 5종(반경 1km, 가까운 5곳).
- 외부 API 오류는 단지 행의 상태(`FAILED`)로 남기고 올리지 않는다. 주변 시설만 실패하면 위치는 남긴다.
- 키가 없으면:
  - 도로명주소·VWorld 키가 없으면 단지는 `SKIPPED`로 저장한다. worker는 그대로 뜬다(필수 키 목록에 넣지 않음).
  - 카카오 키가 없으면 주변 시설만 뺀다.
- 같은 원문 주소·상세주소의 `LOCATED` 행이 DB에 있으면 그 위치·시설을 쓴다. 외부 API 호출이 없다. 같은 단지가 여러 공고(정정·재공고)에 나와도 한 번만 부른다.
- 배치는 `_process_notice`가 저장한 뒤 따로 커밋한다. 이 단계의 어떤 오류도 공고 처리 결과를 바꾸지 않고 `complex_failed`로만 센다.
- `fill-complexes --from --to`
  - DB의 LH 공고(현재 버전) 게시글 id를 고른다.
  - 그 기간 LH 목록을 받아 같은 게시글의 상세만 다시 받는다. 첨부는 받지 않는다.
  - 배치가 이미 저장한 공고를 다시 받지 않아서 필요하다.

### BE: A28

- 리팩터링 중인 규칙(`backend/AGENTS.md`)을 따랐다.
  - `application` 루트의 조회 계약 `NoticeComplexQueryRepository`, 구현 `infrastructure/JdbcNoticeComplexQueryRepository`
  - 결과 DTO `application/dto/response/NoticeComplexesResponse`
  - HTTP 계약·문서는 `presentation/api/NoticeDetailApi`, 예시는 `NoticeDetailExamples`
- 공고 상세 화면 단위라 기존 `NoticeDetailApi`·`NoticeDetailController`에 엔드포인트만 더했다. 조립은 새 `NoticeComplexService`가 한다. 리팩터링 대상인 `NoticeDetailService`·`NoticeQueryRepository`는 고치지 않았다(현재 버전 조회 `findCurrentVersion`만 씀).
- 없는 공고는 기존 `NoticeDetailNotFoundException` → 404 `NOTICE_NOT_FOUND`다(같은 컨트롤러의 예외 처리기).
- 주소는 표준 도로명주소를 쓰고, 찾지 못했으면 원문 주소와 상세주소를 SQL에서 이어 쓴다. 주변 시설 JSON은 저장된 snake_case를 계약 record로 옮긴다. 빈 객체면 `nearby`를 뺀다.
- 번호: A19는 전세임대 예상 금액이 이미 써서, 명세의 다음 빈 번호 A28로 했다.

### FE: 주택 탭 지도

- 주택 탭 머리글 아래에 「단지 위치 N곳」 칸을 둔다.
  - 좌표가 있는 단지는 지도에 핀·반경 원·시설 점으로 보인다.
  - 단지마다 카드에 주소·세대수·입주 예정월과 시설 5종(1km 안 개수·가장 가까운 곳 거리)이 있다.
  - 단지 목록이 없는 공고는 칸 자체를 그리지 않는다.
- 지도는 카카오 지도 Web SDK다. `EXPO_PUBLIC_KAKAO_MAP_JS_KEY`가 비면 OSM 타일 + Leaflet 1.9.4(unpkg)로 그린다(로컬·목 데이터 확인용). 원문 뷰어(`PdfViewer`)와 같은 방식으로 앱은 `react-native-webview`, 웹은 iframe이다. 새 라이브러리는 없다.
  - 처음엔 OSM으로 정했다가 화면을 보고 카카오로 바꿨다. 한국어 지명·역 표시가 낫고, 시설 정보와 출처가 같다. 카카오 FAQ상 영리 서비스도 제한하지 않고(재판매·기능별 과금만 금지), 지도는 인증 1회만 한도에 센다.
  - 카카오 지도는 콘솔에 등록한 Web 도메인에서만 열린다. 앱 WebView는 기준 주소를 `https://oinkoink.kr/`로 준다(OSM 타일 정책에도 맞다).
  - 탭이 숨겨진 채 그려지면 지도 크기가 0이라 범위가 틀어져서, 크기가 정해진 뒤와 창 크기가 바뀔 때 범위를 다시 맞춘다.
- A28 요청이 실패해도 주택 목록은 그대로 보이고 이 칸만 빠진다(부가 정보).
- 디자인(11/07 화면 확인 뒤 다듬음)
  - 지도 마커는 두 지도 모두 같은 HTML이다. 단지는 남색(`textAccent`) 이름표 핀, 시설은 종류별 색 점(흰 테두리), 반경은 `bgInfo` 원이다.
  - 모든 단지의 1km 원이 다 들어오게 범위를 맞춘다.
  - 시설 줄은 지도와 같은 색 점 + 이름, 오른쪽에 「N곳」과 가장 가까운 거리 칩(`bgInfo` 바탕, `textAccent` 글자)이다. 반경 안에 없으면 「없음」이다.
- 주택 상세(모집단위 카드를 눌러 들어간 화면)에도 「위치·주변 시설」을 보인다.
  - 서버는 모집단위와 단지를 잇지 않으므로 FE가 이름으로 하나를 고른다(`findComplexForUnit`).
    - 상품·블록 표기(행복주택·국민임대·블록·단지·역세권, 괄호·영문·숫자)를 뺀 지명이 서로 포함되는 단지가 딱 하나면 그 단지다.
    - 하나도 안 맞는데 공고의 단지가 하나뿐이어도 그 단지다.
    - 여럿이 맞거나 고를 수 없으면 칸을 그리지 않는다.
  - 예: `구리갈매역세권 A-1블록` → `구리갈매(09,보금4) S1`.
- 목 데이터는 504에서 실제로 구한 LH 구리갈매 S1 단지 값(시설은 종류별 가까운 3곳)이다. 목 모집단위 「구리갈매역세권 A-1블록」과 맞아 주택 상세에도 지도가 보인다.
- 목 데이터는 504 PoC에서 실제로 구한 양산 행복주택 두 단지 값이다.

### 가독성 검토 (BE)

- `NoticeComplexQueryRepository.NoticeComplex`는 6개 값이다. 좌표 둘은 함께 있거나 함께 없어서 `Coordinates`로 묶었다. 주변 시설은 반경과 종류 목록을 `Nearby`로 묶었다. 그래서 같은 타입(`Double`) 위치 인자가 뒤바뀔 여지가 줄었다.
- 응답 DTO는 화면 계약이라 위도·경도를 평평한 칸으로 두었다. 조회 record와 모양이 달라 서비스에서 한 번 옮긴다(`toComplex`·`toNearby`). 조회 결과를 응답으로 그대로 쓰지 않은 것은 DB 읽기와 API 계약을 분리하려는 것이고, 그 대가로 작은 record 3개가 두 곳에 있다.
- 각 record와 null 의미(위치 미확인, 시설 미조회, 원문 형식 유지)를 Javadoc에 적었다. 한계: 시설 종류 순서는 저장 순서에 기대며 코드로 정렬하지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest` | 1517 passed, 40 skipped(DB 테스트, 아래에서 따로 실행) |
| `ai/`에서 `TEST_DATABASE_URL=… uv run pytest -m db`(로컬 `postgres:18.6`) | 40 passed. 새 마이그레이션을 포함한 전체 마이그레이션 적용, 단지 저장·덮어쓰기·재사용·없는 버전 |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `backend/`에서 `./gradlew build`(checkstyle·NullAway 컴파일·전체 테스트, Testcontainers) | 성공. 테스트 1127개 통과. 처음에는 `OpenApiDocumentationTest`의 경로 수(49)가 A28로 50이 되어 실패했고, 수와 A28 요약을 확인하도록 고쳤다 |
| `backend/`에서 `./gradlew test --tests '*NoticeComplex*' --tests '*NoticeDetailControllerTest' --tests '*DbRolePermissionTest' --tests 'com.oinkoink.architecture.*'` | 37개 통과(서비스 3, 조회 3, 컨트롤러 10, 권한 5, 패키지 배치·의존 규칙 16) |
| `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` | 통과. 테스트 508개 |
| 실제 경로(로컬 테스트 DB + 실제 도로명주소·VWorld·카카오) | 제주 샘플 공고에 양산·구리갈매 두 단지를 `update_notice_complexes`로 저장했다. 1회차 2곳 모두 `LOCATED`, 주변 시설 5종. 2회차는 2곳 모두 DB 재사용으로 외부 호출 0 |
| FE 웹(목 데이터, `EXPO_PUBLIC_USE_MOCK=true`, 개발용 로그인, `localhost:8081`) | 주택 탭에 「단지 위치 2곳」, 카카오 지도(핀·이름표·반경·시설 점), 단지별 시설 표가 보였다. 키를 비우면 OSM 지도로 같은 화면이 나왔다. 신규 공급 「구리갈매역세권 A-1블록」 주택 상세에 위치·주변 시설이 보였다. 콘솔 오류 없음 |

- 생략·실행 불가 항목과 이유
  - **개발 서버 흐름은 아직이다.** BE 배포로 마이그레이션 적용 → 서버 ai-worker env에 키 3개 → `fill-complexes` → 앱(실 API)에서 확인. 머지·배포 뒤 재현님이 한다.
  - **Android 앱(WebView)은 확인하지 못했다.** 웹 iframe만 봤다. WebView(기준 주소 `https://oinkoink.kr/`)에서 카카오 도메인 확인을 통과하는지는 기기에서 봐야 한다.
  - 로컬에서 BE를 띄워 A28을 실제 DB로 부르지는 않았다. 조회 SQL은 Testcontainers 테스트로 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`4e29997`)에서 worktree를 만들었다. 커밋 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 키를 서버 env에 넣고 사용 한도 확인(재현님·인프라). VWorld 키는 서비스 URL을 서버 주소로 다시 받아야 할 수 있다. FE 카카오 지도 키는 EAS 환경 변수에 넣는다.
  - 리뷰와 develop Merge. DB(마이그레이션)·BE는 석호님, FE는 FE 담당 리뷰를 권한다.
- 개발 서버에 넣는 순서(머지·배포 뒤)
  1. 서버 `ai-worker.env`에 `JUSO_API_KEY`·`VWORLD_API_KEY`·`KAKAO_REST_API_KEY`
  2. ai-worker 이미지로 `python -m oinkoink_ai.worker fill-complexes --from 2026-09-01 --to <오늘>`(DB에 있는 LH 공고만 채운다)
  3. 앱에서 LH 단지형 공고(국민·행복 등)의 주택 탭 확인
- 위험
  - **카카오 지도 키·도메인**: 빌드한 앱은 EAS 환경 변수에 `EXPO_PUBLIC_KAKAO_MAP_JS_KEY`가 있어야 카카오 지도가 나온다(없으면 OSM). 콘솔 Web 도메인에 `https://oinkoink.kr`가 있어야 한다. 키를 비운 OSM은 공용 타일 서버라 대량 사용에 맞지 않는다.
  - **모집단위와 연결 없음**: 지도 단지와 아래 모집단위 카드가 이름으로 이어지지 않는다. 화면 문구로 「단지 이름은 기관 기준」이라고 적었다.
  - **매입·전세임대, SH·GH는 빈 목록**: S15P31A303-506·507에서 다룬다. 출퇴근(-508), 스마트서울맵(-509)도 따로다.
  - **LH 사이트 점검 시간**: 504에서 본 것처럼 `apply.lh.or.kr` 점검 중이면 배치 첨부는 실패하지만, 단지 목록은 공공데이터포털 상세 API에서 와서 영향이 없다.
