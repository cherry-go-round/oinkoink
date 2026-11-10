# S15P31A303-508 — 단지까지 대중교통 출퇴근 시간 보여 주기

## 1. 머리말

- 티켓: [S15P31A303-508](https://ssafy.atlassian.net/browse/S15P31A303-508)
- 브랜치: `feat/S15P31A303-508-transit-commute`
- 계획서: [S15P31A303-508-transit-commute.md](../../plan/ai/S15P31A303-508-transit-commute.md)
- 한 줄 요약: TMAP 대중교통을 골라 8건 시험했고, BE에 두 가지를 더했다.
  - 내 장소 API(U6~U9): 회사·학교 등 도착 장소를 서버에 저장한다.
  - 출퇴근 경로 API(A29): 단지·매물 좌표에서 그 장소까지 경로(시간·환승·도보·요금·구간)를 준다.
  - 개인정보 수집·이용 본문에 출퇴근 장소와 TMAP 처리 위탁을 더했다(2026-11-10 판).
  - FE 화면(출퇴근 칩·장소 입력·경로 카드)은 이 티켓 밖이다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../db/migration/V202611101015__create_member_place.sql`(새) | 표 `housing.member_place`. 회원 FK(삭제 시 CASCADE), 회원 안 칩 이름 UNIQUE, 국내 좌표 CHECK, `updated_at` 트리거, backend 권한 |
| `member/domain/place/`(새) | `MemberPlace`(장소, 회원당 5개), `CommuteStatus`(OK·NO_ROUTE·UNAVAILABLE) |
| `member/infrastructure/persistence/MemberPlaceRepository`(새) | JdbcClient. 모든 쿼리에 회원 id 조건 |
| `member/infrastructure/client/TmapTransitClient`·`TransitRoute`·`TransitPoint`(새) | TMAP 전체 경로 호출과 응답 변환, 하루 상한, 10분 캐시 |
| `member/infrastructure/config/TmapProperties`·`TmapClientConfig`(새) | `oinkoink.tmap.*` 설정과 빈 등록 |
| `member/application/MemberPlaceService`·`CommuteService`(새) | 장소 CRUD, 출퇴근 경로 조립(출발점 동시 호출, 다음 평일 출발, 회원별 분당 20회) |
| `member/application/dto`·`exception`(새) | 요청·응답 DTO, 예외 4개 |
| `member/presentation/PlaceApi`·`CommuteApi`·컨트롤러·`PlaceExceptionHandler`·요청 DTO(새) | `/api/me/places`(GET·POST), `/api/me/places/{placeId}`(PUT·DELETE), `/api/me/commutes`(POST) |
| `member/domain/TermType` | 개인정보 수집·이용 버전 `2026-11-01` → `2026-11-10` |
| `backend/.../application.yml`, `application-test.yml` | `oinkoink.tmap.*`(키는 `TMAP_APP_KEY`, 상한 `TRANSIT_DAILY_CALL_LIMIT`). 테스트는 키를 비움 |
| `frontend/src/features/auth/termContents.ts`·`TermScreen.tsx`·테스트 | 수집 항목·이용 목적·보관·처리 위탁에 출퇴근 장소·TMAP을 더함. 약관별 시행일(`TERM_EFFECTIVE_DATES`) |
| 테스트 | `TmapTransitClientTest`(8개), `CommuteServiceTest`(3개), `PlaceIntegrationTest`(7개), `OpenApiDocumentationTest` 경로 수 63 → 66, `DbRolePermissionTest`에 `member_place`, FE 약관 테스트 1개 더함 |
| `backend/src/test/resources/tmap/`(새) | 11/09 시험 응답 녹화본 2개(강동리엔파크 11단지 → 강남역, 정선사북 → 정선군청). 키·회원 정보 없음 |
| 문서 | API 명세 A29·U6~U9·엔드포인트 표·변경 이력, `domain/README.md`, `.env.example`·`compose.yaml`·`infra/deploy/README.md`(선택 env 2개) |
| `shim/2026-11-09/508-poc/`(저장소 밖) | 시험 스크립트·응답 원본(전체 경로 8건, 요약 1건) |

## 3. 코드

- **제공사**
  - TMAP 대중교통(SK open API)을 골랐다. 근거는 계획서 제공사 비교다.
  - 전체 경로 API를 쓴다. 요약 API(`/routes/sub`)가 더 빠르지만(0.66초) 구간 정보가 없어 경로 카드(구간 막대·노선)를 그릴 수 없다.
- **장소 저장**(11/09 재현님 결정)
  - 기기가 아니라 서버 회원 정보에 둔다.
  - 도착 좌표를 A29 요청에 싣지 않고 `placeId`로 받는다. 서버·프록시 로그에 회원의 회사 좌표가 남지 않게 하기 위해서다.
  - 회원당 5개, 칩 이름 1~10자. 같은 칩 이름은 409다(DB UNIQUE + 앞선 확인).
- **새 모듈을 만들지 않았다**
  - 장소와 경로는 「내 정보」에 속하고, 출발 좌표는 FE가 보내 공고 모듈을 읽지 않는다. 그래서 `member` 안에 두었다. 모듈 의존 순서는 바뀌지 않는다.
- **TMAP 호출**(`TmapTransitClient`)
  - 출발·도착 좌표와 출발 시각만 보낸다. 장소 이름·주소와 회원 정보는 보내지 않는다.
  - `count` 5로 받아 `totalTime`이 가장 짧은 경로를 고른다.
  - 결과 코드 11~14는 `NO_ROUTE`, 그 밖의 실패(HTTP 오류·시간 초과·파싱 실패)는 `UNAVAILABLE`이다. 예외를 올리지 않아 칸 하나가 실패해도 다른 칸은 그대로다.
  - 요금 0원은 `null`이다. 정선 농어촌버스가 0원으로 왔는데, 무료인지 미제공인지 구별할 수 없다.
  - 하루 상한(기본 200, 0이면 비상 정지)과 키 없음은 부르지 않고 `UNAVAILABLE`이다. 상한은 서버 메모리에서 세서, 다시 띄우면 처음부터 센다. 예산 8,800원에서 하루 200건이면 한 달 내내 써도 약 5,300원이다.
  - 같은 (좌표 소수 넷째 자리, 출발 시각)은 10분 캐시한다. 경로 없음도 다시 쓰고 실패는 다시 쓰지 않는다.
  - 좌표는 로그에 남기지 않는다(실패 로그는 예외 이름만).
  - 응답 제한 10초: 11/09 시험에서 첫 호출만 17.7초였고 나머지는 0.4~3.4초였다.
- **경로 조립**(`CommuteService`)
  - 출발점마다 가상 스레드로 동시에 부른다(최대 10개).
  - 출발 시각은 오늘 뒤 가장 가까운 평일의 `departAt`(기본 08:00)이다. 주말·심야 운행 차이를 피한다.
  - 시간은 분으로 반올림한다.
  - 회원별 분당 20회는 메모리에서 센다. 넘으면 429다.
- **개인정보 고지**(11/09 재현님 결정)
  - 개인정보 수집·이용 본문을 고쳤다.
    - 수집 항목에 「출퇴근 장소(선택)」를 더했다.
    - 이용 목적, 보관(지우면 바로 지움), 처리 위탁(티맵모빌리티: 좌표만)을 더했다.
    - 요약에 한 줄을 더했다.
  - 버전을 `2026-11-10`으로 올렸다. FE 시행일은 세 약관이 함께 쓰던 상수라 약관별로 나눴다.
  - 이미 가입한 회원에게 다시 동의받지 않는다. 장소는 선택 항목이고, 처음 저장할 때 FE가 고지 시트를 보인다(명세 U6~U9 「개인정보 고지」, 화면은 FE 티켓).
- **가독성**(검사 결과와 따로 적는다)
  - 기존 세대원 CRUD(`HouseholdMemberService`·`HouseholdMemberRepository`·`HouseholdApi`)와 같은 모양으로 맞췄다. Repository는 메서드마다 회원 id 조건을 넣는다.
  - TMAP 응답 변환은 `parseRoute` 하나에 모았다. 결과 코드·`count` 5·캐시 자릿수처럼 숫자에는 이름 붙은 상수와 이유 주석을 달았다.
  - 남은 한계: 출발점 동시 호출(가상 스레드)과 회원별 한도(메모리 deque)를 `CommuteService` 한 클래스에 두었다. 기능이 늘면 한도를 따로 떼어 내는 편이 읽기 쉽다.
- **계획과 달라진 것**
  - U8을 PATCH에서 PUT(통째 교체)으로 바꿨다. FE가 늘 장소 전체를 보내고, 빠진 칸과 지운 칸을 구별할 필요가 없어서다.
  - 400 오류 코드는 A29 전용 `INVALID_COMMUTE_REQUEST` 대신 공통 `VALIDATION_FAILED`로 했다. Bean Validation 공통 처리와 같다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| TMAP 시험 호출(11/09, 출발 11/10 08:00) | 전체 경로 8건 모두 경로 있음(계획서 표). 요약 API 1건 0.66초 |
| `backend/`에서 `./gradlew compileJava compileTestJava`(JDK 21로 Gradle 실행, 툴체인 25) | 성공(NullAway 포함) |
| `./gradlew test --tests` 새 테스트·구조 검사·Flyway·OpenAPI | 38개 중 OpenAPI 경로 수 1개 실패 → 63에서 66으로 고침 |
| `./gradlew build`(1차) | 1296개 중 `DbRolePermissionTest` 1개 실패(새 표의 권한이 목록에 없음) → `member_place`(backend CRUD)를 더함 |
| `./gradlew build`(2차) | 성공. 테스트 1296개 통과(Testcontainers PostgreSQL), Checkstyle·NullAway·ArchUnit 포함 |
| rebase 뒤 `./gradlew build` | 성공. 테스트 1382개 통과(develop에서 늘어난 테스트 포함, OpenAPI 경로 수 66·DB 권한 목록 그대로 맞음) |
| rebase 뒤 `frontend/`에서 `npm ci`, `npx jest src/features/auth`, `npx tsc --noEmit` | 36 passed, 타입 검사 통과 |
| 11/10 두 번째 rebase(599)와 마이그레이션 버전 변경 뒤 `./gradlew build` | 성공. 테스트 1388개 통과(OpenAPI 경로 수 68, Flyway 마이그레이션 포함) |
| 11/10 첫 rebase(598·611·623) 뒤 `frontend/`에서 `npm ci`, `npx jest`, `npx tsc --noEmit`, `npx expo lint`, `npx prettier --check src` | 51개 파일 654개 통과, 나머지 통과 |
| `frontend/`에서 `npx jest src/features/auth` | 36 passed |
| `npx tsc --noEmit`, `npx prettier --check src/features/auth`, `npx expo lint src/features/auth` | 통과 |

- **로컬 확인(11/10)**: 508 브랜치 백엔드를 `bootTestRun`(로컬 테스트 DB)으로, FE를 8081(mock)로 띄워 확인했다.
  - 시험 계정으로 U7 추가 200, 같은 칩 이름 409, U6 목록 200, 없는 장소 404를 확인했다.
  - A29 강동리엔파크 11단지 → 강남역(TMAP 1건): `OK` 45분, 환승 2, 도보 14분, 2,050원, 구간 7개(일반 87 → 9호선 급행 → 2호선, 노선 색 포함). 11/09 시험(경로 1개 요청)의 67분보다 빠른 경로를 골랐다(`count` 5 중 최단).
  - `bootTestRun`은 테스트 설정이라 TMAP 주소가 가짜다. 로컬에서 실제로 부르려면 `OINKOINK_TMAP_APPKEY`와 함께 `OINKOINK_TMAP_TRANSITURI=https://apis.openapi.sk.com/transit/routes`를 넣어야 한다. 서버 설정은 기본값이 실제 주소다.
  - 약관 화면(`/terms/privacy`)에서 「이용 목적」 줄이 개인정보 동의가 아니라 서비스 이용약관 제5조에 들어가 있던 것을 찾아 고쳤다. 같은 문장이 두 약관에 있어 첫 번째에 들어갔었다. 테스트에 두 약관을 구별하는 확인을 더했다(`jest termContents` 10개 통과).
- 생략·실행 불가 항목과 이유
  - 지도 앱(카카오맵·네이버지도) 시간 대조는 재현님 확인이 남았다.
  - 개발 서버 확인(Swagger로 장소 저장 → A29 1건)은 머지·배포와 서버 env(`TMAP_APP_KEY`) 입력 뒤에 한다.
  - FE 화면이 없어 앱에서 보는 확인은 FE 티켓에서 한다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`0394f39a`)으로 rebase했다.
  - 앞서 `c384e573`으로 rebase할 때 API 명세 변경 이력 절과 `domain/README.md` member 줄에서 충돌이 났다. develop 쪽 내용을 살리고 508 내용을 더해 풀었다.
  - 11/10 rebase 두 번(598·611·623, 그다음 599)에서는 `OpenApiDocumentationTest` 경로 수가 충돌했다. 양쪽 확인을 다 살리고 경로 수를 68(develop 65 + 508의 3개)로 맞췄다.
  - 599가 11/10 10:00 마이그레이션을 먼저 머지해서, 이 브랜치 마이그레이션을 `V202611091600`에서 `V202611101015`로 올렸다(`db/migration/README.md` 규칙, 개발 서버는 `outOfOrder` 꺼짐). 내용은 그대로다.

## 5. 남은 것·위험

- **미충족 완료 기준**
  - 리뷰와 develop Merge
- **배포 전 할 일(재현님)**
  - `/opt/oinkoink/env/backend.env`에 `TMAP_APP_KEY`를 넣는다. 없어도 앱은 뜨지만 경로가 모두 `UNAVAILABLE`이다.
  - SK open API 콘솔에서 대중교통 상품이 **종량제**인지 확인한다(무료 플랜은 하루 10건).
- **DB 마이그레이션**: 새 표 하나다. 다른 브랜치가 더 이른 시각 번호의 마이그레이션을 늦게 머지하면 Flyway 순서 검사에 걸릴 수 있다.
- **FE 티켓**: 출퇴근 칩·장소 입력(카카오 장소 검색)·처음 저장 고지 시트·경로 카드를 새 티켓으로 만들어야 한다.
- **좌표 없는 단지**: SH·GH·매입 단지는 좌표가 없어 칩을 숨긴다(-507·-608).
- **메모리 상태**: 하루 호출 수·캐시·회원별 한도는 서버 메모리라, 다시 띄우면 초기화된다. 서버가 하나라 지금은 충분하다.
